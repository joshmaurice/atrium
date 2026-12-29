// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * large-view.js — something in the world shown large over it, in this page only
 * (devtasks/PREBRIEF-pictures-notes.md §3.4, P5). Nothing is sent, so anyone can open it,
 * from anywhere, whether or not the owner is there.
 *
 * It closes with ✕, a tap outside, Escape, or the browser's Back (a phone's own way out:
 * without that, Back would leave Atrium). A note's words scroll, and can be selected and
 * copied; they are written with `textContent` only.
 */

/**
 * @param {object} deps
 * @param {HTMLElement} deps.parent
 * @param {{ createObjectURL: Function, revokeObjectURL: Function }} [deps.urls]
 * @param {Window} [deps.win]
 */
export function createLargeView({ parent, urls = globalThis.URL, win = globalThis.window }) {
  const doc = parent.ownerDocument
  const make = (tag, id, props = {}) => Object.assign(doc.createElement(tag), { id }, props)
  const root = make('div', 'large-view', { hidden: true, tabIndex: -1 })
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  const image = make('img', 'large-view-image', { hidden: true, draggable: false })
  const words = make('div', 'large-view-text', { hidden: true, tabIndex: 0, dir: 'auto' })
  words.setAttribute('role', 'document')
  words.setAttribute('aria-label', 'The words of the note')
  const said = make('div', 'large-view-said')
  said.setAttribute('role', 'status')
  const caption = make('div', 'large-view-name')
  const x = make('button', 'large-view-close', { type: 'button', title: 'Close', textContent: '✕' })
  x.setAttribute('aria-label', 'Close')
  root.append(image, words, said, caption, x)
  parent.append(root)

  let showing = null      // { url, controller } of what is open
  let before = null       // what had the focus
  let entry = false       // our step in the browser's history is there
  let leaving = false     // we asked the browser to take it back, and it hasn't yet

  const pushEntry = () => { win.history.pushState({ ...(win.history.state ?? {}), atriumLargeView: true }, ''); entry = true }

  function shut() {
    if (!showing) return
    showing.controller.abort()
    if (showing.url) urls.revokeObjectURL(showing.url)
    showing = null
    image.removeAttribute('src')
    words.textContent = ''
    root.hidden = true
    if (before?.isConnected) before.focus?.({ preventScroll: true })
    before = null
  }

  /** ✕, a tap outside, Escape, or the app: our step in the history goes too. */
  function close() {
    if (!showing) return
    shut()
    if (entry) { entry = false; leaving = true; win.history.back() }
  }

  /**
   * What is shown is `text`, or the picture `load` brings.
   * @param {{ name: string, text?: string, load?: (signal: AbortSignal) => Promise<{ ok: true, bytes: Uint8Array, mimeType: string }|{ ok: false, message: string }> }} what
   */
  async function open({ name, text = null, load }) {
    if (showing) shut()
    else if (!leaving && !entry) pushEntry()
    const mine = showing = { url: null, controller: new AbortController() }
    before = doc.activeElement
    image.hidden = true
    words.hidden = text === null
    words.textContent = text ?? ''
    said.textContent = text === null ? 'Loading…' : ''
    caption.textContent = text === null ? name : `A note in this world: ${name}`   // so that its words aren't taken for the page's own
    root.setAttribute('aria-label', name)
    root.hidden = false
    ;(text === null ? x : words).focus({ preventScroll: true })   // the words: so that the keys scroll them
    words.scrollTop = 0
    if (text !== null) return
    let got
    try { got = await load(mine.controller.signal) } catch { got = { ok: false, message: '' } }
    if (showing !== mine) return
    if (!got.ok) { said.textContent = `This picture couldn’t be loaded${got.message ? `: ${got.message}` : ''}.`; return }
    mine.url = urls.createObjectURL(new Blob([got.bytes], { type: got.mimeType }))
    image.onload = () => { if (showing === mine) { said.textContent = ''; image.hidden = false } }
    image.onerror = () => { if (showing === mine) said.textContent = 'This picture couldn’t be shown.' }
    image.alt = name
    image.src = mine.url
  }

  // the page was loaded again with something open: that step goes, or the next Back would seem to do nothing
  if (win.history.state?.atriumLargeView) { leaving = true; win.history.back() }

  win.addEventListener('popstate', () => {
    if (leaving) {   // our own step back has arrived
      leaving = false
      if (showing) pushEntry()   // another was opened meanwhile
      return
    }
    entry = false
    shut()
  })
  // before anything else on the page hears it: this is on top
  win.addEventListener('keydown', (e) => {
    if (!showing) return
    if (e.key?.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey) && !words.hidden) {   // the note, not the page
      e.preventDefault()
      e.stopImmediatePropagation()
      win.getSelection?.()?.selectAllChildren(words)
    } else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close() }
    else if (e.key === 'Tab') {   // ✕, and a note's words
      e.preventDefault()
      ;(doc.activeElement === x && !words.hidden ? words : x).focus({ preventScroll: true })
    } else e.stopImmediatePropagation()   // Delete, Ctrl+C and the rest are not the world's; the browser still scrolls and copies
  }, true)
  // What is over the world is this view's alone: the viewport's own handlers would look,
  // select, or take the mouse lock.
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'wheel', 'contextmenu']) root.addEventListener(type, (e) => e.stopPropagation(), { passive: true })
  // a selection that began in the words and ended beside them is no tap outside
  let from = null
  root.addEventListener('pointerdown', (e) => { from = e.target })
  root.addEventListener('click', (e) => {
    e.stopPropagation()
    const within = from === words
    from = null
    if (e.target !== image && e.target !== caption && e.target !== words && (!within || e.target === x)) close()
  })

  return { open, close, get isOpen() { return showing !== null } }
}
