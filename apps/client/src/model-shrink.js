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
 *   3. still over: pictures without see-through parts become JPEG, normal maps aside
 *      (JPEG blurs colour, and a normal map's colours are directions).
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

const isNormalMap = (texture) => texture.listParents().some((p) => p.getNormalTexture?.() === texture || p.getClearcoatNormalTexture?.() === texture)

function glbJson(bytes) {
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true)
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
}

/** New pictures from `make(bytes, mimeType)`, which answers null to keep one as it is. */
async function remake(document, textures, make, going) {
  for (const texture of textures) {
    going()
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
 * @param {() => void} [args.going]  called between steps; throws to stop
 * @returns {Promise<{ bytes: Uint8Array, largeTextures: boolean, lost: string[], kept: string[]|null }>}
 *   `bytes` may still be over the limit. `lost`: extensions glTF-Transform doesn't know, gone
 *   from the result. `kept`: those a model that fits would have lost, so it was left alone.
 */
export async function makeGlb({ source, shrink, limitBytes, gltf, picture, going = () => {} }) {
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

  if (source.glb && source.glb.byteLength <= limitBytes && !(shrink && largeTextures)) return { bytes: source.glb, largeTextures, lost: [], kept: null }
  const known = new Set(gltf.extensions.ALL_EXTENSIONS.map((e) => e.EXTENSION_NAME))
  const json = source.json ?? glbJson(source.glb)
  const lost = (json.extensionsUsed ?? []).filter((name) => !known.has(name))
  if (source.glb && source.glb.byteLength <= limitBytes && lost.length > 0) return { bytes: source.glb, largeTextures, lost: [], kept: lost }
  going()

  // A .glb holds one buffer
  const [buffer = document.createBuffer(), ...others] = root.listBuffers()
  for (const accessor of root.listAccessors()) accessor.setBuffer(buffer)
  for (const other of others) other.dispose()

  if (shrink && largeTextures) await remake(document, large, (bytes, type) => picture(bytes, type, { side: TEXTURE_SIDE }), going)
  going()
  let bytes = await io.writeBinary(document)
  if (bytes.byteLength > limitBytes && packShapes(document, gltf.extensions.KHRMeshQuantization)) bytes = await io.writeBinary(document)
  if (bytes.byteLength > limitBytes) {
    const pngs = root.listTextures().filter((t) => t.getImage() && t.getMimeType() === 'image/png' && !isNormalMap(t))
    if (pngs.length > 0) {
      await remake(document, pngs, (b, type) => picture(b, type, { jpeg: true }), going)
      bytes = await io.writeBinary(document)
    }
  }
  return { bytes, largeTextures, lost, kept: null }
}

/**
 * `pixels` (RGBA, a byte each) averaged down to `width` × `height`. Each channel by
 * itself: glTF's colour is not multiplied by its alpha, and in many models the
 * alpha of a solid material is something else, or nothing.
 */
export function averageDown(pixels, fromWidth, fromHeight, width, height) {
  const out = new Uint8ClampedArray(width * height * 4)
  const spans = (from, to) => Array.from({ length: to }, (_, i) => [Math.floor(i * from / to), Math.max(Math.floor(i * from / to) + 1, Math.ceil((i + 1) * from / to))])
  const xs = spans(fromWidth, width), ys = spans(fromHeight, height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let j = ys[y][0]; j < ys[y][1]; j += 1) {
        for (let k = (j * fromWidth + xs[x][0]) * 4, end = (j * fromWidth + xs[x][1]) * 4; k < end; k += 4) {
          r += pixels[k]; g += pixels[k + 1]; b += pixels[k + 2]; a += pixels[k + 3]; n += 1
        }
      }
      const at = (y * width + x) * 4
      out[at] = Math.round(r / n); out[at + 1] = Math.round(g / n); out[at + 2] = Math.round(b / n); out[at + 3] = Math.round(a / n)
    }
  }
  return out
}

let crcTable = null
function crc32(...parts) {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k += 1) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n })
  let c = 0xffffffff
  for (const part of parts) for (let i = 0; i < part.length; i += 1) c = crcTable[(c ^ part[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** An RGBA PNG of exactly these bytes: a canvas would lose the colour where alpha is low. */
export async function encodePng(pixels, width, height) {
  const row = width * 4, raw = new Uint8Array((row + 1) * height)
  for (let y = 0; y < height; y += 1) {   // each row as its difference from the one above, which packs well
    const at = y * (row + 1); raw[at] = 2
    for (let x = 0; x < row; x += 1) raw[at + 1 + x] = pixels[y * row + x] - (y > 0 ? pixels[(y - 1) * row + x] : 0)
  }
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  const chunk = (type, data) => {
    const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer), name = new TextEncoder().encode(type)
    view.setUint32(0, data.length); out.set(name, 4); out.set(data, 8); view.setUint32(8 + data.length, crc32(name, data))
    return out
  }
  const head = new Uint8Array(13), view = new DataView(head.buffer)
  view.setUint32(0, width); view.setUint32(4, height); head[8] = 8; head[9] = 6
  const parts = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), chunk('IHDR', head), chunk('IDAT', packed), chunk('IEND', new Uint8Array(0))]
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

/** A bitmap's own RGBA bytes, by way of WebGL: a 2D canvas multiplies colour by alpha. Null if there's no WebGL. */
function rawPixels(bitmap) {
  const { width, height } = bitmap
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2')
  if (!gl) return null
  try {
    if (Math.max(width, height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return null
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer())
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null
    const pixels = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return gl.getError() === gl.NO_ERROR ? pixels : null
  } finally { gl.getExtension('WEBGL_lose_context')?.loseContext() }
}

/**
 * The browser's picture maker: smaller (`side`), or a JPEG if nothing in it is see-through (`jpeg`).
 * Colours are passed through untouched: a normal map is numbers, not a picture. One with
 * any alpha never goes through a 2D canvas (Duet's S-3), and stays as it is if there is no other way.
 */
export async function browserPicture(bytes, mimeType, { side = Infinity, jpeg = false }) {
  const plain = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }
  const full = await createImageBitmap(new Blob([bytes], { type: mimeType }), plain)
  try {
    const scale = Math.min(1, side / Math.max(full.width, full.height))
    const width = Math.max(1, Math.round(full.width * scale)), height = Math.max(1, Math.round(full.height * scale))
    if (mimeType !== 'image/jpeg' && seeThrough(full)) {
      if (jpeg) return null
      const pixels = rawPixels(full)
      return pixels && { bytes: await encodePng(averageDown(pixels, full.width, full.height, width, height), width, height), mimeType: 'image/png' }
    }
    const small = scale < 1 ? await createImageBitmap(full, { ...plain, resizeWidth: width, resizeHeight: height, resizeQuality: 'high' }) : full
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d').drawImage(small, 0, 0)
    if (small !== full) small.close()
    const blob = await canvas.convertToBlob({ type: jpeg ? 'image/jpeg' : mimeType, quality: 0.92 })
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type }
  } finally { full.close() }
}

/** Is any alpha below 255? Read in strips, so a 4096 picture isn't held twice over. */
export function seeThrough(bitmap) {
  const strip = Math.min(256, bitmap.height)
  const context = new OffscreenCanvas(bitmap.width, strip).getContext('2d', { willReadFrequently: true })
  for (let y = 0; y < bitmap.height; y += strip) {
    context.clearRect(0, 0, bitmap.width, strip)
    context.drawImage(bitmap, 0, -y)
    const { data } = context.getImageData(0, 0, bitmap.width, Math.min(strip, bitmap.height - y))
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return true
  }
  return false
}
