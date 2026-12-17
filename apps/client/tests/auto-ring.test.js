// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// auto-ring.test.js — object-sections §22, §29: when a new object's ring opens by itself.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { wantRing, ringDecision, RING_WAIT_MS } from '../src/auto-ring.js'

const ok = { now: 10, editing: true, selected: 'Cube', shown: true, busy: false, typing: false, pressing: false }

describe('the ring of an object you just added', () => {
  test('opens once it is selected and there is something to put it round', () => {
    const w = wantRing('Cube', 0)
    assert.equal(ringDecision(w, { ...ok, selected: 'Old' }), 'wait', 'not selected yet: the old selection is no reason to give up')
    assert.equal(ringDecision(w, { ...ok, selected: null }), 'wait')
    assert.equal(ringDecision(w, { ...ok, shown: false }), 'wait', 'a model on its way')
    assert.equal(ringDecision(w, ok), 'open')
  })
  test('another selection since, or an Undo of it: no', () => {
    for (const selected of ['Other', null]) {
      const w = wantRing('Cube', 0)
      ringDecision(w, { ...ok, shown: false })
      assert.equal(ringDecision(w, { ...ok, selected }), 'drop')
    }
  })
  test('not over what you are doing: something open, typing, a finger down, Edit off', () => {
    for (const s of [{ busy: true }, { typing: true }, { pressing: true }, { editing: false }]) {
      assert.equal(ringDecision(wantRing('Cube', 0), { ...ok, ...s }), 'drop', JSON.stringify(s))
      assert.equal(ringDecision(wantRing('Cube', 0), { ...ok, shown: false, ...s }), 'drop', 'and it does not wait for that to end')
    }
  })
  test('not after the wait', () => {
    assert.equal(ringDecision(wantRing('Cube', 100), { ...ok, now: 100 + RING_WAIT_MS }), 'open')
    assert.equal(ringDecision(wantRing('Cube', 100), { ...ok, now: 101 + RING_WAIT_MS }), 'drop')
  })
})
