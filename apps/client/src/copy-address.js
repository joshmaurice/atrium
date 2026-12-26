// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * copy-address.js — a small button that copies a world's address (halo-small B):
 * beside the address in the top left, and on the This world card.
 *
 * What is copied is the address itself, not the text shown (that is written for
 * people to read: a non-Latin name, not %E6%9D%B1…).
 */

export const COPIED = 'Copied'
export const NOT_COPIED = 'Your browser didn’t allow it'
export const SAID_MS = 2000

/**
 * Put `text` on the clipboard: the browser's own way, and the older one where
 * that is missing (a page not served over https) or refused.
 * @param {string} text
 * @param {{ clipboard?: { writeText(t: string): Promise<void> }|null, older?: (t: string) => boolean }} [how]
 * @returns {Promise<boolean>}
 */
export async function copyText(text, { clipboard = globalThis.navigator?.clipboard, older = copyByField } = {}) {
  if (!text) return false
  try {
    if (clipboard?.writeText) { await clipboard.writeText(text); return true }
  } catch { /* refused: the older way */ }
  try { return older(text) === true } catch { return false }
}

/** The older way: a field out of sight, selected and copied. The focus goes back. */
function copyByField(text) {
  const had = document.activeElement
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')   // no keyboard comes up on a phone
  field.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'
  document.body.append(field)
  field.select()
  try { return document.execCommand('copy') } finally { field.remove(); had?.focus?.({ preventScroll: true }) }
}

/**
 * @param {object} deps
 * @param {() => string|null} deps.address   the whole address, or null when not in a world
 * @param {(text: string) => Promise<boolean>} [deps.copy]
 * @returns {HTMLElement}  the button, and beside it what happened, for a moment
 */
export function createCopyAddress({ address, copy = copyText }) {
  const wrap = document.createElement('span')
  wrap.className = 'copy-address'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'copy-address-btn'
  btn.title = 'Copy this world’s address'
  btn.setAttribute('aria-label', btn.title)
  btn.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5.5" y="5.5" width="8" height="8.5" rx="1.5"/><path d="M10.5 5.5V3.5a1.5 1.5 0 0 0-1.5-1.5H4a1.5 1.5 0 0 0-1.5 1.5V9.5A1.5 1.5 0 0 0 4 11h1.5"/></svg>'
  const said = document.createElement('span')
  said.className = 'copy-address-said'
  said.setAttribute('role', 'status')
  wrap.append(btn, said)
  let timer = 0
  // the button is over the 3D view: a press on it is not a look, a tap in the
  // world or a request for the mouse lock, and the walking keys keep the focus
  for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu']) {
    wrap.addEventListener(type, (e) => e.stopPropagation())
  }
  btn.addEventListener('mousedown', (e) => e.preventDefault())
  btn.addEventListener('click', async () => {
    const text = address()
    if (!text) return
    const ok = await copy(text)
    clearTimeout(timer)
    said.textContent = ok ? COPIED : NOT_COPIED
    timer = setTimeout(() => { said.textContent = '' }, SAID_MS)
  })
  return wrap
}
