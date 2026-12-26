// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// model-files-worlds.test.js — deleting an uploaded model takes its objects out of the
// owner's worlds (devtasks/PREBRIEF-model-upload.md §10.1), with a real registry and sockets.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import { createDb } from '../src/db.js'
import * as auth from '../src/auth.js'
import { createRequestHandler } from '../src/http-routes.js'
import { createModelFiles } from '../src/model-files.js'
import { createWorldRegistry } from '../src/world-registry.js'

function glb() {
  const b = Buffer.alloc(100, 0x20)
  b.writeUInt32LE(0x46546c67, 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(100, 8); b.writeUInt32LE(80, 12); b.writeUInt32LE(0x4e4f534a, 16)
  b.write('{}', 20); return b
}
const SHA = createHash('sha256').update(glb()).digest('hex')
const URL_ = `/api/models/${SHA}.glb`
const model = (name, url = URL_) => ({ name, extras: { atrium: { model: { url } } } })
/** Two objects of the file (one in a group), and three things that must stay. */
const doc = () => JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0, 1, 3, 4] }],
  nodes: [model('fox'), { name: 'pack', children: [2] }, model('fox 2'), { name: 'rock' }, model('far fox', `https://other.example${URL_}`)] })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function setup(opts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'atrium-mfw-')), db = createDb(join(root, 't.db'))
  let registry
  const modelFiles = createModelFiles({ db, dir: join(root, 'models'), limits: { minFreeBytes: 0 }, getWorldHost: (id) => registry.getWorldHost(id) })
  const server = createServer(createRequestHandler({ db, auth, modelFiles, getWorldHost: (id) => registry.getWorldHost(id), removeModel: (id, url) => registry.removeModel(id, url) }))
  registry = createWorldRegistry({ httpServer: server, db, ...opts })
  await new Promise((r) => server.listen(0, r))
  const port = server.address().port, now = new Date().toISOString()
  const user = (name) => {
    const id = randomUUID(), s = randomUUID()
    db.database.prepare('INSERT INTO users (id, username, display_name, created_at) VALUES (?, ?, ?, ?)').run(id, name, name, now)
    db.database.prepare('INSERT INTO auth_sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(s, id, now, new Date(Date.now() + 1e8).toISOString())
    return { id, name, cookie: `atrium_auth_session=${s}` }
  }
  const world = (owner, slug) => {
    const id = randomUUID()
    db.database.prepare("INSERT INTO worlds (id, owner_user_id, slug, name, document, visibility, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'public', ?, ?)").run(id, owner.id, slug, slug, doc(), now, now)
    return id
  }
  const call = async (method, path, u, body) => {
    const r = await fetch(`http://localhost:${port}${path}`, { method, headers: { Cookie: u.cookie }, body })
    return { status: r.status, json: await r.json().catch(() => null) }
  }
  const names = (id) => JSON.parse(db.database.prepare('SELECT document FROM worlds WHERE id = ?').get(id).document).nodes.map((n) => n.name).sort()
  const join_ = async (owner, slug, u = owner) => {
    const ws = new WebSocket(`ws://localhost:${port}/worlds/${owner.name}/${slug}`, { headers: { Cookie: u.cookie, Origin: `http://localhost:${port}` } })
    ws.got = []
    ws.on('message', (m) => ws.got.push(JSON.parse(m)))
    await new Promise((r, x) => { ws.on('open', r); ws.on('error', x) })
    ws.send(JSON.stringify({ type: 'hello', id: randomUUID(), capabilities: { tick: { interval: 5000 } } }))
    for (let i = 0; i < 100 && !ws.got.some((m) => m.type === 'som-dump'); i += 1) await wait(10)
    assert.ok(ws.got.some((m) => m.type === 'som-dump'), 'joined')
    return ws
  }
  const end = async () => { registry.close(); server.closeAllConnections(); await new Promise((r) => server.close(r)); await wait(20); db.close(); rmSync(root, { recursive: true, force: true }) }
  const ann = user('ann'), bob = user('bob')
  assert.equal((await call('POST', '/api/models?name=fox.glb', ann, glb())).status, 201)
  return { db, registry, call, world, names, join: join_, end, ann, bob, port }
}
const KEPT = ['far fox', 'pack', 'rock']

test('closed worlds: its objects go from all the owner’s, nothing else does, and other people’s are untouched', async () => {
  const t = await setup()
  try {
    const a = t.world(t.ann, 'one'), b = t.world(t.ann, 'two'), c = t.world(t.bob, 'his')
    assert.deepEqual((await t.call('GET', `/api/models/${SHA}/uses`, t.ann)).json, { worlds: ['one', 'two'], others: 1 })
    assert.equal((await t.call('DELETE', `/api/models/${SHA}`, t.ann)).status, 200)
    assert.deepEqual(t.names(a), KEPT)
    assert.deepEqual(t.names(b), KEPT)
    assert.ok(t.names(c).includes('fox'))
    assert.equal((await t.call('GET', URL_, t.ann)).status, 404)
  } finally { await t.end() }
})

test('an open world: everyone in it is told, it is saved, and it stays open', async () => {
  const t = await setup()
  try {
    const a = t.world(t.ann, 'one')
    const owner = await t.join(t.ann, 'one'), guest = await t.join(t.ann, 'one', t.bob)
    assert.equal((await t.call('DELETE', `/api/models/${SHA}`, t.ann)).status, 200)
    await wait(30)
    for (const ws of [owner, guest]) assert.deepEqual(ws.got.filter((m) => m.type === 'remove').map((m) => m.node).sort(), ['fox', 'fox 2'])
    assert.deepEqual(t.names(a), KEPT)
    assert.equal(owner.readyState, WebSocket.OPEN)
    assert.deepEqual((await t.call('GET', '/api/models', t.ann)).json.files, [])
  } finally { await t.end() }
})

test('an open world answers for itself: what was removed but isn’t saved yet is not “used”', async () => {
  const t = await setup()
  try {
    const a = t.world(t.ann, 'one'); await t.join(t.ann, 'one')
    const { world } = t.registry.getWorldHost(a)
    world.removeNode('fox'); world.removeNode('fox 2')
    assert.deepEqual((await t.call('GET', `/api/models/${SHA}/uses`, t.ann)).json, { worlds: [], others: 0 })
  } finally { await t.end() }
})

test('a world being opened at that moment: one copy of it, and the joiner’s has no such object', async () => {
  const t = await setup()
  try {
    const a = t.world(t.ann, 'one')
    const [r, ws] = await Promise.all([t.call('DELETE', `/api/models/${SHA}`, t.ann), t.join(t.ann, 'one')])
    assert.equal(r.status, 200)
    await wait(30)
    assert.deepEqual(t.names(a), KEPT)
    const live = t.registry.getWorldHost(a).world.som.nodes.map((n) => n.name)
    assert.ok(!live.includes('fox') && live.includes('rock'))
    assert.equal(ws.readyState, WebSocket.OPEN)
  } finally { await t.end() }
})

test('a world that can’t be opened: said by name, and the file is kept', async () => {
  const t = await setup()
  try {
    const a = t.world(t.ann, 'broken')
    t.db.database.prepare('UPDATE worlds SET document = ? WHERE id = ?').run(`{ not json "${URL_}"`, a)
    const r = await t.call('DELETE', `/api/models/${SHA}`, t.ann)
    assert.equal(r.status, 500)
    assert.match(r.json.error, /broken.*still here/)
    assert.equal((await t.call('GET', '/api/models', t.ann)).json.files.length, 1)
  } finally { await t.end() }
})
