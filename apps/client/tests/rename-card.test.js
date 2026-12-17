// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// rename-card.test.js — object-sections §33: Rename…'s card, with fake elements.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createRenameCard, RENAME_NO_ANSWER } from '../src/rename-card.js'

function harness() {
  const document = { activeElement: null }
  const element = () => {
    const listeners = {}
    return {
      textContent: '', value: '', hidden: true, disabled: false, readOnly: false, style: {}, ownerDocument: document, children: [], selected: 0,
      contains(e) { return e === this || this.children.includes(e) },
      focus() { document.activeElement = this }, blur() { document.activeElement = null }, select() { this.selected += 1 },
      addEventListener(type, fn) { listeners[type] = fn },
      fire(type, more = {}) { const e = { target: this, preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true }, ...more }; listeners[type]?.(e); return e },
    }
  }
  const els = Object.fromEntries(['card', 'close', 'name', 'error', 'save', 'cancel'].map((k) => [k, element()]))
  els.card.children = [els.close, els.name, els.save, els.cancel]
  const log = { sent: [], back: 0, answer: { seq: 7 } }
  const card = createRenameCard({ elements: els, deps: { send: (node, name) => { log.sent.push([node.name, name]); return log.answer }, focusBack: () => { log.back += 1 } } })
  return { els, log, card, document, node: { name: 'crate' }, type(v) { els.name.value = v; els.name.fire('input') } }
}

describe('the Rename card', () => {
  test('opens with the name, selected, ready to type; nothing to send until it changes', () => {
    const h = harness(); h.card.show(h.node)
    assert.equal(h.els.name.value, 'crate'); assert.equal(h.document.activeElement, h.els.name); assert.equal(h.els.name.selected, 1)
    assert.ok(h.els.save.disabled); h.type('box'); assert.ok(!h.els.save.disabled); h.type(''); assert.ok(h.els.save.disabled)
    h.type('crate'); h.els.card.fire('keydown', { key: 'Enter', target: h.els.name }); assert.ok(!h.card.isOpen()); assert.deepEqual(h.log.sent, [])
  })
  test('sends once; accepted closes it, the focus back on the view', () => {
    const h = harness(); h.card.show(h.node); h.type('box'); h.els.card.fire('submit'); h.els.card.fire('submit')
    assert.deepEqual(h.log.sent, [['crate', 'box']]); assert.equal(h.els.save.textContent, 'Renaming…'); assert.ok(h.els.name.readOnly)
    assert.equal(h.card.onAnswer(6, 'accepted'), false, 'another write’s'); assert.ok(h.card.isOpen())
    assert.equal(h.card.onAnswer(7, 'accepted'), true); assert.ok(!h.card.isOpen()); assert.equal(h.log.back, 1)
  })
  test('a refusal, and no answer, are said in it, with what was typed kept', () => {
    const h = harness(); h.card.show(h.node); h.type('box'); h.els.card.fire('submit'); h.card.onAnswer(7, 'rejected', 'name in use')
    assert.equal(h.els.error.textContent, 'Couldn’t rename: name in use'); assert.equal(h.els.name.value, 'box'); assert.ok(!h.els.save.disabled)
    h.els.card.fire('submit'); h.card.onAnswer(7, 'unknown'); assert.equal(h.els.error.textContent, RENAME_NO_ANSWER)
    h.log.answer = { error: 'too long' }; h.els.card.fire('submit'); assert.equal(h.els.error.textContent, 'too long')
    h.log.answer = {}; h.els.card.fire('submit'); assert.match(h.els.error.textContent, /Not possible just now/)
  })
  test('closed before the answer: the page says a refusal', () => {
    const h = harness(); h.card.show(h.node); h.type('box'); h.els.card.fire('submit'); h.els.cancel.fire('click')
    assert.ok(!h.card.isOpen()); assert.equal(h.card.onAnswer(7, 'rejected', 'no'), false)
  })
  test('it goes with its object, waits while something is out, and follows another owner’s rename', () => {
    const h = harness(); h.card.show(h.node); h.type('box')
    h.card.sync(h.node, { blocked: true }); assert.ok(h.els.save.disabled); h.els.card.fire('submit'); assert.deepEqual(h.log.sent, [])
    h.card.sync(h.node); assert.ok(!h.els.save.disabled)
    h.node.name = 'chest'; h.card.sync(h.node); assert.equal(h.els.name.value, 'box', 'what is typed is kept')
    h.type('chest'); h.node.name = 'trunk'; h.card.sync(h.node); assert.equal(h.els.name.value, 'trunk', 'nothing was typed: the new name')
    h.card.sync(null); assert.ok(!h.card.isOpen())
  })
  test('its keys are its own: Delete and Escape', () => {
    const h = harness(); h.card.show(h.node)
    assert.ok(h.els.card.fire('keydown', { key: 'Delete' }).stopped); assert.ok(h.card.isOpen())
    assert.ok(h.els.card.fire('keydown', { key: 'Escape' }).stopped); assert.ok(!h.card.isOpen())
  })
})
