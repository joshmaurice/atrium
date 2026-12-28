// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * model-upload.js — a model file from this device (devtasks/PREBRIEF-model-upload.md §3.1).
 *
 * No DOM. `readModelFile` reads and refuses in the browser, before anything is
 * sent; `uploadModelFile` sends. An uploaded file's address is its SHA-256, so
 * it is known before the upload: the Model form checks the file under the
 * address it will have, and Add downloads nothing.
 */

import { MODEL_LIMITS, sha256Hex, sniffFormat, unsupportedExtension } from '@atrium/client/model-fetch'
import { listZip, unzip, ZipError } from './zip-read.js'
import { makeGlb, browserPicture } from './model-shrink.js'

export const MODELS_PATH = '/api/models'

/** The address a file with this hash has on the world's own server. */
export const uploadedModelUrl = (sha256) => `${MODELS_PATH}/${sha256}.glb`

/** What may be opened to begin with: a phone has to hold it, unpacked, in memory. */
export const SOURCE_LIMITS = Object.freeze({ fileBytes: 100 * 1024 * 1024, unpackedBytes: 200 * 1024 * 1024 })

const megabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1)
const no = (message) => ({ ok: false, message })

export const UPLOAD_TEXT = Object.freeze({
  gltf: 'A .gltf keeps its shapes and textures in other files. Choose the .zip it came in, or a .glb.',
  zipDamaged: 'This .zip is damaged, or isn’t finished downloading.',
  zipLocked: 'This .zip has a password, so Atrium can’t open it.',
  zipBig: 'This .zip holds too much to open here.',
  kind: 'Atrium can’t use this kind of file. For a 3D model, look for a .glb (or “glTF binary”) among its downloads; a .zip with a glTF in it works too. For a picture, use a JPEG or PNG; for text, a .txt.',
  damaged: 'This .glb is damaged, or isn’t finished downloading.',
  parts: 'This .glb needs other files that aren’t in it, so it can’t be uploaded.',
  unreadable: 'The file couldn’t be read.',
  signedOut: 'Sign in to upload a file.',
  elsewhere: 'Files can only be uploaded in a world on this site.',
  network: 'The upload didn’t get through. Try again.',
})

/** The JSON of a GLB whose lengths agree, or null. */
function glbJson(bytes) {
  if (bytes.byteLength < 20) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const length = view.getUint32(12, true)
  if (view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.byteLength) return null
  if (view.getUint32(16, true) !== 0x4e4f534a || length > bytes.byteLength - 20) return null
  try { return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))) } catch { return null }
}

const outsideFiles = (json) => [...new Set([...(json.buffers ?? []), ...(json.images ?? [])]
  .map((e) => e?.uri).filter((uri) => typeof uri === 'string' && !uri.startsWith('data:')))]

const extension = (name) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? ''
const list = (names) => `${names.slice(0, 3).map((n) => String(n).slice(0, 60)).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`
const folder = (path) => path.slice(0, path.lastIndexOf('/') + 1)

/** The zip's entry a .gltf means by `uri`: beside it, else the only file of that name. */
export function findBeside(entries, gltfPath, uri) {
  let name = uri
  try { name = decodeURIComponent(uri) } catch { /* a bare % */ }
  const parts = []
  for (const part of (folder(gltfPath) + name.replaceAll('\\', '/')).split('/')) {
    if (part === '..') parts.pop()
    else if (part !== '.' && part !== '') parts.push(part)
  }
  const want = parts.join('/').toLowerCase()
  const exact = entries.find((e) => e.path.toLowerCase() === want)
  if (exact) return exact
  const last = `/${parts.at(-1)?.toLowerCase()}`
  const same = entries.filter((e) => `/${e.path.toLowerCase()}`.endsWith(last))
  return same.length === 1 ? same[0] : null
}

/** The model in a zip, as `makeGlb`'s source: a .glb if there is one, else a .gltf and its files. */
async function zipSource(bytes, unpackedBytes, going) {
  const entries = listZip(bytes)
  const depth = (e) => e.path.split('/').length
  const first = (ext) => entries.filter((e) => extension(e.path) === ext).sort((a, b) => depth(a) - depth(b) || b.size - a.size)[0]
  let left = unpackedBytes
  const take = async (entry) => { going(); const out = await unzip(bytes, entry, left); left -= out.byteLength; return out }

  const glb = first('glb')
  if (glb) return { source: { glb: await take(glb) } }
  const gltf = first('gltf')
  if (!gltf) {
    const kinds = [...new Set(entries.map((e) => extension(e.path)).filter(Boolean))].slice(0, 6)
    return no(`There’s no glTF model in this .zip${kinds.length ? `, only ${kinds.map((k) => `.${k}`).join(', ')}` : ''}. Look for a glTF or .glb download.`)
  }
  let json
  try { json = JSON.parse(new TextDecoder().decode(await take(gltf))) } catch (error) {
    if (error instanceof ZipError) throw error
    return no(UPLOAD_TEXT.zipDamaged)
  }
  const resources = {}
  const taken = new Map()
  for (const uri of outsideFiles(json)) {
    const entry = findBeside(entries, gltf.path, uri)
    if (!entry) return no(`The model in this .zip needs “${uri.slice(0, 80)}”, which isn’t in it.`)
    if (!taken.has(entry)) taken.set(entry, await take(entry))
    resources[uri] = taken.get(entry)
  }
  return { source: { json, resources } }
}

class Stopped extends Error {}
const STOPPED = { ok: false, aborted: true, message: 'cancelled' }

export const browserGltf = async () => {
  const [core, extensions] = await Promise.all([import('@gltf-transform/core'), import('@gltf-transform/extensions')])
  return { core, extensions }
}

/**
 * Read a chosen file and make it the .glb that would be uploaded.
 *
 * @param {File} file   a .glb, or a .zip with a .glb or a .gltf in it
 * @param {object} [opts]
 * @param {boolean} [opts.shrink]  textures down to 1024 (the card's box)
 * @param {AbortSignal} [opts.signal]  the card moved on: stop at the next step
 * @returns {Promise<{ ok: true, name: string, url: string, sha256: string, bytes: Uint8Array, was: number|null, canShrink: boolean, note: string }
 *   | { ok: false, message: string, canShrink?: boolean }>}  `was`: its size before, when it was made smaller
 */
export async function readModelFile(file, {
  shrink = true, limitBytes = MODEL_LIMITS.modelBytes, sourceLimits = SOURCE_LIMITS,
  loadGltf = browserGltf, picture = browserPicture, signal = null,
} = {}) {
  const going = () => { if (signal?.aborted) throw new Stopped() }
  const name = String(file?.name ?? '')
  const ext = extension(name)
  if (ext === 'gltf') return no(UPLOAD_TEXT.gltf)
  // What it is comes before how big it is: a smaller .blend would be no use either.
  let start
  try { start = new Uint8Array(await file.slice(0, 4).arrayBuffer()) } catch { return no(UPLOAD_TEXT.unreadable) }
  const zipped = start[0] === 0x50 && start[1] === 0x4b
  if (!zipped && sniffFormat(start) !== 'glb') {
    return no(ext === 'glb' ? UPLOAD_TEXT.damaged : ext === 'zip' ? UPLOAD_TEXT.zipDamaged : UPLOAD_TEXT.kind)
  }
  if (file.size > sourceLimits.fileBytes) {
    return no(`This file is ${megabytes(file.size)} MB. The most Atrium can open is ${megabytes(sourceLimits.fileBytes).replace('.0', '')} MB.`)
  }

  let source
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (zipped) {
      const found = await zipSource(bytes, sourceLimits.unpackedBytes, going)
      if (!found.source) return found
      source = found.source
    } else source = { glb: bytes }
  } catch (error) {
    if (error instanceof Stopped) return STOPPED
    if (!(error instanceof ZipError)) return no(UPLOAD_TEXT.unreadable)
    return no(error.code === 'locked' ? UPLOAD_TEXT.zipLocked : error.code.startsWith('too-') ? UPLOAD_TEXT.zipBig : UPLOAD_TEXT.zipDamaged)
  }
  const json = source.glb ? glbJson(source.glb) : source.json
  if (!json) return no(UPLOAD_TEXT.damaged)
  if (source.glb && outsideFiles(json).length > 0) return no(UPLOAD_TEXT.parts)
  const unsupported = unsupportedExtension(json)
  if (unsupported) return no(`This model uses ${unsupported}, which Atrium can’t load yet.`)

  const was = source.glb ? source.glb.byteLength
    : JSON.stringify(json).length + [...new Set(Object.values(source.resources))].reduce((n, b) => n + b.byteLength, 0)
  let made
  try {
    made = await makeGlb({ source, shrink, limitBytes, gltf: await loadGltf(), picture, going })
  } catch (error) {
    if (error instanceof Stopped) return STOPPED
    console.warn('[model-upload] not made into a .glb:', error)
    return no('Atrium couldn’t read this model. The file may be damaged.')
  }
  const { bytes, largeTextures: canShrink, lost, kept } = made
  if (bytes.byteLength > limitBytes) {
    const most = `${megabytes(limitBytes).replace('.0', '')} MB`
    return { ...no(shrink || !canShrink
      ? `This model is ${megabytes(bytes.byteLength)} MB, even made smaller. The most it can be is ${most}.`
      : `This model is ${megabytes(bytes.byteLength)} MB with its full textures. The most it can be is ${most}.`), canShrink }
  }

  const sha256 = await sha256Hex(bytes)
  const smaller = bytes !== source.glb && was - bytes.byteLength > 0.05 * 1024 * 1024
  return {
    ok: true, name: zipped ? name.replace(/\.zip$/i, '') + '.glb' : name,
    url: uploadedModelUrl(sha256), sha256, bytes, was: smaller ? was : null, canShrink,
    note: kept ? `Its textures stay as they are: made smaller, it would lose ${list(kept)}.` : lost.length > 0 ? `Left out: ${list(lost)}.` : '',
  }
}

/** Why a file can't be uploaded here, or null. */
export function uploadProblem({ worldBaseUrl, pageOrigin, signedIn }) {
  let origin = null
  try { origin = new URL(worldBaseUrl).origin } catch { /* no world, or none on a server */ }
  if (origin === null || origin !== pageOrigin) return UPLOAD_TEXT.elsewhere
  return signedIn ? null : UPLOAD_TEXT.signedOut
}

/** POST with progress, which `fetch` can't report. Rejects only when aborted. */
function post(url, bytes, { signal, onProgress, createRequest }) {
  return new Promise((resolve, reject) => {
    const xhr = createRequest()
    const stop = () => xhr.abort()
    const end = (fn, value) => { signal?.removeEventListener('abort', stop); fn(value) }
    xhr.open('POST', url)
    xhr.setRequestHeader('Content-Type', 'model/gltf-binary')
    if (xhr.upload) xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress?.(e.loaded / e.total) }
    xhr.onload = () => {
      let body = null
      try { body = JSON.parse(xhr.responseText) } catch { /* a proxy's own page */ }
      end(resolve, { status: xhr.status, body })
    }
    xhr.onerror = () => end(resolve, { status: 0, body: null })
    xhr.ontimeout = xhr.onerror
    xhr.onabort = () => end(reject, new Error('aborted'))
    signal?.addEventListener('abort', stop)
    xhr.send(bytes)
  })
}

/**
 * Send a file `readModelFile` read, unless this account already has it there.
 *
 * @returns {Promise<{ ok: true } | { ok: false, message: string } | { ok: false, aborted: true, message: string }>}
 */
export async function uploadModelFile(file, {
  signal = null, onProgress = null,
  fetchFn = (...args) => globalThis.fetch(...args),
  createRequest = () => new XMLHttpRequest(),
} = {}) {
  const aborted = { ok: false, aborted: true, message: 'cancelled' }
  // What is stored already: no second upload, and "full" said before 25 MB is sent.
  try {
    const res = await fetchFn(MODELS_PATH, { signal, cache: 'no-store' })
    if (res.status === 401) return no(UPLOAD_TEXT.signedOut)
    if (res.ok) {
      const mine = await res.json()
      if (mine.files?.some((f) => f.sha256 === file.sha256 && f.there !== false)) return { ok: true }
      const left = mine.limitBytes - mine.usedBytes
      const listed = mine.files?.some((f) => f.sha256 === file.sha256)   // counted already; only its bytes are missing
      if (!listed && file.bytes.byteLength > left) {
        return no(`You have ${megabytes(Math.max(0, left))} MB left of your ${megabytes(mine.limitBytes).replace('.0', '')} MB for uploaded files, and this file is ${megabytes(file.bytes.byteLength)} MB.`)
      }
    }
  } catch { /* the upload itself will say */ }
  if (signal?.aborted) return aborted

  let sent
  try {
    sent = await post(`${MODELS_PATH}?name=${encodeURIComponent(file.name.slice(0, 200).toWellFormed?.() ?? file.name.slice(0, 200))}`, file.bytes, { signal, onProgress, createRequest })
  } catch { return aborted }
  if (sent.status === 401) return no(UPLOAD_TEXT.signedOut)
  if (sent.status === 200 || sent.status === 201) {
    // Other bytes arrived than were checked: don't add an object that points at nothing.
    return sent.body?.sha256 === file.sha256 ? { ok: true } : no(UPLOAD_TEXT.network)
  }
  if (sent.status === 0) return no(UPLOAD_TEXT.network)
  return no(sent.body?.error ?? `The server refused the file (${sent.status}).`)
}
