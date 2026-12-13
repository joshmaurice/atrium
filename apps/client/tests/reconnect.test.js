// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// reconnect.test.js — devtasks/PREBRIEF-reconnect.md RC1–RC6, with a fake
// clock, a fake page and a fake connect path.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createReconnector, classifyDrop, isRefusal, tabMemory,
  RECONNECT_WAITS_MS, RECONNECT_GIVE_UP_MS, PROBE_TIMEOUT_MS, WAKE_GAP_MS, RECONNECT_STORAGE_KEY,
} from '../src/reconnect.js'

const W = 'wss://atrium.example/worlds/ana/garden'
const flush = () => new Promise((r) => setImmediate(r))

function rig({ memory = null, visible = true, online = true, random = () => 1 } = {}) {
  let t = 0
  const timers = new Map()
  let nextId = 1
  const page = { visible, online, connected: false }
  const calls = { connect: [], probe: [], status: [] }
  let connectAnswer = () => Promise.reject(new Error('Connection failed'))
  let probeAnswer = () => Promise.resolve(true)
  const store = { v: memory }
  const r = createReconnector({
    now: () => t,
    random,
    setTimer: (fn, ms) => { const id = nextId++; timers.set(id, { at: t + ms, fn }); return id },
    clearTimer: (id) => timers.delete(id),
    isVisible: () => page.visible,
    isOnline: () => page.online,
    isConnected: () => page.connected,
    connect: (url, tryInfo) => { calls.connect.push({ url, at: t, tryInfo }); return connectAnswer(url, tryInfo) },
    probe: (ms) => { calls.probe.push(ms); return probeAnswer(ms) },
    memory: { get: () => store.v, set: (v) => { store.v = v }, clear: () => { store.v = null } },
    onStatus: (s, info) => calls.status.push([s, info]),
  })
  async function advance(ms) {
    const end = t + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      t = due[1].at
      timers.delete(due[0])
      due[1].fn()
      await flush()
    }
    t = end
    await flush()
  }
  return {
    r, page, calls, store, advance, timers,
    set now(v) { t = v }, get now() { return t },
    answerConnect: (fn) => { connectAnswer = fn },
    answerProbe: (fn) => { probeAnswer = fn },
  }
}

test('RC-L2: what a disconnected means', () => {
  assert.equal(classifyDrop({ reason: 'client' }), 'deliberate')
  assert.equal(classifyDrop({ reason: 'closed', code: 1008 }), 'refused')
  assert.equal(classifyDrop({ reason: 'closed', code: 1006 }), 'drop', 'the keepalive or the network')
  assert.equal(classifyDrop({ reason: 'closed', code: 1001 }), 'drop', 'a server going away (a deploy)')
  assert.equal(classifyDrop({ reason: 'timeout' }), 'drop')
  assert.equal(isRefusal(Object.assign(new Error('x'), { code: 'WORLD_FULL' })), true)
  assert.equal(isRefusal(Object.assign(new Error('x'), { code: 'PERMISSION_DENIED' })), true)
  assert.equal(isRefusal(new Error('Connection failed')), false)
  assert.equal(isRefusal(Object.assign(new Error('x'), { code: 'ECONNREFUSED' })), false, 'N-7: a socket error is the network, tried again')
})

test('RC1/RC2: a drop reconnects to the same world, waiting 1, 2, 4, 8, 15, 30 s', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed', code: 1006 })
  assert.equal(h.r.state, 'waiting')
  let expectAt = 0
  for (const wait of [...RECONNECT_WAITS_MS, 30000]) {
    expectAt += wait
    await h.advance(wait)
    assert.equal(h.calls.connect.at(-1).at, expectAt, `a try at ${expectAt} ms`)
    assert.equal(h.calls.connect.at(-1).url, W, 'the same world')
  }
  assert.equal(h.calls.connect.length, 7)
  assert.deepEqual(h.calls.status[0], ['reconnecting', { wait: 1000 }])
})

test('RC2: after 2 minutes of waiting in view it stops and offers the button; the button starts again', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed', code: 1006 })
  await h.advance(RECONNECT_GIVE_UP_MS + 60_000)
  assert.equal(h.r.state, 'gave-up')
  const tries = h.calls.connect.length
  assert.equal(tries, 8, '1+2+4+8+15+30+30+30 = 120 s of waiting')
  assert.deepEqual(h.calls.status.at(-1), ['gave-up', { why: 'tries' }])
  h.r.retryNow()
  await h.advance(0)
  assert.equal(h.calls.connect.length, tries + 1, 'Reconnect tries at once')
  assert.equal(h.r.state, 'waiting', 'and the waits start over')
})

test('RC2: a reconnect that works ends the tries; the page reports ready through connected()', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed' })
  h.answerConnect(() => { h.page.connected = true; h.r.connected(W); return Promise.resolve({ status: 'ready' }) })
  await h.advance(1000)
  assert.equal(h.r.state, 'idle')
  assert.equal(h.timers.size, 0)
  assert.deepEqual(h.calls.status.at(-1), ['idle', undefined])
})

test('RC-L2: Disconnect, going home or signing out (reason client) never reconnects, and forgets the world', async () => {
  const h = rig()
  h.r.connected(W)
  assert.equal(h.store.v.url, W)
  h.r.dropped({ reason: 'client' })
  await h.advance(300_000)
  assert.equal(h.calls.connect.length, 0)
  assert.equal(h.store.v, null, 'forgotten: a reload starts as today')
})

test('RC-L2, S-4 (fresh check): put out on purpose (1008) never reconnects, and forgets the world', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed', code: 1008 })
  await h.advance(300_000)
  assert.equal(h.calls.connect.length, 0)
  assert.equal(h.store.v, null, 'a reload as a guest starts as today, not in their world')
})

test('S-4 (fresh check): signing out here forgets the world, whichever answer comes first', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.forget()
  assert.equal(h.store.v, null)
  h.r.dropped({ reason: 'client' })
  await h.advance(60_000)
  assert.equal(h.calls.connect.length, 0)
})

test('RC-L2: a server refusal on a try stops the tries (gave-up, refused)', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed' })
  h.answerConnect(() => Promise.reject(Object.assign(new Error('full'), { code: 'WORLD_FULL' })))
  await h.advance(100_000)
  assert.equal(h.calls.connect.length, 1)
  assert.equal(h.r.state, 'gave-up')
  assert.deepEqual(h.calls.status.at(-1), ['gave-up', { why: 'refused', code: 'WORLD_FULL', message: 'full' }])
  // N-2 (fresh check): a refusal is not retried on every return; the button still can
  h.r.visibility(); h.r.online(); h.now = h.now + 60_000; h.r.tick()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 1, 'no try on a return after a refusal')
  h.r.retryNow()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 2, 'Reconnect tries')
})

test('RC2: hidden, no tries; back in view, a try at once; the network off and on likewise', async () => {
  const h = rig()
  h.r.connected(W)
  h.page.visible = false
  h.r.dropped({ reason: 'closed', code: 1006 })
  await h.advance(600_000)
  assert.equal(h.calls.connect.length, 0, 'nothing while hidden')
  assert.equal(h.r.state, 'paused')
  h.page.visible = true
  h.r.visibility()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 1, 'back in view: at once')
  h.page.online = false
  h.r.offline()
  await h.advance(60_000)
  assert.equal(h.calls.connect.length, 1, 'offline: waiting')
  h.page.online = true
  h.r.online()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 2, 'online: at once')
})

test('RC2: going hidden mid-wait pauses; the give-up counts only waiting in view', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed' })
  await h.advance(500)
  h.page.visible = false
  h.r.visibility()
  assert.equal(h.r.state, 'paused')
  await h.advance(10 * 60_000)
  assert.equal(h.calls.connect.length, 0)
})

test('RC3: back in view while it looks connected: a probe; no answer reconnects over the dead connection', async () => {
  const h = rig()
  h.r.connected(W)
  h.page.connected = true
  h.answerProbe(() => Promise.resolve(false))
  h.page.visible = false; h.r.visibility()
  h.page.visible = true; h.r.visibility()
  await h.advance(0)
  assert.deepEqual(h.calls.probe, [PROBE_TIMEOUT_MS])
  assert.equal(h.calls.connect.length, 1, 'a reconnect replaces it')
  assert.equal(h.calls.connect[0].url, W)
})

test('RC3: a live connection answers, and nothing happens', async () => {
  const h = rig()
  h.r.connected(W)
  h.page.connected = true
  h.r.visibility()
  h.r.online()
  await h.advance(0)
  assert.equal(h.calls.probe.length, 1, 'one probe at a time')
  assert.equal(h.calls.connect.length, 0)
})

test('a wake from sleep (a long gap between ticks) checks the connection, or tries at once', async () => {
  const h = rig()
  h.r.connected(W)
  h.page.connected = true
  h.r.tick()
  h.now = h.now + 2000; h.r.tick()
  await flush()
  assert.equal(h.calls.probe.length, 0, 'an ordinary tick does nothing')
  h.now = h.now + WAKE_GAP_MS + 1; h.r.tick()
  await flush()
  assert.equal(h.calls.probe.length, 1, 'a wake probes')
  // asleep through a drop: the next wake tries at once
  h.page.connected = false
  h.r.dropped({ reason: 'closed', code: 1006 })
  h.page.visible = false; h.r.visibility()
  h.page.visible = true
  h.now = h.now + 3_600_000; h.r.tick()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 1)
})

test('another connect (yours, a teleport) ends the tries; a teleport moves what is remembered', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed' })
  h.r.connecting('wss://atrium.example/worlds/ana/home')
  await h.advance(300_000)
  assert.equal(h.calls.connect.length, 0)
  assert.equal(h.r.state, 'idle')
  h.r.connected('wss://atrium.example/worlds/ana/home')
  assert.equal(h.store.v.url, 'wss://atrium.example/worlds/ana/home')
})

test('our own try is not taken for another connect', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed' })
  h.answerConnect((url) => { h.r.connecting(url); return new Promise(() => {}) })
  await h.advance(1000)
  assert.equal(h.r.state, 'trying')
})

test('a failed connect that never got ready is not a drop (its caller answers it)', async () => {
  const h = rig()
  h.r.dropped({ reason: 'closed', code: 1006 })
  await h.advance(60_000)
  assert.equal(h.calls.connect.length, 0)
})

test('RC5a: the tab remembers the world and where you stood; a new world forgets the old pose', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.savePose({ translation: [1, 0, 2], yaw: 0.5, pitch: 0 })
  assert.deepEqual(h.store.v, { url: W, pose: { translation: [1, 0, 2], yaw: 0.5, pitch: 0 } })
  h.r.savePose({ translation: [9, 9, 9], yaw: 0, pitch: 0 })
  assert.deepEqual(h.store.v.pose.translation, [1, 0, 2], 'written at most every second')
  h.r.savePose({ translation: [7, 0, 7], yaw: 0, pitch: 0 }, { now: true })
  assert.deepEqual(h.store.v.pose.translation, [7, 0, 7], 'or at once, when the page goes hidden')
  h.now = 2500
  h.r.savePose({ translation: [3, 0, 4], yaw: 1, pitch: 0 })
  assert.deepEqual(h.store.v.pose.translation, [3, 0, 4])
  assert.deepEqual(h.r.poseFor(W).translation, [3, 0, 4])
  assert.equal(h.r.poseFor('wss://elsewhere/'), null)
  h.r.connected('wss://elsewhere/')
  assert.equal(h.store.v.pose, undefined)
  // a page reloaded with a memory starts from it
  const h2 = rig({ memory: { url: W, pose: { translation: [5, 0, 5], yaw: 0, pitch: 0 } } })
  assert.equal(h2.r.remembered().url, W)
  assert.deepEqual(h2.r.poseFor(W).translation, [5, 0, 5])
})

test('RC5a: sessionStorage, and a page where it throws', () => {
  const backing = new Map()
  const ss = { getItem: (k) => backing.get(k) ?? null, setItem: (k, v) => backing.set(k, v), removeItem: (k) => backing.delete(k) }
  const m = tabMemory(ss)
  assert.equal(m.get(), null)
  m.set({ url: W })
  assert.ok(backing.has(RECONNECT_STORAGE_KEY))
  assert.deepEqual(m.get(), { url: W })
  m.clear()
  assert.equal(m.get(), null)
  backing.set(RECONNECT_STORAGE_KEY, '{broken')
  assert.equal(m.get(), null, 'a bad entry is no memory')
  const bad = tabMemory({ getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } })
  assert.equal(bad.get(), null); bad.set({ url: W }); bad.clear()
  assert.equal(tabMemory(null).get(), null)
})

test('RC-L4: one avatar colour for the tab', async () => {
  const { keepAvatarColour, AVATAR_COLOUR_KEY } = await import('../src/reconnect.js')
  const backing = new Map()
  const ss = { getItem: (k) => backing.get(k) ?? null, setItem: (k, v) => backing.set(k, v) }
  const desc = (c) => ({ mesh: { primitives: [{ material: { pbrMetallicRoughness: { baseColorFactor: c } } }] } })
  const first = keepAvatarColour(desc([0.6, 0.7, 0.8, 1]), ss)
  assert.deepEqual(first.mesh.primitives[0].material.pbrMetallicRoughness.baseColorFactor, [0.6, 0.7, 0.8, 1])
  assert.equal(backing.get(AVATAR_COLOUR_KEY), '[0.6,0.7,0.8,1]', 'the first colour is remembered')
  const second = keepAvatarColour(desc([0.9, 0.5, 0.5, 1]), ss)
  assert.deepEqual(second.mesh.primitives[0].material.pbrMetallicRoughness.baseColorFactor, [0.6, 0.7, 0.8, 1], 'later connects keep it')
  backing.set(AVATAR_COLOUR_KEY, '[2, "x"]')
  const third = keepAvatarColour(desc([0.5, 0.5, 0.9, 1]), ss)
  assert.deepEqual(third.mesh.primitives[0].material.pbrMetallicRoughness.baseColorFactor, [0.5, 0.5, 0.9, 1], 'a bad entry is replaced')
  assert.doesNotThrow(() => keepAvatarColour(desc([0.5, 0.5, 0.5, 1]), { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }))
})

test('M-1 (fresh check): a probe\'s late "no" after a reconnect, or a teleport, replaces nothing', async () => {
  const h = rig()
  h.r.connected(W)
  h.page.connected = true
  let late
  h.answerProbe(() => new Promise((r) => { late = r }))
  h.r.visibility()                                        // probe out at 0
  h.page.connected = false
  h.r.dropped({ reason: 'closed', code: 1006 })           // the close follows
  h.answerConnect(() => { h.page.connected = true; h.r.connected(W); return Promise.resolve({ status: 'ready' }) })
  await h.advance(1000)                                    // back in
  assert.equal(h.calls.connect.length, 1)
  late(false)                                              // the old probe's timeout
  await h.advance(10_000)
  assert.equal(h.calls.connect.length, 1, 'one connect: the fresh world stays')
  // a teleport within the probe's time
  let late2
  h.answerProbe(() => new Promise((r) => { late2 = r }))
  h.r.online()
  h.r.connecting('wss://atrium.example/worlds/ana/home')
  h.r.connected('wss://atrium.example/worlds/ana/home')
  late2(false)
  await h.advance(10_000)
  assert.equal(h.calls.connect.length, 1, 'the new world is not reconnected')
  // a probe answering null (replaced) does nothing either
  h.answerProbe(() => Promise.resolve(null))
  h.r.online()
  await h.advance(10_000)
  assert.equal(h.calls.connect.length, 1)
})

test('M-2 (fresh check): a failed teleport or Connect elsewhere is not a drop of the world you left', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.connecting('wss://atrium.example/worlds/bo/garden')    // a teleport to B
  h.r.dropped({ reason: 'closed', code: 1006 })              // B fails
  await h.advance(300_000)
  assert.equal(h.calls.connect.length, 0, 'no try at A')
  // the same address (the som:desync resync) failing still retries
  const h2 = rig()
  h2.r.connected(W)
  h2.r.connecting(W)
  h2.r.dropped({ reason: 'closed', code: 1006 })
  await h2.advance(1000)
  assert.equal(h2.calls.connect.length, 1)
})

test('S-1 (fresh check): a try asks, after the sign-in check, whether it is still wanted', async () => {
  const h = rig()
  h.r.connected(W)
  h.r.dropped({ reason: 'closed' })
  h.answerConnect((url, { isCurrent }) => new Promise(() => {}))
  await h.advance(1000)
  const { isCurrent } = h.calls.connect[0].tryInfo
  assert.equal(isCurrent(), true)
  h.r.stop()                                               // your own connect starts (the path's onStart)
  assert.equal(isCurrent(), false, 'the try then makes no connect')
  await h.advance(300_000)
  assert.equal(h.calls.connect.length, 1)
})

test('S-2 (fresh check): a tick gap while hidden or offline makes no try', async () => {
  const h = rig()
  h.r.connected(W)
  h.page.visible = false
  h.r.dropped({ reason: 'closed', code: 1006 })
  for (let i = 0; i < 10; i++) { h.now = h.now + 60_000; h.r.tick() }   // throttled timers: every tick looks like a wake
  await h.advance(0)
  assert.equal(h.calls.connect.length, 0, 'hidden: none')
  h.page.visible = true
  h.page.online = false
  h.now = h.now + 60_000; h.r.tick()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 0, 'offline: none')
  h.page.online = true
  h.r.online()
  await h.advance(0)
  assert.equal(h.calls.connect.length, 1, 'in view and online: at once')
})

test('N-1 (fresh check): the waits spread over half to all of each step', async () => {
  const seen = []
  for (const r of [0, 0.5, 1]) {
    const h = rig({ random: () => r })
    h.r.connected(W)
    h.r.dropped({ reason: 'closed' })
    seen.push(h.calls.status[0][1].wait)
  }
  assert.deepEqual(seen, [500, 750, 1000])
})

test('the wall clock set back: the pose is still saved', async () => {
  const h = rig()
  h.now = 100_000
  h.r.connected(W)
  h.r.savePose({ translation: [1, 0, 1], yaw: 0, pitch: 0 })
  h.now = 40_000                                          // the clock corrected backwards
  h.r.savePose({ translation: [2, 0, 2], yaw: 0, pitch: 0 })
  assert.deepEqual(h.store.v.pose.translation, [2, 0, 2])
  h.r.tick()                                              // a negative gap is no wake
  await flush()
  assert.equal(h.calls.probe.length, 0)
})
