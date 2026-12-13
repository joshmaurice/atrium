// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * halo-press.js — the presses that open a halo (devtasks/PREBRIEF-halos-2.md
 * R14, R15, R28). Pure: no DOM, no timers. The page feeds it pointer events
 * and the clock, and does what it answers; it is unit-tested in Node, as
 * `edit-press.js` and `touch-nav.js` are.
 *
 * - R14, the right button: a halo opens on the RELEASE, when the pointer has
 *   travelled less than the click slop since the press (under pointer lock the
 *   movement itself is counted). A right-drag is a look, as before. Not on
 *   `contextmenu`: macOS and Linux fire that on the press, before a drag could
 *   show it was a look.
 * - R15, a long press: a touch on the view held `longMs` without travelling
 *   the touch slop opens a halo; any travel past the slop cancels it (the
 *   press is a look, as before). From `hintMs` a growing ring is shown.
 *   `longMs` is touch-nav's `TAP_MAX_MS` (HL-L18 (a)), so a tap and a long
 *   press never overlap. A press on a handle may open too: a handle doesn't
 *   move before the slop, and the halo is then the selected object's.
 * - R28, the lifting finger: items ignore clicks until the finger that opened
 *   their halo is up, and for `quietMs` after.
 */

export const LONG_PRESS_MS = 500
export const LONG_PRESS_HINT_MS = 200
export const LIFT_QUIET_MS = 350

/**
 * @param {{ touchSlop: () => number, clickSlop: number, longMs?: number, hintMs?: number, quietMs?: number }} opts
 */
export function createHaloPress({ touchSlop, clickSlop, longMs = LONG_PRESS_MS, hintMs = LONG_PRESS_HINT_MS, quietMs = LIFT_QUIET_MS }) {
  let right = null                 // { x, y, locked, moved }
  const touches = new Map()        // id → { x, y, t, handle, hinted }
  let holding = null               // the finger that opened a halo, still down
  let quietUntil = -Infinity

  return {
    // ── R14 ──────────────────────────────────────────────────────────────
    rightDown({ x, y, locked = false }) {
      right = { x, y, locked: !!locked, moved: 0 }
    },
    /** Any pointer movement while the right button is down. */
    rightMove({ dx = 0, dy = 0 }) {
      if (right) right.moved += Math.abs(dx) + Math.abs(dy)
    },
    /** @returns {{ open: { x: number, y: number, locked: boolean } } | null} */
    rightUp({ x, y }) {
      const r = right
      right = null
      if (!r) return null
      const travel = r.locked ? r.moved : Math.hypot(x - r.x, y - r.y)
      if (travel >= clickSlop) return null
      return { open: { x: r.locked ? null : x, y: r.locked ? null : y, locked: r.locked } }
    },

    // ── R15 ──────────────────────────────────────────────────────────────
    /** A touch on the view (or on a handle). Arms a long press. */
    touchDown({ id, x, y, t, handle = false }) {
      touches.set(id, { x, y, t, handle: !!handle, hinted: false })
    },
    /** @returns {'cancel' | null} */
    touchMove({ id, x, y }) {
      const p = touches.get(id)
      if (!p) return null
      if (Math.hypot(x - p.x, y - p.y) >= touchSlop()) { touches.delete(id); return 'cancel' }
      return null
    },
    /**
     * A finger lifted or cancelled.
     * @returns {{ cancelled?: boolean, lifted?: boolean }}
     */
    touchUp({ id, t }) {
      const out = {}
      if (touches.delete(id)) out.cancelled = true
      if (holding === id) { holding = null; quietUntil = t + quietMs; out.lifted = true }
      return out
    },
    /**
     * The clock, for every armed touch.
     * @returns {{ hint: {id:number,x:number,y:number}[], open: {id:number,x:number,y:number,handle:boolean}|null }}
     */
    tick(t) {
      const hint = []
      let open = null
      for (const [id, p] of touches) {
        if (!open && t - p.t >= longMs) {
          open = { id, x: p.x, y: p.y, handle: p.handle }
          holding = id
        } else if (!p.hinted && t - p.t >= hintMs) {
          p.hinted = true
          hint.push({ id, x: p.x, y: p.y })
        }
      }
      // one halo per long press: the other fingers held still are a look's or a
      // pinch's, not a second halo (the fresh check's N-3)
      if (open) touches.clear()
      return { hint, open }
    },
    /** True while a touch is armed (the page keeps its clock running). */
    get armed() { return touches.size > 0 },

    // ── R28 ──────────────────────────────────────────────────────────────
    /** May a halo item take a click now? */
    canClick(t) { return holding === null && t >= quietUntil },

    reset() { right = null; touches.clear(); holding = null; quietUntil = -Infinity },
  }
}
