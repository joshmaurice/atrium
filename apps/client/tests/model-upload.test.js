// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// model-upload.test.js — a model file from this device (devtasks/PREBRIEF-model-upload.md §7).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { deflateRawSync } from 'node:zlib'
import { readModelFile as readFile, uploadModelFile, uploadProblem, findBeside, UPLOAD_TEXT } from '../src/model-upload.js'
import { listZip, unzip } from '../src/zip-read.js'
import { averageDown, encodePng } from '../src/model-shrink.js'
import { inflateSync } from 'node:zlib'
import { createModelForm, modelNameFromFile, FILE_NOTE, PRIVACY_NOTE } from '../src/model-form.js'

function glb(json = { asset: { version: '2.0' } }) {
  let text = JSON.stringify(json); while (text.length % 4) text += ' '
  const b = Buffer.alloc(20 + text.length)
  b.writeUInt32LE(0x46546c67, 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(b.length, 8)
  b.writeUInt32LE(text.length, 12); b.writeUInt32LE(0x4e4f534a, 16); b.write(text, 20)
  return b
}
// The page gets glTF-Transform from its import map; here it is the server's own copy.
const need = createRequire(new URL('../../../packages/server/package.json', import.meta.url))
const gltf = { core: need('@gltf-transform/core'), extensions: need('@gltf-transform/extensions') }
const readModelFile = (f, opts = {}) => readFile(f, { loadGltf: async () => gltf, picture: async () => null, ...opts })

/** `{ path: bytes }` as a .zip; `edit(entry)` may spoil one. */
function zip(files, { store = false, flags = 0, claim = null } = {}) {
  const local = [], central = []; let at = 0
  for (const [path, data] of Object.entries(files)) {
    const raw = Buffer.from(data), packed = store ? raw : deflateRawSync(raw), name = Buffer.from(path)
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(name.length, 26)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(flags, 8); c.writeUInt16LE(store ? 0 : 8, 10)
    c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(claim ?? raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42)
    local.push(l, name, packed); central.push(c, name); at += 30 + name.length + packed.length
  }
  const dir = Buffer.concat(central), e = Buffer.alloc(22)
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10)
  e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16)
  return Buffer.concat([...local, dir, e])
}

/** The first bytes of a PNG of this size: enough for its size to be read. */
function png(side, extra = 0) {
  const b = Buffer.alloc(33 + extra); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b)
  b.writeUInt32BE(side, 16); b.writeUInt32BE(side, 20); b[24] = 8; b[25] = 6
  return b
}

/** A `.gltf` with `n` points: position, normal and a texture position each, and a picture. */
function gltfFiles(n = 300, { side = 512, pictureBytes = 0, uvMax = 1 } = {}) {
  const f = new Float32Array(n * 8)
  for (let i = 0; i < n; i += 1) { f.set([Math.sin(i), i / n, 2], i * 3); f.set([0.6, -0.8, 0], n * 3 + i * 3); f.set([i / n * uvMax, 0.25], n * 6 + i * 2) }
  const view = (o, c) => ({ buffer: 0, byteOffset: o * 4 * n, byteLength: c * 4 * n })
  const acc = (v, type) => ({ bufferView: v, componentType: 5126, count: n, type })
  return {
    json: { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Dog' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, material: 0 }] }],
      accessors: [{ ...acc(0, 'VEC3'), min: [-1, 0, 2], max: [1, 1, 2] }, acc(1, 'VEC3'), acc(2, 'VEC2')],
      bufferViews: [view(0, 3), view(3, 3), view(6, 2)], buffers: [{ uri: 'scene.bin', byteLength: f.byteLength }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }], images: [{ uri: 'textures/dog%20skin.png' }] },
    bin: Buffer.from(f.buffer), skin: png(side, pictureBytes),
  }
}
const gltfZip = (g, over = {}) => zip({ 'dog/scene.gltf': JSON.stringify(g.json), 'dog/scene.bin': g.bin, 'dog/textures/dog skin.png': g.skin, ...over })
const open = (bytes) => new gltf.core.WebIO().registerExtensions(gltf.extensions.ALL_EXTENSIONS).readBinary(bytes)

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
  assert.equal(await say(file('a.zip', 'PK')), UPLOAD_TEXT.zipDamaged)
  assert.equal(await say(file('a.zip', 'not one')), UPLOAD_TEXT.zipDamaged)
  assert.equal(await say(file('a.gltf', '{}')), UPLOAD_TEXT.gltf)
  assert.equal(await say(file('a.fbx', 'Kaydara')), UPLOAD_TEXT.kind)
  assert.equal(await say(file('a.glb', 'nope')), UPLOAD_TEXT.damaged)
  assert.equal(await say(file('a.glb', glb().subarray(0, 40))), UPLOAD_TEXT.damaged)
  assert.equal(await say(file('a.glb', glb({ images: [{ uri: 'wood.png' }] }))), UPLOAD_TEXT.parts)
  assert.match(await say(file('a.glb', Buffer.concat([Buffer.from('glTF'), Buffer.alloc(3 * 1024 * 1024)])), { sourceLimits: { fileBytes: 1024 * 1024 } }), /3\.0 MB.*1 MB/)
  assert.equal(await say(file('dog.blend', Buffer.alloc(3 * 1024 * 1024, 'BLENDER')), { sourceLimits: { fileBytes: 1024 * 1024 } }), UPLOAD_TEXT.kind, 'its kind, not its size')
  assert.equal((await readModelFile(file('a.glb', glb({ asset: { version: '2.0' }, images: [{ uri: 'data:image/png;base64,AA==' }] })))).ok, true)
  assert.equal((await readModelFile(file('no extension', glb()))).ok, true, 'a phone may hide the extension')
})

test('zip: a .gltf and its files become one .glb, named after the zip', async () => {
  const g = gltfFiles()
  const got = await readModelFile(file('My dog.zip', gltfZip(g)))
  assert.equal(got.ok, true, got.message)
  assert.equal(got.name, 'My dog.glb')
  const root = (await open(got.bytes)).getRoot()
  assert.equal(root.listNodes()[0].getName(), 'Dog')
  assert.deepEqual([...root.listTextures()[0].getImage()], [...g.skin])
  assert.equal(root.listMeshes()[0].listPrimitives()[0].getAttribute('NORMAL').getComponentType(), 5126, 'it fits, so nothing is packed')
  assert.equal(got.sha256, createHash('sha256').update(got.bytes).digest('hex'))
})

test('zip: a .glb inside is taken as it is; macOS’s extras are not files', async () => {
  const bytes = glb()
  const got = await readModelFile(file('a.zip', zip({ '__MACOSX/._x.glb': 'junk', 'm/x.glb': bytes, 'm/scene.gltf': '{}' }, { store: true })))
  assert.ok(Buffer.from(got.bytes).equals(bytes))
})

test('zip: what is missing is named; what is there instead is listed', async () => {
  const g = gltfFiles()
  const { 'dog/scene.bin': bin, ...rest } = { 'dog/scene.gltf': JSON.stringify(g.json), 'dog/scene.bin': g.bin, 'dog/textures/dog skin.png': g.skin }
  assert.match((await readModelFile(file('a.zip', zip(rest)))).message, /“scene\.bin”/)
  assert.match((await readModelFile(file('a.zip', zip({ 'dog.fbx': 'x', 'dog.PNG': 'y' })))).message, /only \.fbx, \.png/)
  assert.equal((await readModelFile(file('a.zip', zip({ 'a.glb': glb() }, { flags: 1 })))).message, UPLOAD_TEXT.zipLocked)
})

test('zip: one that expands past the limit, or lies about its size, is stopped', async () => {
  const bomb = zip({ 'a.glb': Buffer.alloc(5e6) })
  assert.ok(bomb.length < 1e4)
  assert.equal((await readModelFile(file('a.zip', bomb), { sourceLimits: { fileBytes: 1e8, unpackedBytes: 1e6 } })).message, UPLOAD_TEXT.zipBig)
  const liar = zip({ 'a.glb': Buffer.alloc(5e6) }, { claim: 100 })
  await assert.rejects(unzip(liar, listZip(liar)[0], 1e6), { code: 'damaged' })
  assert.throws(() => listZip(liar.subarray(0, 40)), { code: 'damaged' })
})

test('zip: N-5, old names, a comment that looks like an end, and a stored entry that lies', async () => {
  const z = zip({ 'Xt.png': 'x' }), old = Buffer.from(z)
  for (let i = 0; i < old.length - 1; i += 1) if (old[i] === 0x58 && old[i + 1] === 0x74) old[i] = 0x82   // é in code page 437
  assert.equal(listZip(old)[0].path, 'ét.png')
  assert.equal(listZip(zip({ 'ét.png': 'x' }))[0].path, 'ét.png', 'UTF-8, though it doesn’t say so')
  const comment = Buffer.concat([Buffer.from('504b0506', 'hex'), Buffer.alloc(30, 1)]), noted = Buffer.concat([z, comment])
  noted.writeUInt16LE(comment.length, z.length - 2)
  assert.equal(listZip(noted).length, 1)
  const liar = zip({ 'a.glb': 'abcdef' }, { store: true, claim: 3 })
  await assert.rejects(unzip(liar, listZip(liar)[0], 100), { code: 'damaged' })
})

test('S-3: smaller by averaging keeps the colour where alpha is 0, and the PNG holds exactly that', async () => {
  const px = new Uint8Array(4 * 4 * 4)
  for (let i = 0; i < 16; i += 1) px.set([200, 100, i < 8 ? 40 : 60, i % 2 ? 0 : 255], i * 4)
  const half = averageDown(px, 4, 4, 2, 2)
  assert.deepEqual([...half.slice(0, 4)], [200, 100, 40, 128])
  assert.deepEqual([...averageDown(px, 4, 4, 3, 3).slice(0, 3)], [200, 100, 40])
  const clear = Uint8ClampedArray.from([250, 10, 20, 0, 1, 2, 3, 0, 9, 8, 7, 255, 4, 5, 6, 1]), file = Buffer.from(await encodePng(clear, 2, 2))
  assert.equal(gltf.core.ImageUtils.getSize(file, 'image/png')[0], 2)
  const raw = inflateSync(file.subarray(41, 41 + file.readUInt32BE(33))), back = []
  for (let y = 0; y < 2; y += 1) for (let x = 0; x < 8; x += 1) back.push((raw[y * 9 + 1 + x] + (y ? back[x] : 0)) & 255)
  assert.deepEqual(back, [...clear])
})

test('N-4: extensions that would go: a model that fits is left alone, one that doesn’t says so; normal maps are never JPEG', async () => {
  const jpegs = []
  const picture = async (b, t, o) => { if (o.jpeg) jpegs.push(b[25]); return o.jpeg ? { bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), mimeType: 'image/jpeg' } : { bytes: png(1024, 60000), mimeType: 'image/png' } }
  const g = gltfFiles(300, { side: 2048, pictureBytes: 90000 })
  g.json.extensionsUsed = ['VENDOR_thing']
  const z = file('a.zip', gltfZip(g))
  assert.match((await readModelFile(z, { picture })).note, /Left out: VENDOR_thing/)
  const big = JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['VENDOR_thing'], images: [{ uri: `data:image/png;base64,${png(2048).toString('base64')}` }] })
  const own = glb(JSON.parse(big)), kept = await readModelFile(file('a.glb', own), { picture })
  assert.ok(Buffer.from(kept.bytes).equals(own))
  assert.match(kept.note, /textures stay as they are.*VENDOR_thing/)

  const n = gltfFiles(300, { side: 512, pictureBytes: 60000 })
  n.json.images.push({ uri: 'n.png' }); n.json.textures.push({ source: 1 }); n.json.materials[0].normalTexture = { index: 1 }
  const out = await readModelFile(file('a.zip', gltfZip(n, { 'dog/n.png': png(512, 100) })), { picture, limitBytes: 40000 })
  assert.equal(out.ok, true, out.message)
  assert.deepEqual((await open(out.bytes)).getRoot().listTextures().map((t) => t.getMimeType()), ['image/jpeg', 'image/png'])
})

test('N-8: reading stops when the card has moved on', async () => {
  const stop = new AbortController(); let made = 0
  const picture = async () => { made += 1; stop.abort(); return { bytes: png(1024), mimeType: 'image/png' } }
  const g = gltfFiles(300, { side: 2048 }); g.json.images.push({ uri: 'n.png' }); g.json.textures.push({ source: 1 }); g.json.materials[0].normalTexture = { index: 1 }
  const got = await readModelFile(file('a.zip', gltfZip(g, { 'dog/n.png': png(2048) })), { picture, signal: stop.signal })
  assert.equal(got.aborted, true)
  assert.equal(made, 1)
})

test('findBeside: relative to the .gltf, any case; else the only file of that name', () => {
  const list = ['a/s.gltf', 'a/Tex/Wood.png', 'b/bark.png', 'c/x.png', 'd/x.png'].map((path) => ({ path }))
  const at = (uri) => findBeside(list, 'a/s.gltf', uri)?.path ?? null
  assert.equal(at('tex/wood.png'), 'a/Tex/Wood.png')
  assert.equal(at('./Tex\\Wood.png'), 'a/Tex/Wood.png')
  assert.equal(at('../b/bark.png'), 'b/bark.png')
  assert.equal(at('textures/bark.png'), 'b/bark.png')
  assert.equal(at('x.png'), null, 'two of them')
})

test('shrink: only textures over 1024, only with the box on, and it is said', async () => {
  const asked = []
  const picture = async (bytes, type, o) => { asked.push(o); return { bytes: png(1024), mimeType: 'image/png' } }
  const big = gltfZip(gltfFiles(300, { side: 2048, pictureBytes: 200000 }))
  const on = await readModelFile(file('a.zip', big), { picture })
  assert.deepEqual(asked, [{ side: 1024 }])
  assert.equal(on.canShrink, true)
  assert.ok(on.was > on.bytes.byteLength)
  const off = await readModelFile(file('a.zip', big), { picture, shrink: false })
  assert.equal(asked.length, 1)
  assert.equal(off.canShrink, true)
  assert.equal(off.was, null)
  assert.equal((await readModelFile(file('a.zip', gltfZip(gltfFiles())), { picture })).canShrink, false)
})

test('shrink: over the limit, shapes are packed: points exact, directions close, repeats left alone', async () => {
  const n = 5000, g = gltfFiles(n)
  const got = await readModelFile(file('a.zip', gltfZip(g)), { limitBytes: 130000 })   // 160 kB as it is
  assert.equal(got.ok, true, got.message)
  const p = (await open(got.bytes)).getRoot().listMeshes()[0].listPrimitives()[0]
  const was = new Float32Array(g.bin.buffer, g.bin.byteOffset, n * 8)
  assert.deepEqual(p.getAttribute('POSITION').getArray(), was.slice(0, n * 3))
  const normal = p.getAttribute('NORMAL').getElement(7, []), uv = p.getAttribute('TEXCOORD_0').getElement(4000, [])
  assert.ok(Math.abs(normal[0] - 0.6) < 0.005 && Math.abs(normal[1] + 0.8) < 0.005, String(normal))
  assert.ok(Math.abs(uv[0] - 0.8) < 1e-4, String(uv))
  const json = JSON.parse(Buffer.from(got.bytes).subarray(20, 20 + Buffer.from(got.bytes).readUInt32LE(12)).toString())
  assert.deepEqual(json.extensionsRequired, ['KHR_mesh_quantization'])

  const tiled = await readModelFile(file('a.zip', gltfZip(gltfFiles(n, { uvMax: 3 }))), { limitBytes: 145000 })
  assert.equal((await open(tiled.bytes)).getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('TEXCOORD_0').getComponentType(), 5126)
})

test('shrink: last, solid pictures become JPEG; and still too big is said with the box kept', async () => {
  const picture = async (b, t, o) => (o.jpeg ? { bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), mimeType: 'image/jpeg' } : { bytes: png(1024, 90000), mimeType: 'image/png' })
  const z = file('a.zip', gltfZip(gltfFiles(300, { side: 2048, pictureBytes: 200000 })))
  const got = await readModelFile(z, { picture, limitBytes: 50000 })
  assert.equal((await open(got.bytes)).getRoot().listTextures()[0].getMimeType(), 'image/jpeg')
  const no = await readModelFile(z, { picture, limitBytes: 1000 })
  assert.equal(no.ok, false)
  assert.match(no.message, /even made smaller/)
  assert.equal(no.canShrink, true)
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
  const gone = net({ list: { files: [{ sha256: f.sha256, there: false }], usedBytes: 10, limitBytes: 10 }, answer: { sha256: f.sha256 }, status: 200 })
  assert.equal((await uploadModelFile(f, gone)).ok, true)
  assert.equal(gone.sent.length, 1, 'S-4: listed but missing, so it is sent')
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
  const names = ['form', 'url', 'privacy', 'check', 'status', 'pinRow', 'pin', 'error', 'save', 'cancel', 'choose', 'fileInput', 'fileName', 'shrinkRow', 'shrink']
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

test('form: the box shows when it matters, reads the file again the other way, and stays after a refusal', async () => {
  const asked = []
  const h = formHarness({ read: async (f, { shrink }) => { asked.push(shrink)
    return shrink ? { ok: true, name: f.name, url: '/api/models/x.glb', sha256: 'x', bytes: new Uint8Array(1), was: 3 * 1024 * 1024, canShrink: true } : { ok: false, message: 'too big', canShrink: true } } })
  assert.equal(h.elements.shrinkRow.style.display, 'none')
  await h.form.chooseFile({ name: 'a.glb' })
  assert.equal(h.elements.shrinkRow.style.display, '')
  assert.equal(h.elements.shrink.checked, true)
  assert.match(h.elements.status.textContent, /made smaller from 3\.0 MB/)
  h.elements.shrink.checked = false; h.elements.shrink.fire('change'); await settle()
  assert.deepEqual(asked, [true, false])
  assert.equal(h.elements.error.textContent, 'too big')
  assert.equal(h.elements.shrinkRow.style.display, '')
  h.elements.shrink.checked = true; h.elements.shrink.fire('change'); await settle()
  assert.equal(h.form.canSave(), true)
  h.elements.url.fire('input')
  assert.equal(h.elements.shrinkRow.style.display, 'none')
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

test('shrink: nested, turned, mirrored and stretched parts stay exactly where they were', async () => {
  const { WebIO, Document } = gltf.core
  const io = new WebIO().registerExtensions(gltf.extensions.ALL_EXTENSIONS)
  const d = new Document(), b = d.createBuffer(); let seed = 7
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const mk = (a) => d.createAccessor().setType('VEC3').setArray(a).setBuffer(b)
  const mesh = d.createMesh().addPrimitive(d.createPrimitive()
    .setAttribute('POSITION', mk(Float32Array.from({ length: 900 }, () => r() * 3 - 1.5)))
    .setAttribute('NORMAL', mk(Float32Array.from({ length: 900 }, (_, i) => i % 3 === 1 ? 1 : 0))))
  const scene = d.createScene(); let parent = scene
  for (let i = 0; i < 40; i += 1) {
    const q = [r(), r(), r(), r()], l = Math.hypot(...q)
    const n = d.createNode(`n${i}`).setMesh(mesh).setTranslation([r() * 9, r(), r()]).setRotation(q.map((v) => v / l)).setScale([r() + 0.3, i % 3 ? r() + 0.3 : -1, 2 * r() + 0.2])
    parent.addChild(n); parent = i % 5 === 4 ? scene : n
  }
  const { json, resources } = await io.writeJSON(d)
  const placed = (doc) => doc.getRoot().listNodes().map((n) => [n.getName(), n.getWorldMatrix(), [...n.getMesh().listPrimitives()[0].getAttribute('POSITION').getArray()]])
  const before = placed(await io.readJSON({ json: structuredClone(json), resources }))
  const files = Object.fromEntries(Object.entries(resources).map(([k, v]) => [k, Buffer.from(v)]))
  const lamp = file('lamp.zip', zip({ 'scene.gltf': JSON.stringify(json), ...files }))
  const whole = await readModelFile(lamp)
  const got = await readModelFile(lamp, { limitBytes: whole.bytes.byteLength - 1000 })
  assert.equal(got.ok, true, got.message)
  const after = await open(got.bytes)
  assert.ok(after.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('NORMAL').getArray() instanceof Int8Array, 'it was packed')
  assert.deepEqual(placed(after), before)
})
