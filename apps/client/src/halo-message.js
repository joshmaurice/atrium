// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * halo-message.js — why something from a ring didn't happen (object-sections,
 * Duet's S-2). The Edit panel's error line is out of sight while a ring is in
 * use, so the reason shows here, over everything, for a few seconds. It takes no
 * taps. `note`: something to know, not a refusal. `keep`: it stays its few seconds
 * whatever is done next (Duet's N-5), unless something else has to be said. The text can hold names from a
 * world: it is text, never markup.
 */

export const HALO_MESSAGE_MS = 6000

/**
 * @param {object} deps
 * @param {HTMLElement} deps.parent
 * @param {() => {x: number, y: number, w: number, h: number}} deps.view  what can be seen, in window px
 * @param {() => number} deps.pageScale
 */
export function createHaloMessage({ parent, view, pageScale }) {
  const el = document.createElement('div')
  el.id = 'halo-message'
  el.setAttribute('role', 'status')   // in the page before it has text, so it is read out
  parent.append(el)
  let timer = 0, kept = false
  const gone = () => { clearTimeout(timer); kept = false; el.textContent = '' }
  return {
    show(text, { note = false, keep = false } = {}) {
      clearTimeout(timer)
      kept = keep
      el.classList.toggle('halo-note-message', note)
      const v = view(), k = 1 / pageScale()
      el.style.left = `${v.x + v.w / 2}px`
      el.style.top = `${v.y + 12 * k}px`
      el.style.maxWidth = `${Math.min(420, v.w / k - 24)}px`
      el.style.transform = `translateX(-50%) scale(${k})`
      el.textContent = text
      timer = setTimeout(gone, HALO_MESSAGE_MS)
    },
    clear() { if (!kept) gone() },
  }
}
