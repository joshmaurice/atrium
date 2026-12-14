// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// label-distance.test.js — halo-groups HG7: name labels shrink and fade with distance.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { labelLook, LABEL_NEAR_M, LABEL_MIN_SCALE, LABEL_FADE_FROM_M, LABEL_FADE_TO_M, PAD_LABEL_RANGE } from '../src/label-distance.js'

test('HG7: full size and fully shown up close', () => {
  for (const d of [0, 2, LABEL_NEAR_M]) assert.deepEqual(labelLook(d), { scale: 1, opacity: 1, visible: true })
})

test('HG7: smaller with distance, down to a readable minimum, never growing', () => {
  assert.equal(labelLook(LABEL_NEAR_M * 1.2).scale, 1 / 1.2)
  assert.ok(LABEL_MIN_SCALE * 12 >= 9, 'N-5: never under 9 px for a 12 px label')
  assert.equal(labelLook(100).scale, LABEL_MIN_SCALE)
  let last = 2
  for (let d = 0; d <= 80; d += 0.5) { const s = labelLook(d).scale; assert.ok(s <= last + 1e-12, `at ${d} m`); last = s }
})

test('HG7: fades out between the two distances, then is hidden', () => {
  assert.equal(labelLook(LABEL_FADE_FROM_M).opacity, 1)
  assert.equal(labelLook((LABEL_FADE_FROM_M + LABEL_FADE_TO_M) / 2).opacity, 0.5)
  assert.deepEqual(labelLook(LABEL_FADE_TO_M), { scale: LABEL_MIN_SCALE, opacity: 0, visible: false })
  assert.equal(labelLook(1000).visible, false)
})

test('HG7: no distance (no camera): as before, full size', () => {
  assert.deepEqual(labelLook(NaN), { scale: 1, opacity: 1, visible: true })
  assert.deepEqual(labelLook(-1), { scale: 1, opacity: 1, visible: true })
})

test('pads (the operator, ~22:29 PT): smaller with distance at half the rate of the scene, no minimum, hidden when tiny', () => {
  // a thing in the scene at 32 m is a quarter of its size at 8 m; a pad's label, half
  assert.equal(labelLook(32, PAD_LABEL_RANGE).scale, 0.5)
  assert.equal(labelLook(32, PAD_LABEL_RANGE).opacity, 1, 'no fade: it only gets smaller')
  assert.ok(labelLook(80, PAD_LABEL_RANGE).scale < LABEL_MIN_SCALE, 'smaller than a name ever gets')
  assert.equal(labelLook(70, PAD_LABEL_RANGE).visible, true, 'still there where names are gone')
  assert.equal(labelLook(129, PAD_LABEL_RANGE).visible, false, 'a few pixels: hidden (below a quarter)')
  let last = 2
  for (let d = 0; d <= 200; d += 1) { const s = labelLook(d, PAD_LABEL_RANGE).scale; assert.ok(s <= last + 1e-12, `at ${d} m`); last = s }
})
