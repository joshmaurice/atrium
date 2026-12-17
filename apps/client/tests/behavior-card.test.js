// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// behavior-card.test.js — object-sections §30: Behaviour's own card, with fake elements.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createBehaviorCard, SETTINGS, IMPORT } from '../src/behavior-card.js'
import { placeViewCard } from '../src/destination-card.js'

function fakeElement(document, tagName = 'DIV') {
  const listeners = new Map()
  return {
    textContent: '', hidden: true, style: {}, dataset: {}, offsetWidth: 300, offsetHeight: 200, offsetTop: 0, clientHeight: 200, scrollTop: 0,
    ownerDocument: document, children: [], tagName, type: '',
    append(...c) { this.children.push(...c) },
    contains(e) { return e === this || this.children.some((c) => c.contains(e)) },
    focus() { document.activeElement = this },
    blur() { document.activeElement = null },
    addEventListener(type, fn) { listeners.set(type, fn) },
    fire(type, more = {}) { const e = { preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true }, ...more }; listeners.get(type)?.(e); return e },
  }
}

function harness() {
  const document = { activeElement: null }
  const els = Object.fromEntries(['card', 'title', 'close', 'body'].map((k) => [k, fakeElement(document)]))
  els.card.append(els.close, els.body)
  const picker = fakeElement(document, 'SELECT'), file = fakeElement(document, 'INPUT'); file.type = 'file'
  const log = { shown: 0, back: 0, importing: false }
  const card = createBehaviorCard({
    elements: els, section: [picker, file], focus: { [SETTINGS]: picker, [IMPORT]: file },
    deps: { importing: () => log.importing, onShow: () => { log.shown += 1 }, focusBack: () => { log.back += 1 } },
  })
  return { els, picker, file, log, card, document, node: { name: 'crate' } }
}

describe('Behaviour’s card', () => {
  test('takes the section in, and shows its settings or the importer', () => {
    const h = harness()
    assert.deepEqual(h.els.body.children, [h.picker, h.file])
    h.card.show(h.node)
    assert.equal(h.els.card.hidden, false); assert.equal(h.els.card.dataset.view, 'settings'); assert.equal(h.els.title.textContent, 'Behaviour')
    assert.equal(h.document.activeElement, h.picker)
    h.log.importing = true; h.card.show(h.node, IMPORT)
    assert.equal(h.els.card.dataset.view, 'import'); assert.equal(h.els.title.textContent, 'Import a graph')
    assert.equal(h.document.activeElement, h.file); assert.equal(h.log.shown, 2)
  })
  test('Cancel in the importer: away when the ring opened it, back to the settings when they did', () => {
    const h = harness(); h.log.importing = true
    h.card.show(h.node, IMPORT); h.card.importCancelled(); assert.ok(!h.card.isOpen() && h.els.card.hidden)
    h.card.show(h.node); h.card.show(h.node, IMPORT); h.card.importCancelled(); assert.ok(h.card.shows(SETTINGS))
    h.card.importCancelled(); assert.ok(h.card.shows(SETTINGS), 'and nothing once it is gone')
  })
  test('a saved graph shows in the settings, however the importer was opened', () => {
    const h = harness(); h.log.importing = true
    h.card.show(h.node, IMPORT); h.card.importSaved(); assert.ok(h.card.shows(SETTINGS))
    h.card.close(); h.card.importSaved(); assert.ok(!h.card.isOpen(), 'it doesn’t come back by itself')
  })
  test('it goes with its object, and an importer that closes leaves the settings', () => {
    const h = harness(); h.log.importing = true
    h.card.show(h.node, IMPORT); h.card.sync(h.node); assert.ok(h.card.shows(IMPORT))
    h.log.importing = false; h.card.sync(h.node); assert.ok(h.card.shows(SETTINGS))
    h.card.sync({ name: 'crate' }); assert.ok(!h.card.isOpen(), 'another node, the same name')
    h.card.show(h.node); h.card.sync(null); assert.ok(!h.card.isOpen(), 'Edit off'); assert.equal(h.log.back, 2)
  })
  test('✕ and Escape close it; its other keys are its own', () => {
    const h = harness(); h.card.show(h.node)
    const del = h.els.card.fire('keydown', { key: 'Delete' }); assert.ok(del.stopped && !del.prevented && h.card.isOpen())
    const esc = h.els.card.fire('keydown', { key: 'Escape' }); assert.ok(esc.stopped && !h.card.isOpen())
    h.card.show(h.node); h.els.close.fire('click'); assert.ok(!h.card.isOpen())
  })
  test('a number is typed; a tick box and the file button are not', () => {
    const h = harness(); h.card.show(h.node); assert.equal(h.card.typing, false)
    for (const [type, typing] of [['number', true], ['text', true], ['checkbox', false], ['file', false]]) {
      const box = fakeElement(h.document, 'INPUT'); box.type = type; h.els.body.append(box); box.focus()
      assert.equal(h.card.typing, typing, type)
    }
  })
  test('reveal scrolls the card, clear of its title', () => {
    const h = harness(), line = { offsetTop: 300, offsetHeight: 20 }
    h.card.reveal(line); assert.equal(h.els.card.scrollTop, 130)
    h.card.reveal({ offsetTop: 100, offsetHeight: 20 }); assert.equal(h.els.card.scrollTop, 56)
    h.card.reveal({ offsetTop: 120, offsetHeight: 20 }); assert.equal(h.els.card.scrollTop, 56, 'already in sight')
  })
})

test('placeViewCard: a tall card stops above the corner, where there is room for it', () => {
  const at = (above, h = 390) => {
    const card = { style: {}, offsetWidth: 300, offsetHeight: 200 }
    placeViewCard(card, { view: { x: 0, y: 0, w: 844, h }, fixed: [], object: null, above })
    return card.style.maxHeight
  }
  assert.equal(at(null), '370px'); assert.equal(at({ y: 324 }), '304px')
  assert.equal(at({ y: 150 }), '370px', 'too little room: the view’s height, as before')
  assert.equal(at({ y: 600 }, 300), '280px', 'a keyboard over the corner')
})
