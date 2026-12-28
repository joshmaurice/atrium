// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// note-extras.test.js — pictures-notes part 2: the server's rule for `extras.atrium.note`, on
// `add` and on `send`, the world's total over a real session, and that it is kept. The shared
// cases are also read by apps/client/tests/note.test.js.

import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import WebSocket, { WebSocketServer } from 'ws'
import { createWorld } from '../src/world.js'
import { attachSessionHandlers } from '../src/session.js'
import {
  checkAtriumExtras, authorizeSend, noteProblem, noteBytes, noteBytesIn, NOTE_LEAF, NOTE_OPENS_LEAF, NOTE_TEXT_MAX, NOTE_WORLD_BYTES_MAX, NOTE_WORLD_FULL,
} from '../src/send-policy.js'

const at = (path) => fileURLToPath(new URL(`../../../tests/fixtures/${path}`, import.meta.url))
const { vectors } = JSON.parse(readFileSync(at('note-vectors.json'), 'utf8'))
const model = { url: `/api/models/${'a'.repeat(64)}.glb`, sha256: 'a'.repeat(64), bounds: [1, 1, 1] }
const note = (text = 'Milk', more = {}) => ({ text, letters: 'normal', opens: true, ...more })
const valueOf = (v) => (v.repeat ? { ...v.value, text: v.value.text.repeat(v.repeat) } : v.value)

for (const v of vectors) {
  test(`add: ${v.name}`, () => {
    const value = valueOf(v)
    assert.equal(noteProblem(value, v.onModel === true), v.problem)
    const got = checkAtriumExtras({ atrium: { ...(v.onModel ? { model } : {}), note: value } })
    assert.equal(got.ok, v.problem === null)
    if (v.problem) assert.equal(got.code, 'INVALID_VALUE')
  })
}

test('send: the words and the switch, on a note only; saved with the world', async () => {
  const world = await createWorld(at('space.gltf'))
  const add = (name, extras) => assert.equal(world.addNode({ name, translation: [0, 1, 0], ...(extras ? { extras } : {}) }).ok, true)
  add('List', { atrium: { note: note() } }); add('Rock')
  const node = (name) => world.som.getNodeByName(name)
  const send = (name, field, value) => authorizeSend({ target: node(name), nodeName: name, field, value })
  assert.equal(send('List', NOTE_LEAF, note('Eggs', { letters: 'large' })).ok, true)
  assert.equal(send('List', NOTE_LEAF, note('x'.repeat(NOTE_TEXT_MAX + 1))).code, 'INVALID_VALUE')
  assert.equal(send('List', NOTE_LEAF, null).ok, false, 'a note can’t be turned into a bare card')
  assert.equal(send('List', NOTE_OPENS_LEAF, false).ok, true)
  assert.equal(send('List', NOTE_OPENS_LEAF, 'no').ok, false)
  assert.equal(send('List', 'extras.atrium.note.text', 'Eggs').code, 'PERMISSION_DENIED', 'the words go with the rest, so that they are checked together')
  assert.equal(send('Rock', NOTE_LEAF, note()).ok, false, 'another object can’t be made a note')
  assert.equal(send('Rock', NOTE_OPENS_LEAF, true).ok, false)
  assert.equal(world.setField('List', NOTE_LEAF, note('Eggs שלום')).ok, true)
  assert.equal(world.setField('List', NOTE_OPENS_LEAF, false).ok, true)
  assert.deepEqual(node('List').extras.atrium.note, note('Eggs שלום', { opens: false }))
  assert.ok(JSON.stringify(await world.serialize()).includes('Eggs שלום'))
})

const closers = []
after(async () => { for (const close of closers.reverse()) await close() })

async function ownersWorld() {
  const world = await createWorld(at('space.gltf'))
  const http = createServer(), wss = new WebSocketServer({ noServer: true })
  const { closeKeepalive } = attachSessionHandlers({
    wss, world, sessions: new Map(), worldOwnerUserId: 'user-a', onSaveableMutation() {},
    presence: { add() {}, remove() { return null }, list() { return [] }, setPosition() {} },
  })
  http.on('upgrade', (req, socket, head) => wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req, req.url === '/guest' ? null : 'user-a')))
  await new Promise((r) => http.listen(0, '127.0.0.1', r))
  closers.push(() => { closeKeepalive(); wss.close(); http.close() })
  const enter = async (path, id) => {
    const ws = new WebSocket(`ws://127.0.0.1:${http.address().port}${path}`)
    const seen = []
    ws.on('message', (raw) => seen.push(JSON.parse(raw)))
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
    closers.push(() => new Promise((r) => { ws.once('close', r); ws.close() }))
    let seq = 100
    /** Sends it; the server's refusal, or null once it has gone round. */
    const ask = async (msg) => {
      const mine = ++seq
      ws.send(JSON.stringify({ ...msg, seq: mine }))
      const until = Date.now() + 3000
      while (Date.now() < until) {
        const no = seen.find((m) => m.type === 'error' && m.seq === mine)
        if (no) return no
        if (seen.some((m) => m.requestSeq === mine)) return null
        await new Promise((r) => setTimeout(r, 5))
      }
      throw new Error('no answer')
    }
    ws.send(JSON.stringify({ type: 'hello', id, capabilities: { tick: { interval: 5000 } } }))
    while (!seen.some((m) => m.type === 'som-dump')) await new Promise((r) => setTimeout(r, 5))
    return ask
  }
  return { world, enter }
}

test('a world’s notes together: past 1 MB one more is refused, by add, in a group, and by a longer text', async () => {
  const { world, enter } = await ownersWorld()
  const ask = await enter('/', 'note-owner')
  const long = '語'.repeat(NOTE_TEXT_MAX)   // three bytes each
  const each = noteBytes(note(long))
  const fit = Math.floor(NOTE_WORLD_BYTES_MAX / each)
  for (let i = 0; i < fit; i++) assert.equal(world.addNode({ name: `N${i}`, extras: { atrium: { note: note(long) } } }).ok, true)
  assert.equal(noteBytesIn(world.som), fit * each)
  const adding = (name, n, more = {}) => ask({ type: 'add', node: { name, extras: { atrium: { note: n } }, ...more } })
  const no = await adding('Over', note(long))
  assert.deepEqual([no?.code, no?.message, world.som.getNodeByName('Over') ?? null], ['INVALID_VALUE', NOTE_WORLD_FULL, null])
  const inGroup = await ask({ type: 'add', node: { name: 'G', children: [{ name: 'G1', extras: { atrium: { note: note(long) } } }] } })
  assert.equal(inGroup?.message, NOTE_WORLD_FULL)
  assert.equal(await adding('Short', note('hi')), null, 'a short one still fits')
  const send = (name, value, field = NOTE_LEAF) => ask({ type: 'send', node: name, field, value })
  assert.equal((await send('Short', note(long)))?.message, NOTE_WORLD_FULL)
  assert.equal(await send('N0', note(long.slice(1))), null, 'its own words don’t count against it')
  assert.equal(world.som.getNodeByName('N0').extras.atrium.note.text.length, NOTE_TEXT_MAX - 1)
  assert.equal(await send('N0', false, NOTE_OPENS_LEAF), null)
})

test('someone who isn’t the owner can’t add a note or change one', async () => {
  const { world, enter } = await ownersWorld()
  world.addNode({ name: 'List', extras: { atrium: { note: note() } } })
  const ask = await enter('/guest', 'note-guest')
  assert.equal((await ask({ type: 'add', node: { name: 'Mine', extras: { atrium: { note: note() } } } }))?.code, 'PERMISSION_DENIED')
  assert.equal((await ask({ type: 'send', node: 'List', field: NOTE_LEAF, value: note('Hacked') }))?.code, 'PERMISSION_DENIED')
  assert.equal((await ask({ type: 'send', node: 'List', field: NOTE_OPENS_LEAF, value: false }))?.code, 'PERMISSION_DENIED')
  assert.deepEqual(world.som.getNodeByName('List').extras.atrium.note, note())
})
