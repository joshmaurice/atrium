// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * go-near.js — where Go near puts the avatar (devtasks/PREBRIEF-halos-2.md
 * R19, §13.3), as plain arithmetic so it can be tested.
 *
 * It frames from the part the halo is on (its centre and its size: "about
 * 2 m from the side facing you, or far enough to fit the view"), and keeps
 * the landing point within the reach the SERVER measures, which is the
 * behaviour node's (Duet's S-2). Framing from the behaviour group's centre
 * could land the avatar inside a big group, behind a small part (the fresh
 * check of §13, S-4); so the group only limits how far away it may land.
 */

/**
 * @param {object} p
 * @param {number[]} p.avatar   the avatar's position [x, y, z]
 * @param {number[]} p.aim      the part's centre (its stored geometry's, else its origin)
 * @param {number} p.reach      the part's own reach (so a tap on it works after)
 * @param {number} p.wanted     the framing distance (fits the part in view)
 * @param {(at: number[]) => boolean} p.within  is a tap from `at` within the behaviour node's reach?
 * @returns {{ at: number[], dist: number }}  the landing point, level with the avatar
 */
export function goNearSpot({ avatar, aim, reach, wanted, within }) {
  let dx = avatar[0] - aim[0], dz = avatar[2] - aim[2]
  const h = Math.hypot(dx, dz) || 1
  dx /= h; dz /= h
  // the horizontal distance that keeps the 3D distance within 90 % of the reach
  const dy = aim[1] - avatar[1]
  const flat = Math.sqrt(Math.max(1, (0.9 * reach) ** 2 - dy * dy))
  let dist = Math.min(wanted, flat)
  const at = (d) => [aim[0] + dx * d, avatar[1], aim[2] + dz * d]
  // nearer the part until a tap is within the behaviour node's reach
  for (let k = 0; k < 24 && dist > 0.5 && !within(at(dist)); k++) dist *= 0.85
  return { at: at(dist), dist }
}
