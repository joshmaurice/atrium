// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// open-marks.test.js — pictures-notes PN9: where the icon goes and how large it is. That it
// shows only on what opens is checks/pictures-notes/pn1.py.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markPlace, rowsUp, MARK_PX, MARK_TEXT } from '../src/open-marks.js'

test('half off the right edge near the top, at a readable size however near or far', () => {
  for (const px of [50, 100, 300, 2000]) {
    const p = markPlace(1.5, 1, px)
    assert.ok(p.size * px >= MARK_PX.min - 1e-9 && p.size * px <= MARK_PX.max + 1e-9, `${px}: ${p.size * px}`)
    assert.equal(p.x, 0.75, 'its middle is on the edge')
    assert.ok(p.y > 0 && p.y + p.size / 2 <= 0.5, 'below the top')
  }
})
test('none on what looks too small, or has no size', () => {
  assert.equal(markPlace(1.5, 1, 30), null)
  assert.equal(markPlace(NaN, 1, 100), null)
  assert.equal(markPlace(0, 0, 100), null)
})
test('on a very thin one it sits on the middle line, at its end', () => {
  const p = markPlace(1.5, 0.003, 200)
  assert.equal(p.y, 0); assert.equal(p.x, 0.75)
})
test('its points are kept bottom row first, whole', () => {
  const top = [1, 2, 3, 4, 5, 6, 7, 8], bottom = [9, 10, 11, 12, 13, 14, 15, 16]
  assert.deepEqual([...rowsUp(new Uint8ClampedArray([...top, ...bottom]), 2)], [...bottom, ...top])
})
test('it says what it is and what a click does', () => { assert.match(MARK_TEXT.picture, /^Picture: click/); assert.match(MARK_TEXT.note, /^Note: click/) })
