// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// destination-undo.test.js — object-sections OS-L5: Undo and Redo of a
// teleporter's destination. The world here is the server's order on one socket:
// nothing changes in this tab until its own answer comes.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createEditUndo, WAITING_MESSAGE } from '../src/edit-undo.js'

const pad = (name, destination) => ({
  name, translation: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1], children: [], parent: null,
  extras: { atrium: { teleporter: { destination } } },
})
const at = (node) => node.extras.atrium.teleporter.destination

function makeApp() {
  let seq = 0
  const nodes = new Map(), sent = new Map(), messages = [], selected = []
  const undo = createEditUndo({
    getNodeByName: (n) => nodes.get(n) ?? null,
    checkNewName: () => ({ ok: true }),
    prepareRestore: () => ({ ok: false, reason: 'not here' }),
    sendTransform: () => null, rename: () => null, structural: () => null,
    sendDestination: (node, value) => { sent.set(++seq, { node, value }); return seq },
    message: (t) => messages.push(t),
    select: (s) => selected.push(s),
  })
  return {
    undo, messages, selected, nodes, sent,
    put: (n) => { nodes.set(n.name, n); return n },
    /** The card's Save. */
    change(node, to) { sent.set(++seq, { node, value: to }); undo.registerDestination(seq, { node, to }); return seq },
    /** The server's answer: an accepted one is applied first, then told. */
    answer(s, status, text) {
      const { node, value } = sent.get(s)
      if (status === 'accepted') { node.extras.atrium.teleporter.destination = value; return undo.onAccepted(s) }
      return status === 'rejected' ? undo.onRejected(s, { message: text }) : undo.onUnknown(s)
    },
    /** Another owner's change arrives. */
    remote(node, value) { node.extras.atrium.teleporter.destination = value; undo.destinationSet(node, value) },
    get last() { return seq },
  }
}

describe('a teleporter\'s destination (OS-L5)', () => {
  test('recorded when accepted; Undo and Redo send it back and forth', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    const s = app.change(p, '/worlds/me/room')
    assert.equal(app.undo.undoCount, 0, 'not before the answer')
    assert.equal(app.answer(s, 'accepted'), true)
    assert.equal(app.undo.label('undo'), 'Undo Destination of “Pad”')

    assert.equal(app.undo.run('undo'), true)
    assert.ok(app.undo.inFlight())
    assert.equal(at(p), '/worlds/me/room', 'nothing changes till the server says so')
    app.answer(app.last, 'accepted')
    assert.equal(at(p), '/')
    assert.deepEqual([app.undo.undoCount, app.undo.redoCount, app.undo.inFlight()], [0, 1, false])
    assert.equal(app.selected.at(-1).node, p, 'what changed is selected')

    app.undo.run('redo')
    app.answer(app.last, 'accepted')
    assert.equal(at(p), '/worlds/me/room')
    assert.deepEqual([app.undo.undoCount, app.undo.redoCount], [1, 0])
    assert.deepEqual(app.messages, [])
  })

  test('refused: no step, and the steps that could be redone stay', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    app.answer(app.change(p, '/worlds/me/a'), 'accepted')
    app.undo.run('undo'); app.answer(app.last, 'accepted')
    app.answer(app.change(p, '/worlds/me/b'), 'rejected', 'no')
    assert.deepEqual([app.undo.undoCount, app.undo.redoCount], [0, 1])
    app.answer(app.change(p, '/worlds/me/b'), 'accepted')
    assert.deepEqual([app.undo.undoCount, app.undo.redoCount], [1, 0], 'a new step clears them')
  })

  test('while it is out, Undo waits: it would take back the step before', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    app.answer(app.change(p, '/worlds/me/a'), 'accepted')
    const s = app.change(p, '/worlds/me/b')
    assert.equal(app.undo.reason('undo'), WAITING_MESSAGE)
    assert.equal(app.undo.busyReason(), WAITING_MESSAGE)
    assert.equal(app.undo.run('undo'), false)
    app.answer(s, 'accepted')
    assert.equal(app.undo.reason('undo'), null)
  })

  test('another owner\'s change that the server took first is what Undo puts back', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    const s = app.change(p, '/worlds/me/a')
    app.remote(p, '/worlds/you/x')
    app.answer(s, 'accepted')
    app.undo.run('undo'); app.answer(app.last, 'accepted')
    assert.equal(at(p), '/worlds/you/x')
  })

  test('N-8: another owner made it nothing first: no step, so Undo never sends nothing', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    const s = app.change(p, '/worlds/me/a')
    p.extras.atrium.teleporter.destination = ''
    app.undo.destinationSet(p, null)      // as app.js reads it: "" is no destination
    app.answer(s, 'accepted')
    assert.equal(app.undo.undoCount, 0)
    assert.equal(app.undo.run('undo'), false)
    assert.equal(app.last, s, 'nothing was sent')
  })

  test('S-1: it says when one is out, an owner\'s or an Undo\'s, until the answer', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    for (const status of ['accepted', 'rejected', 'unknown']) {
      const s = app.change(p, `/worlds/me/${status}`)
      assert.equal(app.undo.destinationPending(), true)
      app.answer(s, status)
      assert.equal(app.undo.destinationPending(), false, status)
    }
    app.undo.run('undo')
    assert.equal(app.undo.destinationPending(), true)
    app.answer(app.last, 'accepted')
    assert.equal(app.undo.destinationPending(), false)
  })

  test('another owner\'s the same change first: there is nothing of ours to undo', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    const s = app.change(p, '/worlds/me/a')
    app.remote(p, '/worlds/me/a')
    app.answer(s, 'accepted')
    assert.equal(app.undo.undoCount, 0)
  })

  test('changed elsewhere since: not undone, and it says so', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    app.answer(app.change(p, '/worlds/me/a'), 'accepted')
    app.remote(p, '/worlds/you/x')
    assert.equal(app.undo.run('undo'), false)
    assert.match(app.messages.at(-1), /“Pad” was changed elsewhere/)
    assert.equal(at(p), '/worlds/you/x')
    assert.equal(app.undo.undoCount, 0)
  })

  test('the Undo itself refused: the step goes, the reason shows, and nothing hangs', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    app.answer(app.change(p, '/worlds/me/a'), 'accepted')
    app.undo.run('undo'); app.answer(app.last, 'rejected', 'not yours')
    assert.equal(at(p), '/worlds/me/a')
    assert.match(app.messages.at(-1), /Couldn’t undo: not yours/)
    assert.deepEqual([app.undo.undoCount, app.undo.redoCount, app.undo.inFlight()], [0, 0, false])
  })

  test('the teleporter went, or the connection did', () => {
    const app = makeApp(), p = app.put(pad('Pad', '/'))
    app.answer(app.change(p, '/worlds/me/a'), 'accepted')
    app.nodes.delete('Pad')
    assert.equal(app.undo.run('undo'), false)
    assert.match(app.messages.at(-1), /was removed/)
    const q = app.put(pad('Q', '/'))
    app.answer(app.change(q, '/worlds/me/a'), 'unknown')
    assert.equal(app.undo.reason('undo'), 'Nothing to undo')
  })
})
