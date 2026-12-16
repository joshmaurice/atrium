// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// destination-wiring.test.js — object-sections OS-L5: app.js's own side of the
// destination card (Duet's N-9): its functions, taken from the file and run with
// stand-ins for the page.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isTeleporter, teleporterDestination, DESTINATION_FIELD } from '../src/teleporter-marker.js'
import { teleporterLabel, truncateMiddle } from '../src/teleporter-label.js'
import { structuralBlockReason } from '../src/edit-structure.js'

const code = readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf-8')
function functionText(name) {
  const at = code.search(new RegExp(`function ${name}\\s*\\(`))
  assert.ok(at >= 0, `app.js has a function ${name}()`)
  // past the parameters, whose defaults may hold braces
  let depth = 0, i = code.indexOf('(', at)
  do { if (code[i] === '(') depth++; else if (code[i] === ')') depth--; i++ } while (depth)
  i = code.indexOf('{', i)
  for (; i < code.length; i++) {
    if (code[i] === '{') depth++
    else if (code[i] === '}' && --depth === 0) return code.slice(at, i + 1)
  }
  throw new Error(`unbalanced ${name}`)
}

const pad = (name, destination = '/') => ({ name, extras: { atrium: { teleporter: { destination } } } })
const NAMES = ['destinationHeld', 'destinationOut', 'haloDestination', 'openDestinationCard', 'tickDestinationCard', 'placeDestinationCard', 'structuralBlock']

function app() {
  const p = pad('Pad')
  const s = { blocked: false, out: false, byName: new Map([['Pad', p]]) }
  const log = { sent: [], registered: [], errors: [], opened: [], updated: [], placed: 0, closed: 0 }
  const card = {
    node: null, typing: false, busyNode: null,
    open(o) { log.opened.push(o); this.node = o.node }, isOpen() { return !!this.node }, close() { log.closed++; this.node = null },
    update(o) { log.updated.push(o) }, busy(n) { return n === this.busyNode }, place() { log.placed++ },
  }
  const env = {
    destinationCard: card, selected: p, modes: { edit: true }, pendingRename: null, currentWorldUrl: 'wss://h.example/',
    isTeleporter, teleporterDestination, DESTINATION_FIELD, teleporterLabel, truncateMiddle, structuralBlockReason,
    DUPLICATE_NAME_MESSAGE: 'shared name',
    client: { som: { getObjectByName: (n) => s.byName.get(n) ?? null }, sendField: (...a) => { log.sent.push(a); return 7 } },
    undo: { registerDestination: (...a) => log.registered.push(a), destinationPending: () => s.out, doing: () => false, inFlight: () => false },
    editDispatchBlocked: () => s.blocked,
    showEditError: (t) => log.errors.push(t), clearEditError() {}, syncNumberBox() {}, refreshEditActions() {},
    boxSurroundings: () => ({}), numberBoxWanted: true,
    structure: { pending: null }, activeGesture: null, gizmo: null, editTracker: { pendingCount: 0 },
  }
  const api = new Function('env', `with (env) { ${NAMES.map(functionText).join('\n')}\n return { ${NAMES.join(', ')} } }`)(env)
  return { p, s, log, card, env, api }
}

describe('what the ring offers', () => {
  test('on the selected teleporter only', () => {
    const { p, env, api } = app()
    assert.deepEqual(api.haloDestination(p), { problem: null, label: 'Commons', waiting: false })
    assert.equal(api.haloDestination(pad('Other')), null)
    const box = { name: 'Box', extras: {} }
    env.selected = box
    assert.equal(api.haloDestination(box), null)
  })
  test('it waits while anything that would stop the send is out', () => {
    const { p, s, card, env, api } = app()
    s.blocked = true; assert.equal(api.haloDestination(p).waiting, true); s.blocked = false
    env.pendingRename = { node: p }; assert.equal(api.haloDestination(p).waiting, true)
    env.pendingRename = { node: {} }; assert.equal(api.haloDestination(p).waiting, false)
    card.busyNode = p; assert.equal(api.haloDestination(p).waiting, true)
  })
  test('N-7: a name another object has: a tap says so, and opens nothing', () => {
    const { p, s, log, api } = app()
    s.byName.set('Pad', pad('Pad'))
    assert.equal(api.haloDestination(p).problem, 'shared name')
    api.openDestinationCard(p)
    assert.deepEqual([log.errors, log.opened], [['shared name'], []])
  })
})

describe('the card\'s Save', () => {
  test('one write of the one field, and its Undo', () => {
    const { p, log, env, api } = app()
    api.openDestinationCard(p)
    assert.equal(env.numberBoxWanted, false, 'one box over the view at a time')
    assert.equal(log.opened[0].send('/worlds/me/a'), 7)
    assert.deepEqual(log.sent, [['Pad', DESTINATION_FIELD, '/worlds/me/a']])
    assert.deepEqual(log.registered, [[7, { node: p, to: '/worlds/me/a' }]])
  })
  test('everything is looked at again when it is pressed', () => {
    const cases = {
      'Edit off': (a) => { a.env.modes.edit = false },
      'another selected': (a) => { a.env.selected = pad('Other') },
      'no teleporter any more': (a) => { a.p.extras = {} },
      'its name shared now': (a) => { a.s.byName.set('Pad', pad('Pad')) },
      'an Undo out': (a) => { a.s.blocked = true },
      'its rename out': (a) => { a.env.pendingRename = { node: a.p } },
    }
    for (const [name, change] of Object.entries(cases)) {
      const a = app()
      a.api.openDestinationCard(a.p)
      change(a)
      assert.equal(a.log.opened[0].send('/worlds/me/a'), null, name)
      assert.deepEqual([a.log.sent, a.log.registered], [[], []], name)
    }
  })
})

describe('each frame', () => {
  test('it follows its teleporter', () => {
    const { p, s, log, api } = app()
    api.openDestinationCard(p)
    p.extras.atrium.teleporter.destination = '/worlds/you/x'; s.blocked = true
    api.tickDestinationCard()
    assert.deepEqual(log.updated, [{ value: '/worlds/you/x', blocked: true }])
    assert.equal(log.closed, 0)
  })
  test('and goes with Edit, the selection, or the destination', () => {
    for (const change of [(a) => { a.env.modes.edit = false }, (a) => { a.env.selected = null }, (a) => { a.p.extras.atrium.teleporter.destination = '' }]) {
      const a = app()
      a.api.openDestinationCard(a.p); change(a); a.api.tickDestinationCard()
      assert.equal(a.log.closed, 1, String(change))
    }
  })
  test('N-3: placed again, but not under someone\'s typing unless what can be seen has changed', () => {
    const { p, log, card, api } = app()
    api.placeDestinationCard(); assert.equal(log.placed, 0, 'not open')
    api.openDestinationCard(p); assert.equal(log.placed, 1)
    api.placeDestinationCard(); assert.equal(log.placed, 2)
    card.typing = true
    api.placeDestinationCard(); assert.equal(log.placed, 2)
    api.placeDestinationCard({ viewChanged: true }); assert.equal(log.placed, 3)
  })
})

describe('S-1: copies while a destination is out', () => {
  test('Duplicate and Delete wait, as for a move; Copy too', () => {
    const { s, api } = app()
    assert.deepEqual([api.structuralBlock(), api.destinationOut()], [null, null])
    s.out = true
    assert.equal(api.structuralBlock(), 'Waiting for the server…')
    assert.equal(api.destinationOut(), 'Waiting for the server…')
  })
  test('Copy asks, at the button and at the click', () => {
    assert.match(functionText('refreshEditActions'), /const copyReason = destinationOut\(\) \?\? copyHint\(selected\)/)
    assert.match(code, /const out = destinationOut\(\)\s+const result = out \? \{ ok: false, reason: out \} : copyNode\(selected\)/)
  })
})
