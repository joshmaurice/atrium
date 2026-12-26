// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// model-files.test.js — uploaded models (devtasks/PREBRIEF-model-upload.md §7),
// over real HTTP, a real database and real files.

import { test, describe, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDb } from '../src/db.js'
import * as auth from '../src/auth.js'
import { createRequestHandler } from '../src/http-routes.js'
import { createModelFiles, modelFileHash, cleanFileName, glbHeaderOk } from '../src/model-files.js'

const KiB = 1024
const LIMITS = { fileBytes: 64 * KiB, userBytes: 100 * KiB, totalBytes: 150 * KiB, minFreeBytes: 0 }

/** A well-formed GLB of exactly `size` bytes; `seed` makes it different from others. */
function glb(size = 200, seed = 0) {
  const b = Buffer.alloc(size, 0x20)
  b.writeUInt32LE(0x46546c67, 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(size, 8)
  b.writeUInt32LE(size - 20, 12); b.writeUInt32LE(0x4e4f534a, 16)
  b.write(`{"asset":{"version":"2.0"},"extras":${seed}}`, 20)
  return b
}
const sha = (b) => createHash('sha256').update(b).digest('hex')

let root, dir, db, server, port, files, users

function start(limits = LIMITS) {
  files = createModelFiles({ db, dir, limits, log: () => {} })
  server = createServer(createRequestHandler({ db, auth, modelFiles: files }))
  return new Promise((r) => server.listen(0, () => { port = server.address().port; r() }))
}
const stop = () => new Promise((r) => { server.closeAllConnections(); server.close(r) })

function addUser(name) {
  const id = randomUUID(); const session = randomUUID(); const now = new Date()
  db.database.prepare('INSERT INTO users (id, username, display_name, created_at) VALUES (?, ?, ?, ?)').run(id, name, name, now.toISOString())
  db.database.prepare('INSERT INTO auth_sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(session, id, now.toISOString(), new Date(now.getTime() + 1e8).toISOString())
  return { id, session }
}

/** `send(req)` writes the body itself; else `body` is sent whole. */
function call(method, path, { body = null, user = null, headers = {}, send = null } = {}) {
  return new Promise((resolve, reject) => {
    const h = { ...headers }
    if (user) h.Cookie = `atrium_auth_session=${user.session}`
    if (body && !send) h['Content-Length'] ??= body.length
    const req = request({ hostname: 'localhost', port, path, method, headers: h }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('error', reject)
      res.on('end', () => {
        const raw = Buffer.concat(chunks)
        let json = null
        try { json = JSON.parse(raw.toString()) } catch { /* not JSON */ }
        resolve({ status: res.statusCode, headers: res.headers, raw, json })
      })
    })
    req.on('error', reject)
    if (send) send(req); else req.end(body ?? undefined)
  })
}
const upload = (user, body, opts = {}) => call('POST', `/api/models?name=${encodeURIComponent(opts.name ?? 'chair.glb')}`, { user, body, ...opts })
const stored = () => readdirSync(dir).sort()
const rows = () => db.database.prepare('SELECT COUNT(*) AS n FROM model_files').get().n

describe('uploaded models', () => {
  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'atrium-models-'))
    dir = join(root, 'models')
    db = createDb(join(root, 'test.db'))
    users = { ann: addUser('ann'), bob: addUser('bob') }
    await start()
  })
  const cleanup = async () => { await stop(); db.close(); rmSync(root, { recursive: true, force: true }) }

  const check = (name, fn) => test(name, async () => { try { await fn() } finally { await cleanup() } })

  check('a file goes up, is listed, and comes back byte for byte without a sign-in', async () => {
    const body = glb(5000)
    const up = await upload(users.ann, body, { name: 'My chair.glb' })
    assert.equal(up.status, 201)
    assert.deepEqual(up.json, { sha256: sha(body), name: 'My chair.glb', bytes: 5000, url: `/api/models/${sha(body)}.glb` })

    const got = await call('GET', up.json.url)
    assert.equal(got.status, 200)
    assert.ok(got.raw.equals(body))
    assert.equal(got.headers['content-type'], 'model/gltf-binary')
    assert.equal(got.headers['access-control-allow-origin'], '*')
    assert.equal(got.headers['x-content-type-options'], 'nosniff')
    assert.match(got.headers['content-security-policy'], /sandbox/)
    assert.match(got.headers['cache-control'], /immutable/)

    const list = await call('GET', '/api/models', { user: users.ann })
    assert.equal(list.json.files.length, 1)
    assert.equal(list.json.usedBytes, 5000)
    assert.equal((await call('GET', '/api/models', { user: users.bob })).json.files.length, 0, 'a list is its owner’s')
  })

  check('signed out, and from another origin: refused, nothing kept', async () => {
    assert.equal((await upload(null, glb())).status, 401)
    assert.equal((await call('GET', '/api/models')).status, 401)
    assert.equal((await upload(users.ann, glb(), { headers: { Origin: 'https://evil.example' } })).status, 403)
    assert.deepEqual(stored(), [])
  })

  check('too large: by its stated size, and by what arrives when no size is stated', async () => {
    assert.equal((await upload(users.ann, glb(64 * KiB + 1))).status, 413)
    const r = await upload(users.ann, null, {
      headers: { 'Transfer-Encoding': 'chunked' },
      send: (req) => { req.on('error', () => {}); req.write(glb(60 * KiB)); req.write(Buffer.alloc(8 * KiB)); req.end() },
    })
    assert.equal(r.status, 413)
    assert.deepEqual(stored(), [])
    assert.equal(rows(), 0)
  })

  check('cut off midway: no file, no row, and the space is given back', async () => {
    await new Promise((resolve) => {
      const req = request({ hostname: 'localhost', port, path: '/api/models', method: 'POST',
        headers: { Cookie: `atrium_auth_session=${users.ann.session}`, 'Content-Length': 60 * KiB } })
      req.on('error', () => {}); req.on('close', resolve)
      req.write(glb(60 * KiB).subarray(0, 1000), () => setTimeout(() => req.destroy(), 50))
    })
    await new Promise((r) => setTimeout(r, 100))
    assert.deepEqual(stored(), [])
    assert.equal((await upload(users.ann, glb(60 * KiB))).status, 201, 'the reservation is gone')
  })

  check('not a GLB, or one whose stated length is wrong', async () => {
    const wrong = glb(300); wrong.writeUInt32LE(299, 8)
    const old = glb(300); old.writeUInt32LE(1, 4)
    for (const body of [Buffer.from('<html>hello, this is not a model</html>'), wrong, old, glb(300).subarray(0, 15)]) {
      const r = await upload(users.ann, body)
      assert.equal(r.status, 400)
      assert.match(r.json.error, /not a \.glb/)
    }
    assert.deepEqual(stored(), [])
  })

  check('the same file again costs nothing; from two accounts it is one copy, counted for each', async () => {
    const body = glb(60 * KiB)
    assert.equal((await upload(users.ann, body)).status, 201)
    assert.equal((await upload(users.bob, body)).status, 201)
    assert.equal(stored().length, 1)
    assert.equal(files.list(users.ann.id).usedBytes, 60 * KiB)
    assert.equal(files.list(users.bob.id).usedBytes, 60 * KiB)
    const other = glb(15 * KiB, 1)
    assert.equal((await upload(users.ann, other)).status, 201)
    assert.equal((await upload(users.ann, other)).status, 200, 'already there')
    assert.equal(rows(), 3)
  })

  check('each limit: the account’s, then the server’s', async () => {
    assert.equal((await upload(users.ann, glb(60 * KiB, 1))).status, 201)
    const full = await upload(users.ann, glb(50 * KiB, 2))
    assert.equal(full.status, 409)
    assert.match(full.json.error, /full/)
    assert.equal((await upload(users.bob, glb(60 * KiB, 3))).status, 201)
    assert.equal((await upload(users.bob, glb(35 * KiB, 4))).status, 507, '155 of 150 KiB')
    assert.equal(stored().length, 2)
  })

  check('a full disk is refused before anything is written', async () => {
    await stop(); await start({ ...LIMITS, minFreeBytes: Number.MAX_SAFE_INTEGER })
    assert.equal((await upload(users.ann, glb())).status, 507)
    assert.deepEqual(stored(), [])
  })

  check('two at once cannot both pass the limit, with or without a stated size; a third waits', async () => {
    const both = await Promise.all([upload(users.ann, glb(60 * KiB, 1)), upload(users.ann, glb(60 * KiB, 2))])
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 409])
    const chunked = (seed) => upload(users.bob, null, { headers: { 'Transfer-Encoding': 'chunked' }, send: (req) => { req.on('error', () => {}); req.end(glb(60 * KiB, seed)) } })
    const more = await Promise.all([chunked(3), chunked(4)])
    assert.deepEqual(more.map((r) => r.status).sort(), [201, 409])

    const slow = async function * () { await new Promise((r) => setTimeout(r, 50)); yield glb(100, 9) }
    const three = await Promise.all([5, 6, 7].map(() => files.receive(users.ann.id, { body: slow(), name: 'x.glb' })))
    assert.equal(three.filter((r) => r.reason === 'busy').length, 1)
  })

  check('only an exact address reads a file', async () => {
    const { json } = await upload(users.ann, glb())
    for (const path of ['/api/models/../test.db', '/api/models/%2e%2e/test.db', `/api/models/${json.sha256}`, `/api/models/${json.sha256.toUpperCase()}.glb`,
      `/api/models/${json.sha256}.glb/x`, `/api/models/${'0'.repeat(64)}.glb`]) {
      assert.equal((await call('GET', path)).status, 404, path)
    }
    assert.equal((await call('POST', json.url, { user: users.ann, body: glb() })).status, 404)
    const head = await call('HEAD', json.url)
    assert.equal(head.status, 200)
    assert.equal(head.raw.length, 0)
  })

  check('delete: only one’s own, from this origin; the file goes with its last owner, and the space comes back', async () => {
    const body = glb(60 * KiB), path = `/api/models/${sha(body)}`
    await upload(users.ann, body); await upload(users.bob, body)
    assert.equal((await call('DELETE', path)).status, 401)
    assert.equal((await call('DELETE', path, { user: users.ann, headers: { Origin: 'https://evil.example' } })).status, 403)
    assert.equal((await call('DELETE', path, { user: users.ann })).status, 200)
    assert.equal((await call('DELETE', path, { user: users.ann })).status, 404)
    assert.equal((await call('GET', `${path}.glb`)).status, 200, 'bob still has it')
    assert.equal((await upload(users.ann, glb(60 * KiB, 1))).status, 201, 'ann has room again')
    assert.equal((await call('DELETE', path, { user: users.bob })).status, 200)
    assert.equal((await call('GET', `${path}.glb`)).status, 404)
    assert.equal(stored().length, 1)
  })

  check('uses: one’s own worlds by name, others’ only counted, and only for one’s own file', async () => {
    const { json } = await upload(users.ann, glb())
    const world = (owner, slug, name, doc) => db.database.prepare('INSERT INTO worlds (id, owner_user_id, slug, name, document, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), owner.id, slug, name, doc, 'x', 'x')
    const doc = JSON.stringify({ nodes: [{ extras: { atrium: { model: { url: json.url } } } }] })
    world(users.ann, 'home', 'Home', doc); world(users.ann, 'bare', 'Bare', '{}'); world(users.bob, 'secret', 'Bob’s secret', doc)
    const got = await call('GET', `/api/models/${json.sha256}/uses`, { user: users.ann })
    assert.deepEqual(got.json, { worlds: ['Home'], others: 1 })
    assert.equal((await call('GET', `/api/models/${json.sha256}/uses`, { user: users.bob })).status, 404)
    assert.equal((await call('GET', `/api/models/${json.sha256}/uses`)).status, 401)
  })

  check('a restart clears unfinished files and keeps the rest; a missing file is put back by uploading it again', async () => {
    const body = glb(900)
    const { json } = await upload(users.ann, body)
    writeFileSync(join(dir, 'left.part'), 'x')
    await stop(); await start()
    assert.deepEqual(stored(), [`${json.sha256}.glb`])
    rmSync(join(dir, `${json.sha256}.glb`))
    assert.equal((await call('GET', json.url)).status, 404)
    assert.equal((await upload(users.ann, body)).status, 200)
    assert.equal((await call('GET', json.url)).status, 200)
  })

  check('a folder that cannot be made turns uploads off, not the server', async () => {
    await stop()
    rmSync(dir, { recursive: true }); writeFileSync(dir, 'a file in its place')
    await start()
    assert.equal((await upload(users.ann, glb())).status, 503)
    assert.equal((await call('GET', '/api/health')).status, 200)
  })
})

test('the helpers', () => {
  assert.equal(modelFileHash(`/api/models/${'a'.repeat(64)}.glb`), 'a'.repeat(64))
  assert.equal(modelFileHash(`/api/models/${'a'.repeat(63)}.glb`), null)
  assert.equal(cleanFileName('a\n\u202eb.glb'), 'ab.glb')
  assert.equal(cleanFileName(null), 'model.glb')
  assert.equal([...cleanFileName('x'.repeat(500))].length, 200)
  assert.equal(glbHeaderOk(glb(100), 100), true)
  assert.equal(glbHeaderOk(glb(100), 101), false)
})
