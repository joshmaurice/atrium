// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * model-shrink.js — a chosen model made into one .glb, and smaller when it has
 * to be (devtasks/PREBRIEF-model-upload.md MU-D1, MU-D5, §10).
 *
 * In this order, and no further than needed:
 *   1. textures over 1024 a side are made 1024, if `shrink` (the card's box);
 *   2. still over the limit: directions, texture positions, colours and weights in
 *      fewer bits (KHR_mesh_quantization, which three.js reads by itself). Points keep
 *      their full precision, so nothing moves, no seam opens and bounds are the same;
 *   3. still over: pictures without see-through parts become JPEG.
 * A .glb that needs none of it keeps its own bytes.
 *
 * glTF-Transform and the picture maker are handed in, so this runs in Node's tests.
 */

export const TEXTURE_SIDE = 1024

/** Directions and the like in fewer bits. Returns true when anything changed. */
export function packShapes(document, KHRMeshQuantization) {
  const done = new Set()
  let small = false
  const set = (accessor, array, normalized = true) => { accessor.setArray(array).setNormalized(normalized); small = true }
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const indices = primitive.getIndices()
      if (indices && !done.has(indices)) {
        done.add(indices)
        const array = indices.getArray()
        if (array instanceof Uint32Array && array.every((i) => i < 65535)) set(indices, new Uint16Array(array), false)
      }
      for (const semantic of primitive.listSemantics()) {
        const accessor = primitive.getAttribute(semantic)
        const array = accessor.getArray()
        if (done.has(accessor) || !(array instanceof Float32Array)) continue
        done.add(accessor)
        if (semantic === 'NORMAL' || semantic === 'TANGENT') {
          set(accessor, Int8Array.from(array, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)))
        } else if (/^(TEXCOORD|COLOR|WEIGHTS)_/.test(semantic) && array.every((v) => v >= 0 && v <= 1)) {
          // texture positions outside 0–1 repeat the picture: those stay as they are
          set(accessor, Uint16Array.from(array, (v) => Math.round(v * 65535)))
        }
      }
    }
  }
  if (small) document.createExtension(KHRMeshQuantization).setRequired(true)
  return small
}

/** New pictures from `make(bytes, mimeType)`, which answers null to keep one as it is. */
async function remake(document, textures, make) {
  for (const texture of textures) {
    const made = await make(texture.getImage(), texture.getMimeType())
    if (made) texture.setImage(made.bytes).setMimeType(made.mimeType).setURI('')
  }
  // The WebP extension goes when its last picture does (Safari can't write WebP).
  if (!document.getRoot().listTextures().some((t) => t.getMimeType() === 'image/webp')) {
    document.getRoot().listExtensionsUsed().find((e) => e.extensionName === 'EXT_texture_webp')?.dispose()
  }
}

/**
 * @param {object} args
 * @param {{ glb: Uint8Array } | { json: object, resources: Record<string, Uint8Array> }} args.source
 * @param {boolean} args.shrink         the card's box
 * @param {number} args.limitBytes
 * @param {{ core: object, extensions: object }} args.gltf
 * @param {(bytes: Uint8Array, mimeType: string, opts: { side?: number, jpeg?: boolean }) => Promise<{ bytes: Uint8Array, mimeType: string } | null>} args.picture
 * @returns {Promise<{ bytes: Uint8Array, largeTextures: boolean }>}  `bytes` may still be over the limit
 */
export async function makeGlb({ source, shrink, limitBytes, gltf, picture }) {
  const { WebIO, ImageUtils } = gltf.core
  const io = new WebIO().registerExtensions(gltf.extensions.ALL_EXTENSIONS)
  const document = source.glb
    ? await io.readBinary(source.glb)
    : await io.readJSON({ json: source.json, resources: source.resources })
  const root = document.getRoot()
  const textures = root.listTextures().filter((t) => t.getImage())
  const sideOf = (t) => {   // one that can't be read is the loader's to refuse, in its own words
    try { return Math.max(...(ImageUtils.getSize(t.getImage(), t.getMimeType()) ?? [0])) } catch { return 0 }
  }
  const large = textures.filter((t) => sideOf(t) > TEXTURE_SIDE)
  const largeTextures = large.length > 0

  if (source.glb && source.glb.byteLength <= limitBytes && !(shrink && largeTextures)) return { bytes: source.glb, largeTextures }

  // A .glb holds one buffer
  const [buffer = document.createBuffer(), ...others] = root.listBuffers()
  for (const accessor of root.listAccessors()) accessor.setBuffer(buffer)
  for (const other of others) other.dispose()

  if (shrink && largeTextures) await remake(document, large, (bytes, type) => picture(bytes, type, { side: TEXTURE_SIDE }))
  let bytes = await io.writeBinary(document)
  if (bytes.byteLength > limitBytes && packShapes(document, gltf.extensions.KHRMeshQuantization)) bytes = await io.writeBinary(document)
  if (bytes.byteLength > limitBytes) {
    const pngs = root.listTextures().filter((t) => t.getImage() && t.getMimeType() === 'image/png')
    if (pngs.length > 0) {
      await remake(document, pngs, (b, type) => picture(b, type, { jpeg: true }))
      bytes = await io.writeBinary(document)
    }
  }
  return { bytes, largeTextures }
}

/**
 * The browser's picture maker: smaller (`side`), or a JPEG if nothing in it is see-through (`jpeg`).
 * Colours are passed through untouched: a normal map is numbers, not a picture.
 */
export async function browserPicture(bytes, mimeType, { side = Infinity, jpeg = false }) {
  const plain = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }
  let bitmap = await createImageBitmap(new Blob([bytes], { type: mimeType }), plain)
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale))
  if (scale < 1) {
    const full = bitmap
    bitmap = await createImageBitmap(full, { ...plain, resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
    full.close()
  }
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: jpeg })
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  if (jpeg) {
    const { data } = context.getImageData(0, 0, width, height)
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return null
  }
  const blob = await canvas.convertToBlob({ type: jpeg ? 'image/jpeg' : mimeType, quality: 0.92 })
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type }
}
