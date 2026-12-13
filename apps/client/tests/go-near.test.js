// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// go-near.test.js — halos-2 R19, §13.3: Go near frames from the part the halo
// is on, and lands within the behaviour node's reach (the fresh check's S-4).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goNearSpot } from '../src/go-near.js'
import { withinActivateReach, activateReachOf } from '@atrium/behaviors/behavior-spec'

test('S-4 (the fresh check of §13): a small panel on a big kiosk: in front of the panel, not inside the kiosk', () => {
  // the kiosk group: box (-6, 0, -6) to (6, 6, 6), origin at 0; its panel on the near face
  const kioskBox = { min: [-6, 0, -6], max: [6, 6, 6] }
  const panel = [5.9, 1.5, 0]
  const { at } = goNearSpot({
    avatar: [40, 0, 0], aim: panel, reach: activateReachOf(0.15), wanted: 2.15,
    within: (q) => withinActivateReach(q, [0, 0, 0], kioskBox),
  })
  assert.ok(Math.abs(at[0] - 8.05) < 1e-9 && at[1] === 0 && Math.abs(at[2]) < 1e-9, `in front of the panel: ${at}`)
  assert.ok(at[0] > kioskBox.max[0], 'outside the kiosk')
  assert.ok(withinActivateReach(at, [0, 0, 0], kioskBox), 'and a tap works from there')
})

test('R19: the landing point comes nearer until the behaviour node is in reach', () => {
  // a behaviour whose reach (by the stub) is 3 m from the part's centre
  const aim = [0, 0, 0]
  const within = (q) => Math.hypot(q[0] - aim[0], q[2] - aim[2]) <= 3
  const { at, dist } = goNearSpot({ avatar: [50, 0, 0], aim, reach: 10, wanted: 8, within })
  assert.ok(dist <= 3 && within(at), `landed within reach: ${dist}`)
  assert.ok(dist > 2, 'and no nearer than it needs')
})

test('R19: height counts: a part high above lands nearer, within 90 % of its reach', () => {
  const { dist } = goNearSpot({ avatar: [30, 0, 0], aim: [0, 6, 0], reach: 10, wanted: 20, within: () => true })
  assert.ok(Math.abs(dist - Math.sqrt(81 - 36)) < 1e-9, `the 3D distance is 9 m: ${dist}`)
})
