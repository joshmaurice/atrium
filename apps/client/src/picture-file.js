// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * picture-file.js — an image from this device, made into the .glb that is uploaded
 * (devtasks/PREBRIEF-pictures-notes.md §3.1, §3.2).
 *
 * The chosen file's own bytes are never sent. The browser draws the picture again, which
 * turns a phone's photo the right way up, puts its colours in sRGB, and leaves behind
 * what else the file says, such as where it was taken.
 *
 * The .glb holds it twice: at 1024 on the flat shape, for the world, and at 2048 with no
 * material using it, for the large view. The second is never decoded with the model, so
 * it takes no texture memory (`drawnImages`, model-parse.js).
 */

import { MODEL_LIMITS, sha256Hex } from '@atrium/client/model-fetch'
import { browserGltf, readModelFile, uploadedModelUrl, SOURCE_LIMITS, UPLOAD_TEXT } from './model-upload.js'
import { browserPicture, seeThrough } from './model-shrink.js'
import { PICTURE_SIDE_M } from './picture.js'
import { isTextFile, readTextFile } from './note-file.js'

export const WORLD_SIDE = 1024
export const LARGE_SIDE = 2048
/** A decoded picture is held at 4 bytes a point: this many is 400 MB. */
export const MAX_PIXELS = 100_000_000

const no = (message) => ({ ok: false, message, canShrink: false })
const STOPPED = { ok: false, aborted: true, message: 'cancelled' }

/** What kind of image these first bytes are, or null. Some of these a browser may not open. */
export function sniffPicture(bytes) {
  const text = (from, to) => String.fromCharCode(...bytes.subarray(from, to))
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (bytes[0] === 0x89 && text(1, 4) === 'PNG') return 'png'
  if (text(0, 4) === 'GIF8') return 'gif'
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp'
  if (text(0, 2) === 'BM') return 'bmp'
  if (text(4, 8) === 'ftyp') {
    const brand = text(8, 12)
    if (/^avi[fs]$/.test(brand)) return 'avif'
    if (/^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(brand)) return 'heic'
  }
  return null
}

/** The size of a picture fitted to `side`; never larger than it is. */
export function fitted(width, height, side) {
  const scale = Math.min(1, side / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** The browser's part: open a file, and draw it at a size. */
export const browserDrawing = {
  /** Turned as the file says: some browsers must be asked to, and some don't know the word. Throws if it can't be opened. */
  open: async (file) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file))
    return { bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
  },
  /** One size of it, as bytes: a JPEG, or a PNG when something in it is see-through. */
  draw: async (opened, { width, height }, { file, kind, quality }) => {
    opened.clear ??= kind !== 'jpeg' && seeThrough(opened.bitmap)   // looked at once, for both sizes
    if (opened.clear) {
      // by way of WebGL: a canvas forgets the colour of what is nearly clear, and leaves a dark edge
      const made = await browserPicture(new Uint8Array(await file.arrayBuffer()), `image/${kind}`, { side: Math.max(width, height) }).catch(() => null)
      if (made?.mimeType === 'image/png') return made
    }
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.drawImage(opened.bitmap, 0, 0, width, height)
    const blob = await canvas.convertToBlob({ type: opened.clear ? 'image/png' : 'image/jpeg', quality })
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type }
  },
}

/**
 * The .glb: an upright flat shape, `PICTURE_SIDE_M` on its long side, about its own middle,
 * facing +Z, seen from both sides and in its own colours whatever the light.
 * @param {{ world: { bytes, mimeType }, large: { bytes, mimeType }|null, width: number, height: number, gltf: object }} args
 */
export async function makePictureGlb({ world, large, width, height, gltf }) {
  const { Document, WebIO } = gltf.core
  const { KHRMaterialsUnlit, ALL_EXTENSIONS } = gltf.extensions
  const document = new Document()
  const buffer = document.createBuffer()
  const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const x = PICTURE_SIDE_M * width / Math.max(width, height) / 2
  const y = PICTURE_SIDE_M * height / Math.max(width, height) / 2

  const texture = document.createTexture('world').setImage(world.bytes).setMimeType(world.mimeType)
  if (large) document.createTexture('large').setImage(large.bytes).setMimeType(large.mimeType)
  const material = document.createMaterial('Picture').setBaseColorTexture(texture).setDoubleSided(true)
    .setMetallicFactor(0).setRoughnessFactor(1)
    .setExtension('KHR_materials_unlit', document.createExtension(KHRMaterialsUnlit).createUnlit())
  if (world.mimeType === 'image/png') material.setAlphaMode('BLEND')
  const info = material.getBaseColorTextureInfo()   // the edges don't take colour from the other side
  info.setWrapS(33071).setWrapT(33071)

  const primitive = document.createPrimitive().setMaterial(material)
    .setIndices(accessor('SCALAR', new Uint16Array([0, 1, 2, 0, 2, 3])))
    .setAttribute('POSITION', accessor('VEC3', new Float32Array([-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0])))
    .setAttribute('NORMAL', accessor('VEC3', new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])))
    .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array([0, 1, 1, 1, 1, 0, 0, 0])))
  const scene = document.createScene().addChild(document.createNode('Picture').setMesh(document.createMesh('Picture').addPrimitive(primitive)))
  document.getRoot().setDefaultScene(scene)
  // so that one of Your files, added again, is a picture again
  document.getRoot().getAsset().extras = { atrium: { picture: true } }
  return new WebIO().registerExtensions(ALL_EXTENSIONS).writeBinary(document)
}

/** Does this loaded file say it is a picture? (`asset`: the glTF's own) */
export const saysPicture = (asset) => asset?.extras?.atrium?.picture === true

const tooLarge = ({ width, height }) => no(`This picture is ${width} × ${height}, too large to open here. Make it smaller first.`)

/** The width and height a PNG, JPEG or WebP gives near its beginning; null when it isn't found there. */
async function sizeSaid(file, headerOf) {
  try { return headerOf(new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer())) } catch { return null }
}

/**
 * Read a chosen image and make it the .glb that would be uploaded.
 * `headerOf`: the renderer's `imageHeader`, which the page passes in.
 * @returns the same as `readModelFile`, with `picture: { width, height }` when it is one
 */
export async function readPictureFile(file, kind, {
  signal = null, limitBytes = MODEL_LIMITS.modelBytes, sourceLimits = SOURCE_LIMITS, loadGltf = browserGltf, drawing = browserDrawing, headerOf = null,
} = {}) {
  const name = String(file.name ?? '')
  if (file.size > sourceLimits.fileBytes) {
    const mb = (bytes) => (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')
    return no(`This picture is ${mb(file.size)} MB. The most Atrium can open is ${mb(sourceLimits.fileBytes)} MB.`)
  }
  // what the file says of its size, before it is opened: that alone takes 4 bytes a point, and can end a phone's page
  const said = headerOf ? await sizeSaid(file, headerOf) : null
  if (said && said.width * said.height > MAX_PIXELS) return tooLarge(said)
  let opened
  try { opened = await drawing.open(file) } catch {
    return no(kind === 'heic'
      ? 'This browser can’t open an iPhone’s .heic photo. Save or share it as a JPEG, and choose that.'
      : 'This browser can’t open this picture. The file may be damaged. A JPEG or PNG works best.')
  }
  try {
    const { width, height } = opened
    if (width * height > MAX_PIXELS) return tooLarge(opened)
    if (signal?.aborted) return STOPPED
    const smaller = fitted(width, height, WORLD_SIDE), larger = fitted(width, height, LARGE_SIDE)
    const world = await drawing.draw(opened, smaller, { file, kind, quality: 0.88 })
    if (signal?.aborted) return STOPPED
    const large = larger.width > smaller.width || larger.height > smaller.height
      ? await drawing.draw(opened, larger, { file, kind, quality: 0.9 }) : null
    if (signal?.aborted) return STOPPED
    const bytes = await makePictureGlb({ world, large, width, height, gltf: await loadGltf() })
    if (bytes.byteLength > limitBytes) return no('This picture is too large to upload, even made smaller.')
    const sha256 = await sha256Hex(bytes)
    return { ok: true, name, url: uploadedModelUrl(sha256), sha256, bytes, was: null, canShrink: false, note: '', picture: { width, height } }
  } catch (error) {
    if (signal?.aborted) return STOPPED
    console.warn('[picture-file] not made into a picture:', error)
    return no('Atrium couldn’t read this picture. Try saving it as a JPEG first.')
  } finally { opened.close() }
}

/** Whatever was chosen on the Upload card: the file itself says if it is a picture; its name, if it is a text. */
export async function readUploadFile(file, opts = {}) {
  let start
  try { start = new Uint8Array(await file.slice(0, 16).arrayBuffer()) } catch { return no(UPLOAD_TEXT.unreadable) }
  const kind = sniffPicture(start)
  if (kind) return readPictureFile(file, kind, opts)
  return isTextFile(file) ? readTextFile(file) : readModelFile(file, opts)
}
