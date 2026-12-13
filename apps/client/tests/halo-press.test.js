// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// halo-press.test.js — halos-2 R14, R15, R28 (PREBRIEF-halos-2.md §5): the
// right button's release, the long press, and the lifting finger.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createHaloPress, LONG_PRESS_MS, LONG_PRESS_HINT_MS, LIFT_QUIET_MS } from '../src/halo-press.js'

const make = () => createHaloPress({ touchSlop: () => 10, clickSlop: 4 })

describe('R14 — the right button', () => {
  test('a release under the slop opens, where it was released', () => {
    const p = make()
    p.rightDown({ x: 100, y: 100 })
    assert.deepEqual(p.rightUp({ x: 102, y: 101 }), { open: { x: 102, y: 101, locked: false } })
  })
  test('a right-drag (travel at or past the slop) opens nothing', () => {
    const p = make()
    p.rightDown({ x: 100, y: 100 })
    assert.equal(p.rightUp({ x: 104, y: 100 }), null)
  })
  test('under pointer lock the movement itself is counted, and the aim is the centre (null)', () => {
    const p = make()
    p.rightDown({ x: 0, y: 0, locked: true })
    p.rightMove({ dx: 1, dy: 1 })
    assert.deepEqual(p.rightUp({ x: 0, y: 0 }), { open: { x: null, y: null, locked: true } })
    p.rightDown({ x: 0, y: 0, locked: true })
    p.rightMove({ dx: 3, dy: 2 })
    assert.equal(p.rightUp({ x: 0, y: 0 }), null)
  })
  test('a release with no press opens nothing', () => {
    assert.equal(make().rightUp({ x: 0, y: 0 }), null)
  })
})

describe('R15 — the long press', () => {
  test('held still: a hint at 200 ms, the halo at 500 ms, once', () => {
    const p = make()
    p.touchDown({ id: 1, x: 50, y: 60, t: 0 })
    assert.deepEqual(p.tick(LONG_PRESS_HINT_MS - 1), { hint: [], open: null })
    assert.deepEqual(p.tick(LONG_PRESS_HINT_MS).hint, [{ id: 1, x: 50, y: 60 }])
    assert.deepEqual(p.tick(LONG_PRESS_HINT_MS + 10).hint, [], 'the hint is given once')
    assert.deepEqual(p.tick(LONG_PRESS_MS).open, { id: 1, x: 50, y: 60, handle: false })
    assert.equal(p.tick(LONG_PRESS_MS + 100).open, null, 'it opens once')
    assert.equal(p.armed, false)
  })
  test('a finger that travels the slop is a look: cancelled', () => {
    const p = make()
    p.touchDown({ id: 1, x: 0, y: 0, t: 0 })
    assert.equal(p.touchMove({ id: 1, x: 9, y: 0 }), null)
    assert.equal(p.touchMove({ id: 1, x: 10, y: 0 }), 'cancel')
    assert.equal(p.tick(LONG_PRESS_MS).open, null)
  })
  test('lifted early is a tap, as before: nothing opens', () => {
    const p = make()
    p.touchDown({ id: 1, x: 0, y: 0, t: 0 })
    assert.deepEqual(p.touchUp({ id: 1, t: 300 }), { cancelled: true })
    assert.equal(p.tick(LONG_PRESS_MS).open, null)
  })
  test('a press on a handle opens too, marked as the handle', () => {
    const p = make()
    p.touchDown({ id: 2, x: 5, y: 5, t: 0, handle: true })
    assert.equal(p.tick(LONG_PRESS_MS).open.handle, true)
  })
  test('two fingers: each armed apart; one moving cancels only itself', () => {
    const p = make()
    p.touchDown({ id: 1, x: 0, y: 0, t: 0 })
    p.touchDown({ id: 2, x: 100, y: 0, t: 0 })
    p.touchMove({ id: 1, x: 30, y: 0 })
    assert.equal(p.tick(LONG_PRESS_MS).open.id, 2)
  })
})

describe('the fresh check', () => {
  test('N-3: two fingers held still open ONE halo; the other is forgotten', () => {
    const p = make()
    p.touchDown({ id: 1, x: 0, y: 0, t: 0 })
    p.touchDown({ id: 2, x: 100, y: 0, t: 0 })
    assert.ok(p.tick(LONG_PRESS_MS).open)
    assert.equal(p.tick(LONG_PRESS_MS + 30).open, null)
    assert.equal(p.armed, false)
  })
  test('N-2: reset() frees the items after a release that never came', () => {
    const p = make()
    p.touchDown({ id: 1, x: 0, y: 0, t: 0 })
    p.tick(LONG_PRESS_MS)
    assert.equal(p.canClick(10_000), false)
    p.reset()
    assert.equal(p.canClick(10_000), true)
  })
})

describe('R28 — the lifting finger', () => {
  test('no item click while the opening finger is down, nor for 350 ms after', () => {
    const p = make()
    p.touchDown({ id: 1, x: 0, y: 0, t: 0 })
    p.tick(LONG_PRESS_MS)
    assert.equal(p.canClick(LONG_PRESS_MS + 50), false)
    assert.deepEqual(p.touchUp({ id: 1, t: 800 }), { lifted: true })
    assert.equal(p.canClick(800 + LIFT_QUIET_MS - 1), false)
    assert.equal(p.canClick(800 + LIFT_QUIET_MS), true)
  })
  test('a halo opened by the mouse takes clicks at once', () => {
    const p = make()
    p.rightDown({ x: 0, y: 0 }); p.rightUp({ x: 0, y: 0 })
    assert.equal(p.canClick(0), true)
  })
})
