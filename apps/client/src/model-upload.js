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

import { MODEL_LIMITS, sha256Hex, sniffFormat } from '@atrium/client/model-fetch'

export const MODELS_PATH = '/api/models'

/** The address a file with this hash has on the world's own server. */
export const uploadedModelUrl = (sha256) => `${MODELS_PATH}/${sha256}.glb`

const megabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1)
const no = (message) => ({ ok: false, message })

export const UPLOAD_TEXT = Object.freeze({
  zip: 'Zip files can’t be opened yet. If there is a .glb inside, unzip it and choose that.',
  gltf: 'A .gltf keeps its shapes and textures in other files. Choose a .glb, which holds everything.',
  kind: 'Atrium can’t use this kind of file. Look for a .glb (or “glTF binary”) among the model’s downloads.',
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

/**
 * @param {File} file
 * @returns {Promise<{ ok: true, name: string, url: string, sha256: string, bytes: Uint8Array } | { ok: false, message: string }>}
 */
export async function readModelFile(file, { limitBytes = MODEL_LIMITS.modelBytes } = {}) {
  const name = String(file?.name ?? '')
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? ''
  if (ext === 'zip') return no(UPLOAD_TEXT.zip)
  if (ext === 'gltf') return no(UPLOAD_TEXT.gltf)
  // What it is comes before how big it is: a smaller .blend would be no use either.
  let start
  try { start = new Uint8Array(await file.slice(0, 4).arrayBuffer()) } catch { return no(UPLOAD_TEXT.unreadable) }
  if (sniffFormat(start) !== 'glb') return no(ext === 'glb' ? UPLOAD_TEXT.damaged : UPLOAD_TEXT.kind)
  if (file.size > limitBytes) return no(`This file is ${megabytes(file.size)} MB. The most a model can be is ${megabytes(limitBytes).replace('.0', '')} MB.`)

  let bytes
  try { bytes = new Uint8Array(await file.arrayBuffer()) } catch { return no(UPLOAD_TEXT.unreadable) }
  const json = glbJson(bytes)
  if (!json) return no(UPLOAD_TEXT.damaged)
  const outside = [...(json.buffers ?? []), ...(json.images ?? [])].some((e) => typeof e?.uri === 'string' && !e.uri.startsWith('data:'))
  if (outside) return no(UPLOAD_TEXT.parts)

  const sha256 = await sha256Hex(bytes)
  return { ok: true, name, url: uploadedModelUrl(sha256), sha256, bytes }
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
      if (mine.files?.some((f) => f.sha256 === file.sha256)) return { ok: true }
      const left = mine.limitBytes - mine.usedBytes
      if (file.bytes.byteLength > left) {
        return no(`You have ${megabytes(Math.max(0, left))} MB left of your ${megabytes(mine.limitBytes).replace('.0', '')} MB for uploaded models, and this file is ${megabytes(file.bytes.byteLength)} MB.`)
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
