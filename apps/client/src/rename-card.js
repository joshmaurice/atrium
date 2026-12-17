// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * rename-card.js — Rename…'s own card over the view (object-sections §33), from the
 * card of a ring's name. It took the Edit panel's Name box's place when that panel
 * went out of sight. The name goes out as the box's did: `send` is the page's one
 * way to rename, with its checks and its Undo step.
 */

import { setIfChanged } from './dom-write.js'
import { placeViewCard } from './destination-card.js'

export const RENAME_NO_ANSWER = 'The world did not answer. Look at its name before you try again.'

function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text) e.textContent = text
  return e
}

/** The card's elements, hidden, in `parent`. */
export function renameCardElements(parent) {
  const card = el('form', { id: 'rename-card', class: 'view-card', role: 'dialog', 'aria-labelledby': 'rc-title', hidden: '' })
  const head = el('div', { class: 'dc-head' })
  const close = el('button', { class: 'dc-close', type: 'button', 'aria-label': 'Close', title: 'Close' }, '✕')
  head.append(el('span', { id: 'rc-title', class: 'dc-title' }, 'Rename'), close)
  const name = el('input', { id: 'rc-name', type: 'text', 'aria-label': 'Its name', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' })
  const error = el('div', { class: 'dc-error', role: 'status' })
  const buttons = el('div', { class: 'dc-buttons' })
  const save = el('button', { class: 'primary', type: 'submit' }, 'Rename')
  const cancel = el('button', { type: 'button' }, 'Cancel')
  buttons.append(save, cancel)
  card.append(head, name, error, buttons)
  parent.append(card)
  return { card, close, name, error, save, cancel }
}

/**
 * @param {object} args
 * @param {object} args.elements  `renameCardElements`'s
 * @param {object} args.deps
 * @param {(node: object, name: string) => { seq?: number, error?: string }} args.deps.send
 * @param {() => number} [args.deps.pageScale]
 * @param {() => void} [args.deps.focusBack]   it closed with the focus in it
 * @param {() => void} [args.deps.onResize]    it may be taller or shorter now
 */
export function createRenameCard({ elements: els, deps }) {
  let open = null      // { node, was }: the object, and its name when the box was last filled
  let waiting = null   // the seq of the card's own write
  let held = false     // something else is out: it waits
  let error = ''
  let spot = null

  function render() {
    const to = els.name.value
    setIfChanged(els.error, 'textContent', error)
    setIfChanged(els.save, 'textContent', waiting !== null ? 'Renaming…' : 'Rename')
    setIfChanged(els.save, 'disabled', !open || held || waiting !== null || to === '' || to === open.node.name)
    setIfChanged(els.name, 'readOnly', waiting !== null)   // not disabled: it would lose the focus
  }
  function setError(text) {
    const changed = text !== error
    error = text
    render()
    if (changed && open) deps.onResize?.()
  }

  function show(node) {
    open = { node, was: node.name }
    waiting = null
    held = false
    error = ''
    spot = null
    els.name.value = node.name
    els.card.hidden = false
    render()
    els.name.focus({ preventScroll: true })   // typing is what it is for: a phone's keyboard may come up
    els.name.select?.()
    deps.onResize?.()
  }

  /** Closing forgets the card's wait only: a refusal is then the page's to say. */
  function close() {
    if (!open) return
    open = null
    waiting = null
    const at = els.card.ownerDocument?.activeElement
    const had = !!at && els.card.contains(at)
    if (had) at.blur()
    els.card.hidden = true
    error = ''
    if (had) deps.focusBack?.()
  }

  function save() {
    if (!open || waiting !== null || held) return
    if (els.name.value === open.node.name) { close(); return }   // Enter, with nothing changed
    const r = deps.send(open.node, els.name.value)
    if (r.seq == null) { setError(r.error || 'Not possible just now. Try again in a moment.'); return }
    waiting = r.seq
    setError('')
  }

  /** The server's answer. True if it was this card's, still open: then nothing else need say it. */
  function onAnswer(seq, status, message = '') {
    if (!open || seq !== waiting) return false
    waiting = null
    if (status === 'accepted') close()
    else setError(status === 'rejected' ? `Couldn’t rename: ${message || 'refused'}` : RENAME_NO_ANSWER)
    return true
  }

  /** Once a frame. `node` is what it may be about: the selection, in Edit; else null. */
  function sync(node, { blocked = false } = {}) {
    if (!open) return
    if (node !== open.node) { close(); return }
    const now = node.name
    // another owner renamed it: shown, unless something else is typed there
    const renamed = now !== open.was && waiting === null
    if (renamed && els.name.value === open.was) els.name.value = now
    if (renamed) open.was = now
    if (renamed || blocked !== held) { held = blocked; render() }
  }

  els.card.addEventListener('submit', (e) => { e.preventDefault(); save() })
  els.close.addEventListener('click', () => close())
  els.cancel.addEventListener('click', () => close())
  els.name.addEventListener('input', () => setError(''))
  // Keys are the card's while the focus is in it: Delete must not delete the object
  els.card.addEventListener('keydown', (e) => {
    e.stopPropagation()
    // the box's Enter is ours: a form whose button is dimmed isn't submitted
    if (e.key === 'Enter' && e.target === els.name && !e.isComposing) { e.preventDefault(); save(); return }
    if (e.key === 'Escape') { e.preventDefault(); close() }
  })

  return {
    show, close, sync, onAnswer,
    isOpen: () => !!open,
    get typing() { return !!open && els.card.ownerDocument?.activeElement === els.name },
    place(around) { if (open) spot = placeViewCard(els.card, { ...around, spot, pageScale: deps.pageScale }) },
  }
}
