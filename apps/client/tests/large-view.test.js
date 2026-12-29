// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// large-view.test.js — pictures-notes P5: the ways out, the browser's history, and late answers.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLargeView } from '../src/large-view.js'

function page() {
  const made = {}, events = {}, freed = []
  const element = (tag) => {
    const listeners = {}
    return {
      tag, hidden: false, isConnected: true, style: {}, attributes: {},
      setAttribute(k, v) { this.attributes[k] = v }, removeAttribute(k) { delete this[k] },
      append(...kids) { for (const k of kids) made[k.id] = k }, focus() { doc.activeElement = this },
      addEventListener: (type, fn) => { listeners[type] = fn }, fire: (type, e = {}) => listeners[type]?.({ stopPropagation() {}, ...e }),
    }
  }
  const doc = { createElement: element, activeElement: null }
  const parent = { ownerDocument: doc, append: (k) => { made[k.id] = k } }
  const history = { state: null, depth: 0, backs: 0, pushState(s) { this.state = s; this.depth += 1 }, back() { this.backs += 1 } }
  const win = { history, addEventListener: (type, fn) => { events[type] = fn } }
  let n = 0
  const view = createLargeView({ parent, win, urls: { createObjectURL: () => `blob:${++n}`, revokeObjectURL: (u) => freed.push(u) } })
  return { view, made, history, freed, doc, element,
    /** The browser takes one step back. */
    popped() { history.depth -= 1; events.popstate({}) },
    key: (key) => { let stopped = false; const e = { key, held: false, preventDefault() { e.held = true }, stopImmediatePropagation() { stopped = true } }; events.keydown(e); return key === 'Tab' ? e.held : stopped } }
}
const good = { name: 'Dog', load: async () => ({ ok: true, bytes: new Uint8Array(1), mimeType: 'image/jpeg' }) }

test('it opens, shows the picture once it is there, and gives everything back', async () => {
  const p = page(), was = p.element('canvas'); p.doc.activeElement = was
  await p.view.open(good)
  const { 'large-view': root, 'large-view-image': image, 'large-view-said': said, 'large-view-name': name } = p.made
  assert.deepEqual([root.hidden, image.src, image.hidden, said.textContent, name.textContent], [false, 'blob:1', true, 'Loading…', 'Dog'])
  image.onload(); assert.deepEqual([image.hidden, said.textContent], [false, ''])
  p.view.close()
  assert.deepEqual([root.hidden, p.freed, p.view.isOpen, p.doc.activeElement === was], [true, ['blob:1'], false, true])
})
test('Back closes it and nothing else goes back; ✕ takes our step away', async () => {
  const p = page()
  await p.view.open(good); assert.equal(p.history.depth, 1)
  p.popped(); assert.deepEqual([p.view.isOpen, p.history.backs, p.history.depth], [false, 0, 0])
  await p.view.open(good); p.made['large-view'].fire('click', { target: p.made['large-view-close'] })
  assert.deepEqual([p.view.isOpen, p.history.backs], [false, 1]); p.popped(); assert.equal(p.history.depth, 0)
})
test('opened again before the browser has gone back: it stays open, with a step of its own', async () => {
  const p = page()
  await p.view.open(good); p.view.close(); await p.view.open(good)
  p.popped()
  assert.deepEqual([p.view.isOpen, p.history.depth], [true, 1])
  p.popped(); assert.deepEqual([p.view.isOpen, p.history.depth], [false, 0])
})
test('Escape is its own while it is open, and the page’s when it isn’t', async () => {
  const p = page()
  assert.equal(p.key('Escape'), false)
  await p.view.open(good); assert.equal(p.key('Escape'), true); assert.equal(p.view.isOpen, false)
})
test('a tap on the picture or its name doesn’t close it; one outside does', async () => {
  const p = page(); await p.view.open(good)
  const root = p.made['large-view']
  root.fire('click', { target: p.made['large-view-image'] }); root.fire('click', { target: p.made['large-view-name'] }); assert.ok(p.view.isOpen)
  root.fire('click', { target: root }); assert.equal(p.view.isOpen, false)
})
test('a failure is said; an answer after it closed changes nothing, and the loading is stopped', async () => {
  const p = page()
  await p.view.open({ name: 'x', load: async () => ({ ok: false, message: 'the file is gone' }) })
  assert.equal(p.made['large-view-said'].textContent, 'This picture couldn’t be loaded: the file is gone.')
  p.view.close(); p.popped()
  let answer, signal
  const opening = p.view.open({ name: 'y', load: (s) => { signal = s; return new Promise((r) => { answer = r }) } })
  p.view.close(); assert.ok(signal.aborted)
  answer({ ok: true, bytes: new Uint8Array(1), mimeType: 'image/png' }); await opening
  assert.equal(p.made['large-view-image'].src, undefined); assert.deepEqual(p.freed, [])
})
test('a note: its words as text, at once, with the keys on them; ✕ and the words take turns at Tab', async () => {
  const p = page(), text = '<b>Milk</b>\nEggs'
  await p.view.open({ name: 'List', text })
  const { 'large-view': root, 'large-view-text': words, 'large-view-close': x, 'large-view-image': image, 'large-view-said': said } = p.made
  assert.deepEqual([root.hidden, words.hidden, words.textContent, words.innerHTML, image.hidden, said.textContent], [false, false, text, undefined, true, ''])
  assert.ok(p.doc.activeElement === words); p.key('Tab'); assert.ok(p.doc.activeElement === x); p.key('Tab'); assert.ok(p.doc.activeElement === words)
  root.fire('click', { target: words }); assert.ok(p.view.isOpen, 'a tap on the words is not one outside')
  root.fire('pointerdown', { target: words }); root.fire('click', { target: root }); assert.ok(p.view.isOpen, 'nor is a selection dragged out of them')
  root.fire('pointerdown', { target: words }); root.fire('click', { target: x }); assert.equal(p.view.isOpen, false)
  assert.equal(words.textContent, ''); p.popped()
  await p.view.open(good); assert.equal(words.hidden, true, 'and a picture after it has none')
})
test('N-6: a reload with something open leaves a step in the history; the page takes it back', async () => {
  let back = 0; const on = {}
  const win = { history: { state: { atriumLargeView: true }, back: () => { back += 1 }, pushState() { win.pushed = (win.pushed ?? 0) + 1 } }, addEventListener: (t, fn) => { on[t] = fn } }
  const p = page(), parent = { ownerDocument: p.doc, append() {} }
  const view = createLargeView({ parent, win, urls: {} }); assert.equal(back, 1); on.popstate(); await view.open({ name: 'n', text: 'x' }); assert.equal(win.pushed, 1)
})
test('no key reaches the world while it is open, but the browser still has it', async () => {
  const p = page(); await p.view.open({ name: 'n', text: 'x' })
  assert.equal(p.key('Delete'), true); assert.equal(p.key('c'), true); p.view.close(); assert.equal(p.key('Delete'), false)
})
