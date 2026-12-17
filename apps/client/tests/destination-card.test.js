// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// destination-card.test.js — object-sections OS-L5: the card that says where a
// teleporter goes, with fake elements and the page's real address rules.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createDestinationCard, BAD_DESTINATION, NO_ANSWER } from '../src/destination-card.js'
import { isValidDestination, resolveWorldAddress, worldAddressKey } from '../src/wsUrl.js'
import { teleporterLabel } from '../src/teleporter-label.js'

const HERE = 'wss://host.example/worlds/me/here'
const ROOM = '/worlds/me/room'
const GARDEN = '/worlds/me/garden'
const WORLDS = [{ value: ROOM, label: 'Room' }, { value: GARDEN, label: 'Garden' }]
const tick = () => new Promise((r) => setTimeout(r, 0))

function fakeElement(document) {
  const listeners = new Map()
  return {
    value: '', textContent: '', disabled: false, readOnly: false, hidden: true, style: {}, options: [],
    offsetWidth: 280, offsetHeight: 220, ownerDocument: document,
    contains: (e) => !!e,
    focus() { document.activeElement = this },
    blur() { document.activeElement = null },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) ?? []), fn]) },
    fire(type, more = {}) {
      const e = { prevented: false, stopped: false, preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true }, ...more }
      for (const fn of listeners.get(type) ?? []) fn(e)
      return e
    },
  }
}

/** As a real select: a value that no option has reads back as ''. */
function fakeSelect(document) {
  const e = fakeElement(document)
  let value = ''
  Object.defineProperty(e, 'value', { get: () => value, set: (v) => { value = e.options.some((o) => o.value === v) ? v : '' } })
  return e
}

function harness({ listWorlds = () => Promise.resolve(WORLDS), send, resolve = (d) => resolveWorldAddress(d, HERE) } = {}) {
  const document = { activeElement: null }
  const els = Object.fromEntries(['card', 'title', 'close', 'now', 'address', 'note', 'error', 'save', 'cancel'].map((k) => [k, fakeElement(document)]))
  els.world = fakeSelect(document)
  const sent = [], said = []
  let changes = 0, resized = 0, back = 0
  const card = createDestinationCard({
    elements: els,
    deps: {
      listWorlds,
      fillWorlds: (select, options, how = {}) => {
        select.how = how
        select.options = [{ value: '' }, ...(how.manualOnly ? [] : [{ value: '/' }, ...options])]
        select.value = ''
      },
      isValidDestination,
      resolveDestination: resolve,
      worldKey: (d) => worldAddressKey(d, HERE),
      onResize: () => { resized += 1 },
      focusBack: () => { back += 1; document.activeElement = 'the view' },
      labelFor: (d) => teleporterLabel(d, HERE),
      showError: (text) => said.push(text),
      onChange: () => { changes += 1 },
    },
  })
  const node = { name: 'Pad' }
  const open = (value = '/', more = {}) => card.open({
    title: 'Destination', node, value, send: send ?? ((to) => { sent.push(to); return 40 + sent.length }), ...more,
  })
  const type = (text) => { els.address.value = text; els.address.fire('input') }
  const choose = (value) => { els.world.value = value; els.world.fire('change') }
  return { els, card, node, sent, said, open, type, choose, document, get changes() { return changes }, get resized() { return resized }, get back() { return back } }
}

describe('opening', () => {
  test('it shows where it goes now, in words, in the box and in the list; nothing to save yet', async () => {
    const h = harness()
    h.open(ROOM)
    assert.equal(h.els.card.hidden, false)
    assert.equal(h.els.now.textContent, 'Now: me / room')
    assert.equal(h.els.address.value, ROOM)
    assert.equal(h.els.world.how.loading, true)
    await tick()
    assert.equal(h.els.world.value, ROOM, 'the list shows it once it is there')
    assert.equal(h.els.save.disabled, true, 'nothing has changed')
    assert.equal(h.document.activeElement, h.els.world, 'the list has the focus: the box would raise a phone’s keyboard')
  })
  test('the same world, written another way, is found in the list', async () => {
    const h = harness()
    h.open('wss://host.example/worlds/me/garden')
    await tick()
    assert.equal(h.els.world.value, GARDEN)
    assert.equal(h.els.address.value, 'wss://host.example/worlds/me/garden', 'and what is saved is left as it is')
  })
  test('N-1: every way of writing one world finds it; another world is not found', async () => {
    const h = harness()
    h.open('/'); await tick()
    const same = { '/': ['wss://host.example', 'wss://host.example/', 'wss://HOST.example:443'], [ROOM]: ['/worlds/me/room/', 'worlds/me/room', 'wss://HOST.example/worlds/me/room', 'wss://host.example:443/worlds/me/room/'] }
    for (const [value, ways] of Object.entries(same)) {
      for (const way of ways) { h.type(way); assert.equal(h.els.world.value, value, way) }
    }
    for (const other of ['ws://host.example/worlds/me/room', 'wss://host.example:8443/worlds/me/room', 'wss://else.example/worlds/me/room', '/worlds/me/Room', '/worlds/me/rooms', '']) {
      h.type(other); assert.equal(h.els.world.value, '', other || 'blank')
    }
  })
  test('a world on another server: an address only', () => {
    const h = harness({ listWorlds: () => null })
    h.open(ROOM)
    assert.ok(h.els.world.how.manualOnly && h.els.world.disabled)
    h.type('wss://else.example/worlds/a/b')
    assert.equal(h.els.save.disabled, false)
  })
  test('a list that comes late belongs to its own opening, and keeps what was typed', async () => {
    const answers = []
    const h = harness({ listWorlds: () => new Promise((r) => answers.push(r)) })
    h.open(ROOM)
    h.card.close()
    h.open('/')
    h.type(GARDEN)
    answers[0]([{ value: '/worlds/me/old', label: 'Old' }]); await tick()
    assert.ok(!h.els.world.options.some((o) => o.value === '/worlds/me/old'))
    answers[1](WORLDS); await tick()
    assert.equal(h.els.address.value, GARDEN)
    assert.equal(h.els.world.value, GARDEN)
  })
  test('a list that fails leaves the commons and the box', async () => {
    const h = harness({ listWorlds: () => Promise.reject(new Error('offline')) })
    h.open(ROOM); await tick()
    assert.deepEqual(h.els.world.options.map((o) => o.value), ['', '/'])
    assert.equal(h.els.address.value, ROOM)
  })
})

describe('choosing', () => {
  test('one value: a world goes into the box, and typing after it wins', async () => {
    const h = harness()
    h.open('/'); await tick()
    h.choose(ROOM)
    assert.equal(h.els.address.value, ROOM)
    h.type('/worlds/you/elsewhere')
    assert.equal(h.els.world.value, '', 'not one of yours')
    h.card.save()
    assert.deepEqual(h.sent, ['/worlds/you/elsewhere'])
  })
  test('the list’s first line changes nothing', async () => {
    const h = harness()
    h.open(ROOM); await tick()
    h.choose('')
    assert.equal(h.els.address.value, ROOM)
    assert.equal(h.els.world.value, ROOM)
  })
  test('blank, or what it is already: no Save; back to it: none again', async () => {
    const h = harness()
    h.open(ROOM); await tick()
    h.type('   '); assert.equal(h.els.save.disabled, true)
    h.type(GARDEN); assert.equal(h.els.save.disabled, false)
    h.type(` ${ROOM} `); assert.equal(h.els.save.disabled, true)
    // a browser doesn't submit a form whose Save is dimmed: the box's Enter is the card's own (N-5)
    const enter = h.els.card.fire('keydown', { key: 'Enter', target: h.els.address })
    assert.ok(enter.prevented)
    assert.equal(h.card.isOpen(), false, 'Enter with nothing changed just closes it')
    assert.deepEqual(h.sent, [])
  })
  test('N-5: Enter in the box saves, once; on the list or a button, or while composing, it is the browser’s', () => {
    const h = harness()
    h.open('/'); h.type(ROOM)
    for (const e of [{ target: h.els.world }, { target: h.els.cancel }, { target: h.els.address, isComposing: true }]) {
      assert.equal(h.els.card.fire('keydown', { key: 'Enter', ...e }).prevented, false)
    }
    assert.deepEqual(h.sent, [])
    h.els.card.fire('keydown', { key: 'Enter', target: h.els.address })
    h.els.card.fire('keydown', { key: 'Enter', target: h.els.address })
    assert.deepEqual(h.sent, [ROOM])
  })
  test('what isn’t a world’s address is refused here, and the reason goes as you type', () => {
    const h = harness()
    h.open('/')
    for (const bad of ['https://host.example/worlds/me/room', 'room', '/worlds/me', 'wss://']) {
      h.type(bad)
      assert.equal(h.card.save(), null, bad)
      assert.equal(h.els.error.textContent, BAD_DESTINATION, bad)
    }
    h.type('/w')
    assert.equal(h.els.error.textContent, '')
    assert.deepEqual(h.sent, [])
  })
})

describe('saving', () => {
  test('one write; then it waits; accepted closes it', () => {
    const h = harness()
    h.open('/'); h.type(ROOM)
    const e = h.els.card.fire('submit')
    assert.ok(e.prevented, 'the page isn’t sent anywhere')
    assert.deepEqual(h.sent, [ROOM])
    assert.ok(h.card.waiting && h.card.busy(h.node))
    assert.ok(h.els.save.disabled && h.els.address.readOnly && h.els.world.disabled)
    assert.equal(h.els.save.textContent, 'Saving…')
    assert.equal(h.card.save(), null, 'not twice')
    h.els.card.fire('keydown', { key: 'Escape' })
    assert.ok(h.card.isOpen(), 'Escape waits for the answer')
    assert.equal(h.card.onAnswer(999, 'accepted'), false, 'somebody else’s')
    assert.equal(h.card.onAnswer(41, 'accepted'), true)
    assert.equal(h.card.isOpen(), false)
    assert.equal(h.card.busy(h.node), false)
  })
  test('a refusal says why, keeps what was typed, and can be tried again', () => {
    const h = harness()
    h.open('/'); h.type(ROOM); h.card.save()
    h.card.onAnswer(41, 'rejected', 'not yours')
    assert.match(h.els.error.textContent, /not yours/)
    assert.equal(h.els.address.value, ROOM)
    assert.equal(h.els.save.disabled, false)
    h.card.save()
    assert.equal(h.els.error.textContent, '', 'the old reason goes with the new try')
    h.card.onAnswer(42, 'unknown')
    assert.equal(h.els.error.textContent, NO_ANSWER)
    assert.deepEqual(h.said, [], 'the card said it')
  })
  test('closed meanwhile: the teleporter stays busy till the answer, and a refusal is said over the view', () => {
    const h = harness()
    h.open('/'); h.type(ROOM); h.card.save()
    h.card.close()
    assert.ok(h.card.busy(h.node))
    const other = { name: 'Other' }
    h.open('/', { node: other })
    assert.equal(h.card.busy(other), false)
    h.card.onAnswer(41, 'rejected', 'not yours')
    assert.deepEqual(h.said, ['Couldn’t change where “Pad” goes: not yours'])
    assert.ok(h.card.isOpen() && h.els.error.textContent === '', 'the other one’s card is left alone')
    assert.equal(h.card.busy(h.node), false)
  })
  test('an address that leads nowhere from here isn’t sent (no world to start from)', () => {
    const h = harness({ resolve: () => null })
    h.open('wss://host.example/'); h.type(ROOM)
    assert.equal(h.card.save(), null)
    assert.equal(h.els.error.textContent, BAD_DESTINATION)
    assert.deepEqual(h.sent, [])
  })
  test('what can’t go out: nothing waits, and it says so', () => {
    const none = harness({ send: () => null })
    none.open('/'); none.type(ROOM); none.card.save()
    assert.match(none.els.error.textContent, /Not possible just now/)
    const thrown = harness({ send: () => { throw new Error('World not loaded') } })
    thrown.open('/'); thrown.type(ROOM); thrown.card.save()
    assert.match(thrown.els.error.textContent, /World not loaded/)
    assert.ok(!none.card.waiting && !thrown.card.waiting)
  })
  test('the connection ended: closed, and nothing is busy', () => {
    const h = harness()
    h.open('/'); h.type(ROOM); h.card.save()
    h.card.reset()
    assert.ok(!h.card.isOpen() && !h.card.busy(h.node))
    assert.equal(h.card.onAnswer(41, 'accepted'), false)
  })
})

describe('while it is open', () => {
  test('another owner’s change: shown, and followed unless something else is typed', async () => {
    const h = harness()
    h.open('/'); await tick()
    h.card.update({ value: ROOM })
    assert.equal(h.els.now.textContent, 'Now: me / room')
    assert.equal(h.els.address.value, ROOM)
    assert.equal(h.els.world.value, ROOM)
    h.type('/worlds/you/x')
    h.card.update({ value: GARDEN })
    assert.equal(h.els.now.textContent, 'Now: me / garden')
    assert.equal(h.els.address.value, '/worlds/you/x')
    assert.equal(h.els.save.disabled, false)
  })
  test('something else is out: Save waits, and comes back', () => {
    const h = harness()
    h.open('/'); h.type(ROOM)
    h.card.update({ value: '/', blocked: true })
    assert.equal(h.els.save.disabled, true)
    assert.equal(h.card.save(), null)
    h.card.update({ value: '/', blocked: false })
    assert.equal(h.els.save.disabled, false)
  })
  test('its keys are its own; Escape, ✕ and Cancel close it', () => {
    const h = harness()
    h.open('/')
    const del = h.els.save.ownerDocument && h.els.card.fire('keydown', { key: 'Delete' })
    assert.ok(del.stopped && h.card.isOpen(), 'Delete on a button doesn’t reach the page')
    const esc = h.els.card.fire('keydown', { key: 'Escape' })
    assert.ok(esc.stopped && !h.card.isOpen())
    for (const by of ['close', 'cancel']) {
      h.open('/'); h.els[by].fire('click')
      assert.equal(h.card.isOpen(), false, by)
    }
  })
  test('N-3: it asks to be placed again when a line comes or goes, and only then', () => {
    const h = harness()
    h.open('/'); h.type('nowhere')
    assert.equal(h.resized, 0)
    h.card.save(); assert.equal(h.resized, 1, 'the reason')
    h.card.save(); assert.equal(h.resized, 1, 'the same one')
    h.type(ROOM); assert.equal(h.resized, 2, 'gone')
    h.card.update({ value: GARDEN }); assert.equal(h.resized, 3, 'another owner’s')
    h.card.update({ value: GARDEN, blocked: true }); assert.equal(h.resized, 3)
    h.els.address.focus(); assert.equal(h.card.typing, true)
    h.els.world.focus(); assert.equal(h.card.typing, false)
  })
  test('N-4: closing hands the focus back, but only if it had it', () => {
    const h = harness()
    h.open('/'); h.card.close()
    assert.deepEqual([h.back, h.document.activeElement], [1, 'the view'])
    h.els.card.contains = () => false
    h.open('/'); h.document.activeElement = 'a chat box'; h.card.close()
    assert.deepEqual([h.back, h.document.activeElement], [1, 'a chat box'])
  })
  test('it stays in what can be seen, with a keyboard up', () => {
    const h = harness()
    h.open('/')
    h.card.place({ view: { x: 0, y: 0, w: 390, h: 300 }, fixed: [], object: null })
    assert.equal(h.els.card.style.maxHeight, '280px')
    assert.ok(parseFloat(h.els.card.style.left) >= 0 && parseFloat(h.els.card.style.left) + 280 <= 390)
    assert.ok(parseFloat(h.els.card.style.top) + 220 <= 300)
  })
})

describe('a new teleporter (§22)', () => {
  const words = { save: 'Add', saving: 'Adding…', refused: 'Couldn’t add it', noAnswer: 'It may have been added' }
  const adding = (h, more = {}) => h.open(null, { title: 'New teleporter', node: null, words, ...more })
  test('its own words, an empty box, and no "Now:"', () => {
    const h = harness(); adding(h)
    assert.equal(h.els.save.textContent, 'Add')
    assert.equal(h.els.now.textContent, '')
    assert.ok(h.els.save.disabled, 'nothing chosen yet')
    assert.ok(h.card.adding)
    h.type(ROOM); assert.equal(h.els.save.disabled, false)
    h.card.save(); assert.equal(h.els.save.textContent, 'Adding…')
  })
  test('accepted with the card open: it closes, then says so once', () => {
    const done = [], h = harness(); adding(h, { done: (seq) => done.push([seq, h.card.isOpen()]) })
    h.type(ROOM); const seq = h.card.save()
    assert.ok(h.card.onAnswer(seq, 'accepted'))
    assert.deepEqual(done, [[seq, false]])
  })
  test('accepted after it was closed, or another was opened: nobody is told', () => {
    const done = [], h = harness(); adding(h, { done: (seq) => done.push(seq) })
    h.type(ROOM); const seq = h.card.save()
    h.card.close(); adding(h, { done: (s) => done.push(s) })
    assert.ok(h.card.onAnswer(seq, 'accepted'))
    assert.deepEqual(done, []); assert.ok(h.card.isOpen())
  })
  test('refused: in the card; over the view once it has gone, and no answer too', () => {
    const h = harness(); adding(h); h.type(ROOM)
    h.card.onAnswer(h.card.save(), 'rejected', 'that name is already in use')
    assert.equal(h.els.error.textContent, 'Couldn’t add it: that name is already in use')
    const second = h.card.save(); h.card.close(); h.card.onAnswer(second, 'rejected', 'no')
    adding(h); h.type(ROOM); const third = h.card.save(); h.card.close(); h.card.onAnswer(third, 'unknown')
    assert.deepEqual(h.said, ['Couldn’t add it: no', 'It may have been added'])
  })
  test('no answer, with the card open: it may have gone through, so not just "try again" (Duet’s N-5)', () => {
    const h = harness(); adding(h); h.type(ROOM)
    h.card.onAnswer(h.card.save(), 'unknown')
    assert.equal(h.els.error.textContent, 'It may have been added'); assert.ok(h.card.isOpen())
    h.open('/'); h.type(GARDEN); h.card.onAnswer(h.card.save(), 'unknown')
    assert.equal(h.els.error.textContent, NO_ANSWER, 'a change to one that exists, as before')
  })
  test('the note about where visitors arrive comes and goes, and not into the next card', () => {
    const h = harness(); adding(h); const before = h.resized
    h.card.update({ value: null, note: 'Visitors arrive here' })
    assert.equal(h.els.note.textContent, 'Visitors arrive here'); assert.equal(h.resized, before + 1)
    h.card.update({ value: null, note: 'Visitors arrive here' }); assert.equal(h.resized, before + 1, 'once')
    h.open('/'); assert.equal(h.els.note.textContent, '')
    assert.equal(h.els.save.textContent, 'Save', 'and the usual words are back')
    assert.equal(h.card.adding, false)
  })
})
