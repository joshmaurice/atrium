// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * add-card.js — the small card over the view that holds the New model form or the
 * Library's tiles, opened from Add in the planet's halo (object-sections §22).
 *
 * The forms are the page's own (`model-form.js`, `library-grid.js`): their elements
 * are moved out of the Edit panel into this card, once, and each still decides what
 * it shows. The card only gives them a title, a ✕ and a place on the view, and shows
 * while one of them is open (`sync`). The classic page has no card: there they stay
 * in the panel.
 */

import { setIfChanged } from './dom-write.js'
import { placeViewCard } from './destination-card.js'

function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text) e.textContent = text
  return e
}

/** The card's elements, hidden, in `parent`. `behavior-card.js`'s are the same, with its own ids. */
export function addCardElements(parent, { id = 'add-card', titleId = 'ac-title' } = {}) {
  const card = el('div', { id, class: 'view-card', role: 'dialog', 'aria-labelledby': titleId, hidden: '' })
  const head = el('div', { class: 'dc-head' })
  const title = el('span', { id: titleId, class: 'dc-title' })
  const close = el('button', { class: 'dc-close', type: 'button', 'aria-label': 'Close', title: 'Close' }, '✕')
  head.append(title, close)
  const body = el('div', { class: 'ac-body' })
  card.append(head, body)
  parent.append(card)
  return { card, title, close, body }
}

/**
 * @param {object} args
 * @param {object} args.elements  `addCardElements`'s
 * @param {{ [id: string]: { title: string, element: object, isOpen: () => boolean, close: () => void, busy?: () => boolean } }} args.forms
 * @param {object} args.deps
 * @param {() => number} [args.deps.pageScale]
 * @param {() => void} [args.deps.focusBack]  it closed with the focus in it
 * @param {() => void} [args.deps.onOpen]     it shows, and needs a place
 */
export function createAddCard({ elements: els, forms, deps = {} }) {
  let shown = null      // the id of the form it shows
  let spot = null
  for (const f of Object.values(forms)) els.body.append(f.element)

  /** Shows the form that is open, or goes when none is. Cheap: once a frame. */
  function sync() {
    const id = Object.keys(forms).find((k) => forms[k].isOpen()) ?? null
    if (id === shown) return
    shown = id
    if (!id) {
      const at = els.card.ownerDocument?.activeElement
      const had = !!at && els.card.contains(at)
      if (had) at.blur()
      els.card.hidden = true
      if (had) deps.focusBack?.()
      return
    }
    setIfChanged(els.title, 'textContent', forms[id].title)
    els.card.hidden = false
    els.card.scrollTop = 0
    spot = null
    els.close.focus({ preventScroll: true })   // not a text box: it would raise a phone's keyboard
    deps.onOpen?.()
  }

  /** ✕, Escape: not while its own add is out, as Cancel is. */
  function close() {
    const f = shown && forms[shown]
    if (!f || f.busy?.()) return
    f.close()
    sync()
  }

  els.close.addEventListener('click', () => close())
  // Keys are the card's while the focus is in it: Delete must not delete the selection
  els.card.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close() }
  })

  return {
    sync, close,
    isOpen: () => shown !== null,
    get shown() { return shown },
    /** Is something being typed in it? The card keeps still under it. */
    get typing() {
      const at = els.card.ownerDocument?.activeElement
      return shown !== null && !!at && els.card.contains(at) && at.tagName === 'INPUT'
    },
    place(around) { if (shown !== null) spot = placeViewCard(els.card, { ...around, spot, pageScale: deps.pageScale }) },
  }
}
