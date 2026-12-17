// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * auto-ring.js — object-sections §22: when the ring of an object you just added may
 * open by itself. Asked once a frame while one is wanted; pure, so it is tested
 * without a browser.
 */

export const RING_WAIT_MS = 5000

/** A ring wanted for the object of this name, from now. */
export const wantRing = (name, now) => ({ name, until: now + RING_WAIT_MS, seen: false })

/**
 * @param {{ name: string, until: number, seen: boolean }} want  `seen` is set once it has been the selection
 * @param {object} s
 * @param {number} s.now
 * @param {boolean} s.editing
 * @param {string|null} s.selected   the selection's name
 * @param {boolean} s.shown          there is something to put the ring round (or it is an empty group)
 * @param {boolean} s.busy           a halo, a ring or a card is open
 * @param {boolean} s.typing         the focus is in something you type in
 * @param {boolean} s.pressing       a finger or a mouse button is down
 * @returns {'open'|'wait'|'drop'}
 */
export function ringDecision(want, s) {
  const mine = s.selected === want.name
  if (mine) want.seen = true
  if (!s.editing || s.now > want.until || s.busy || s.typing || s.pressing) return 'drop'
  if (want.seen && !mine) return 'drop'     // something else was selected since, or it is gone
  return mine && s.shown ? 'open' : 'wait'
}
