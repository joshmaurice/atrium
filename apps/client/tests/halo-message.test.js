// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// halo-message.test.js — what clears a message over the view (object-sections §35, N-5).

import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createHaloMessage, HALO_MESSAGE_MS } from '../src/halo-message.js'

test('a refusal goes when the next thing is done; a note to keep stays its time, or until something else is said', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let el
  globalThis.document = { createElement: () => (el = { style: {}, textContent: '', setAttribute() {}, classList: { on: new Set(), toggle(c, on) { on ? this.on.add(c) : this.on.delete(c) } } }) }
  const m = createHaloMessage({ parent: { append() {} }, view: () => ({ x: 0, y: 0, w: 400, h: 800 }), pageScale: () => 1 })
  m.show('no'); m.clear(); assert.equal(el.textContent, '')
  m.show('how', { note: true }); m.clear(); assert.equal(el.textContent, '', 'a note is not kept unless it says so')
  m.show('Pasted', { note: true, keep: true }); m.clear(); assert.equal(el.textContent, 'Pasted'); assert.ok(el.classList.on.has('halo-note-message'))
  mock.timers.tick(HALO_MESSAGE_MS); assert.equal(el.textContent, '')
  m.show('Pasted', { note: true, keep: true }); m.show('refused'); assert.equal(el.textContent, 'refused'); m.clear(); assert.equal(el.textContent, '', 'and what replaced it is cleared as ever')
  mock.timers.reset(); delete globalThis.document
})
