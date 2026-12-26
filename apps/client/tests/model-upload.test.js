// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// model-upload.test.js — a model file from this device (devtasks/PREBRIEF-model-upload.md §7).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readModelFile, uploadModelFile, uploadProblem, UPLOAD_TEXT } from '../src/model-upload.js'
import { createModelForm, modelNameFromFile, FILE_NOTE, PRIVACY_NOTE } from '../src/model-form.js'

function glb(json = { asset: { version: '2.0' } }) {
  let text = JSON.stringify(json); while (text.length % 4) text += ' '
  const b = Buffer.alloc(20 + text.length)
  b.writeUInt32LE(0x46546c67, 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(b.length, 8)
  b.writeUInt32LE(text.length, 12); b.writeUInt32LE(0x4e4f534a, 16); b.write(text, 20)
  return b
}
const file = (name, bytes) => new File([bytes], name)
const settle = () => new Promise((r) => setTimeout(r, 0))

test('readModelFile: a .glb gets the address its bytes have', async () => {
  const bytes = glb()
  const got = await readModelFile(file('My chair.glb', bytes))
  const sha = createHash('sha256').update(bytes).digest('hex')
  assert.equal(got.ok, true)
  assert.equal(got.sha256, sha)
  assert.equal(got.url, `/api/models/${sha}.glb`)
  assert.equal(got.name, 'My chair.glb')
})

test('readModelFile: each refusal says what to do', async () => {
  const say = async (f, o) => (await readModelFile(f, o)).message
  assert.equal(await say(file('a.zip', 'PK')), UPLOAD_TEXT.zip)
  assert.equal(await say(file('a.gltf', '{}')), UPLOAD_TEXT.gltf)
  assert.equal(await say(file('a.fbx', 'Kaydara')), UPLOAD_TEXT.kind)
  assert.equal(await say(file('a.glb', 'nope')), UPLOAD_TEXT.damaged)
  assert.equal(await say(file('a.glb', glb().subarray(0, 40))), UPLOAD_TEXT.damaged)
  assert.equal(await say(file('a.glb', glb({ images: [{ uri: 'wood.png' }] }))), UPLOAD_TEXT.parts)
  assert.match(await say(file('a.glb', Buffer.concat([Buffer.from('glTF'), Buffer.alloc(3 * 1024 * 1024)])), { limitBytes: 1024 * 1024 }), /3\.0 MB.*1 MB/)
  assert.equal(await say(file('dog.blend', Buffer.alloc(3 * 1024 * 1024, 'BLENDER')), { limitBytes: 1024 * 1024 }), UPLOAD_TEXT.kind, 'its kind, not its size')
  assert.equal((await readModelFile(file('a.glb', glb({ images: [{ uri: 'data:image/png;base64,AA==' }] })))).ok, true)
  assert.equal((await readModelFile(file('no extension', glb()))).ok, true, 'a phone may hide the extension')
})

test('uploadProblem: only in a world on this site, and signed in', () => {
  const pageOrigin = 'https://ewwb.dev'
  assert.equal(uploadProblem({ worldBaseUrl: 'https://ewwb.dev/worlds/a/home', pageOrigin, signedIn: true }), null)
  assert.equal(uploadProblem({ worldBaseUrl: 'https://ewwb.dev/', pageOrigin, signedIn: false }), UPLOAD_TEXT.signedOut)
  assert.equal(uploadProblem({ worldBaseUrl: 'https://other.example/', pageOrigin, signedIn: true }), UPLOAD_TEXT.elsewhere)
  assert.equal(uploadProblem({ worldBaseUrl: null, pageOrigin, signedIn: true }), UPLOAD_TEXT.elsewhere)
})

function net({ list = { files: [], usedBytes: 0, limitBytes: 1e6 }, listStatus = 200, status = 201, answer = null, hang = false } = {}) {
  const sent = []
  return {
    sent,
    fetchFn: async () => ({ ok: listStatus === 200, status: listStatus, json: async () => list }),
    createRequest: () => ({
      upload: {}, setRequestHeader() {}, open(method, url) { this.url = url },
      send(body) {
        sent.push({ url: this.url, body })
        this.upload.onprogress({ lengthComputable: true, loaded: 1, total: 2 })
        if (hang) return
        this.status = status; this.responseText = typeof answer === 'string' ? answer : JSON.stringify(answer)
        status === 0 ? this.onerror() : this.onload()
      },
      abort() { this.onabort() },
    }),
  }
}

test('uploadModelFile: sends once, reports progress, and checks what the server got', async () => {
  const f = await readModelFile(file('a&b.glb', glb()))
  const n = net({ answer: { sha256: f.sha256 } })
  const seen = []
  assert.deepEqual(await uploadModelFile(f, { ...n, onProgress: (x) => seen.push(x) }), { ok: true })
  assert.deepEqual(seen, [0.5])
  assert.equal(n.sent[0].url, '/api/models?name=a%26b.glb')
  assert.equal((await uploadModelFile(f, net({ answer: { sha256: 'other' } }))).ok, false)
})

test('uploadModelFile: a file already there is not sent, even with no space left', async () => {
  const f = await readModelFile(file('a.glb', glb()))
  const n = net({ list: { files: [{ sha256: f.sha256 }], usedBytes: 10, limitBytes: 10 } })
  assert.equal((await uploadModelFile(f, n)).ok, true)
  assert.equal(n.sent.length, 0)
  const full = net({ list: { files: [], usedBytes: 10, limitBytes: 10 } })
  assert.match((await uploadModelFile(f, full)).message, /0\.0 MB left/)
  assert.equal(full.sent.length, 0)
})

test('uploadModelFile: what each failure says', async () => {
  const f = await readModelFile(file('a.glb', glb()))
  const say = async (o) => (await uploadModelFile(f, net(o))).message
  assert.equal(await say({ listStatus: 401 }), UPLOAD_TEXT.signedOut)
  assert.equal(await say({ status: 0 }), UPLOAD_TEXT.network)
  assert.equal(await say({ status: 507, answer: { error: 'no room' } }), 'no room')
  assert.match(await say({ status: 502, answer: '<html>' }), /502/)
  const stop = new AbortController()
  const going = uploadModelFile(f, { ...net({ hang: true }), signal: stop.signal })
  await settle(); stop.abort()
  assert.equal((await going).aborted, true)
})

// ── The form ────────────────────────────────────────────────────────────────

function el() {
  const on = {}
  return { value: '', textContent: '', title: '', disabled: false, checked: false, style: { display: 'none' }, clicks: 0,
    addEventListener: (t, f) => { on[t] = f }, fire: (t) => on[t]?.(), click() { this.clicks += 1 } }
}

function formHarness({ check = async () => ({ ok: true, vertices: 3, bytes: 9, bounds: [1, 1, 1], sha256: 'f'.repeat(64), kind: 'glb' }), read, upload, problem = () => null } = {}) {
  const names = ['form', 'url', 'privacy', 'check', 'status', 'pinRow', 'pin', 'error', 'save', 'cancel', 'choose', 'fileInput', 'fileName']
  const elements = Object.fromEntries(names.map((n) => [n, el()]))
  const calls = { checks: [], uploads: [], added: [], dropped: 0 }
  const state = { allowed: true }
  const form = createModelForm({ elements, deps: {
    checkModel: (a) => { calls.checks.push(a); return check(a) },
    readFile: read ?? (async (f) => ({ ok: true, name: f.name, url: `/api/models/${'a'.repeat(64)}.glb`, sha256: 'a'.repeat(64), bytes: new Uint8Array(4) })),
    uploadFile: (f, o) => { calls.uploads.push({ f, o }); return upload ? upload(f, o) : Promise.resolve({ ok: true }) },
    uploadProblem: problem,
    addNode: (d) => { calls.added.push(d); return 7 },
    firstFreeName: (t) => t,
    dispatchAllowed: () => state.allowed,
    onDropResult: () => { calls.dropped += 1 },
  } })
  form.wire(); form.open()
  return { elements, calls, form, state }
}
const later = () => { let resolve; const promise = new Promise((r) => { resolve = r }); return { promise, resolve } }

test('form: a file is checked, and sent only on Save; the object is pinned and named after it', async () => {
  const h = formHarness()
  h.elements.choose.fire('click')
  assert.equal(h.elements.fileInput.clicks, 1)
  h.elements.fileInput.files = [{ name: 'Old chair.v2.glb' }]
  h.elements.fileInput.fire('change')
  await settle()
  assert.equal(h.calls.checks[0].bytes.length, 4)
  assert.equal(h.elements.fileName.textContent, 'Old chair.v2.glb')
  assert.equal(h.elements.privacy.textContent, FILE_NOTE)
  assert.equal(h.elements.pinRow.style.display, 'none')
  assert.equal(h.elements.check.style.display, 'none')
  assert.equal(h.elements.save.disabled, false)
  assert.equal(h.calls.uploads.length, 0, 'nothing is sent before Save')

  await h.form.save()
  assert.equal(h.calls.uploads.length, 1)
  assert.equal(h.calls.added[0].name, 'Old chair.v2')
  assert.deepEqual(h.calls.added[0].extras.atrium.model, { url: `/api/models/${'a'.repeat(64)}.glb`, bounds: [1, 1, 1], sha256: 'a'.repeat(64) })
})

test('form: an address takes a file’s place, and a file an address’s', async () => {
  const h = formHarness()
  h.elements.url.value = 'https://h/x.glb'; h.elements.url.fire('input')
  await h.form.chooseFile({ name: 'a.glb' })
  assert.equal(h.elements.url.value, '')
  assert.ok(h.form.state.file)
  h.elements.url.value = 'https://h/y.glb'; h.elements.url.fire('input')
  assert.equal(h.form.state.file, null)
  assert.equal(h.form.canSave(), false)
  assert.equal(h.elements.privacy.textContent, PRIVACY_NOTE)
  await h.form.check(); await h.form.save()
  assert.equal(h.calls.uploads.length, 0)
  assert.equal(h.calls.added[0].extras.atrium.model.url, 'https://h/y.glb')
})

test('form: a refused file says why, and the card stays usable', async () => {
  const h = formHarness({ read: async () => ({ ok: false, message: 'too big' }) })
  await h.form.chooseFile({ name: 'a.glb' })
  assert.equal(h.elements.error.textContent, 'too big')
  assert.equal(h.form.canSave(), false)
  assert.equal(h.elements.choose.disabled, false)
})

test('form: progress shows; no second Save; a failed upload adds nothing and can be tried again', async () => {
  let go = later()
  const h = formHarness({ upload: () => go.promise })
  await h.form.chooseFile({ name: 'a.glb' })
  const saving = h.form.save()
  h.calls.uploads[0].o.onProgress(0.456)
  assert.equal(h.elements.status.textContent, 'Uploading… 45%')
  assert.equal(h.elements.save.disabled, true)
  assert.equal(h.elements.choose.disabled, true)
  assert.equal(h.elements.cancel.disabled, false)
  assert.equal(h.form.save(), null)
  go.resolve({ ok: false, message: 'no luck' }); await saving
  assert.equal(h.calls.added.length, 0)
  assert.equal(h.elements.error.textContent, 'no luck')
  go = later(); const again = h.form.save(); go.resolve({ ok: true }); await again
  assert.equal(h.calls.added.length, 1)
})

test('form: Cancel while sending stops it, and a late answer adds nothing', async () => {
  const go = later()
  const h = formHarness({ upload: () => go.promise })
  await h.form.chooseFile({ name: 'a.glb' })
  const saving = h.form.save()
  h.elements.cancel.fire('click')
  assert.equal(h.calls.uploads[0].o.signal.aborted, true)
  go.resolve({ ok: true }); await saving
  assert.equal(h.calls.added.length, 0)
  assert.equal(h.form.isOpen(), false)
})

test('form: Cancel while the file is being read leaves nothing behind', async () => {
  const go = later()
  const h = formHarness({ read: () => go.promise })
  const choosing = h.form.chooseFile({ name: 'a.glb' })
  h.form.close(); h.form.open()
  go.resolve({ ok: true, name: 'a.glb', url: '/x', sha256: 'x', bytes: new Uint8Array(1) }); await choosing
  assert.equal(h.form.state.file, null)
  assert.equal(h.form.state.checking, false)
  assert.equal(h.calls.checks.length, 0)
})

test('form: an edit that begins during the upload: said, and Save again does not send again', async () => {
  const go = later()
  const h = formHarness({ upload: () => go.promise })
  await h.form.chooseFile({ name: 'a.glb' })
  const saving = h.form.save()
  h.state.allowed = false
  go.resolve({ ok: true }); await saving
  assert.equal(h.calls.added.length, 0)
  assert.match(h.elements.error.textContent, /uploaded/)
  h.state.allowed = true
  h.form.save()
  assert.equal(h.calls.uploads.length, 1)
  assert.equal(h.calls.added.length, 1)
})

test('form: where files can’t be uploaded the button is off, with the reason', () => {
  const h = formHarness({ problem: () => 'Sign in to upload a file.' })
  assert.equal(h.elements.choose.disabled, true)
  assert.equal(h.elements.fileName.textContent, 'Sign in to upload a file.')
})

test('modelNameFromFile', () => {
  assert.equal(modelNameFromFile('chair.glb'), 'chair')
  assert.equal(modelNameFromFile('what?#1.glb'), 'what?#1')
  assert.equal(modelNameFromFile('.glb'), 'Model')
  assert.equal(modelNameFromFile('noext'), 'noext')
})
