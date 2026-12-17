// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// add-card.test.js — object-sections §22: the card that holds the New model form and
// the Library's tiles, with fake elements and the page's real form gate.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createAddCard } from '../src/add-card.js'
import { createFormGate } from '../src/model-form.js'

function fakeElement(document) {
  const listeners = new Map()
  return {
    textContent: '', hidden: true, style: {}, offsetWidth: 300, offsetHeight: 200, scrollTop: 0, ownerDocument: document, children: [], tagName: 'DIV',
    append(...c) { this.children.push(...c) },
    contains(e) { return e === this || this.children.some((c) => c.contains(e)) },
    focus() { document.activeElement = this },
    blur() { document.activeElement = null },
    addEventListener(type, fn) { listeners.set(type, fn) },
    fire(type, more = {}) { const e = { preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true }, ...more }; listeners.get(type)?.(e); return e },
  }
}

function harness() {
  const document = { activeElement: null }, gate = createFormGate()
  const els = Object.fromEntries(['card', 'title', 'close', 'body'].map((k) => [k, fakeElement(document)]))
  els.card.append(els.close, els.body)
  const form = (name) => {
    const f = { title: name, element: fakeElement(document), on: false, saving: false, isOpen: () => f.on, busy: () => f.saving, open() { f.on = true; gate.claim(name) }, close() { f.on = false; gate.release(name) } }
    gate.register(name, f.close)
    return f
  }
  const model = form('model'), library = form('library')
  const log = { opened: 0, back: 0 }
  const card = createAddCard({ elements: els, forms: { model, library }, deps: { onOpen: () => { log.opened += 1 }, focusBack: () => { log.back += 1 } } })
  return { els, gate, model, library, log, card, document }
}

describe('the add card', () => {
  test('takes the forms in, and shows whichever is open', () => {
    const h = harness()
    assert.deepEqual(h.els.body.children, [h.model.element, h.library.element])
    h.card.sync(); assert.ok(h.els.card.hidden)
    h.library.open(); h.card.sync(); h.card.sync()
    assert.equal(h.els.card.hidden, false); assert.equal(h.els.title.textContent, 'library'); assert.equal(h.log.opened, 1, 'placed once')
    h.model.open(); h.card.sync()
    assert.equal(h.els.title.textContent, 'model'); assert.equal(h.card.shown, 'model')
    h.gate.closeCurrent(); h.card.sync()
    assert.ok(h.els.card.hidden && !h.card.isOpen())
    assert.equal(h.log.back, 1, 'the focus went back to the view')
  })
  test('✕ and Escape close the form; not while its own add is out', () => {
    const h = harness(); h.model.open(); h.card.sync()
    h.model.saving = true; h.els.close.fire('click'); assert.ok(h.card.isOpen())
    h.model.saving = false; h.els.close.fire('click'); assert.ok(!h.model.on && h.els.card.hidden)
    h.model.open(); h.card.sync()
    const e = h.els.card.fire('keydown', { key: 'Escape' }); assert.ok(e.stopped && !h.model.on)
  })
  test('its keys are its own', () => {
    const h = harness(); h.library.open(); h.card.sync()
    const e = h.els.card.fire('keydown', { key: 'Delete' })
    assert.ok(e.stopped && !e.prevented && h.card.isOpen())
  })
  test('it knows when something is typed in it', () => {
    const h = harness(); h.model.open(); h.card.sync(); assert.equal(h.card.typing, false)
    const box = fakeElement(h.document); box.tagName = 'INPUT'; h.els.body.append(box); box.focus()
    assert.ok(h.card.typing)
  })
})
