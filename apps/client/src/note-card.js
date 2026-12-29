// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * note-card.js — where a note's words are typed (devtasks/PREBRIEF-pictures-notes.md N2, N4):
 * a card over the view with a box for the words, the size of the letters, and how much room
 * is left. Note in the planet's Add opens it for a new one, a text file chosen on the Upload
 * card opens it with the file's words, and Edit note on a note's ring opens it for that one.
 *
 * What is typed isn't lost: a card that closes any way but Cancel, or its Add going through,
 * keeps the words, and they are there when it opens again (until the page is reloaded).
 * Nothing is cut off: past the limit the card says by how much, and Add waits.
 */

import { setIfChanged } from './dom-write.js'
import { placeViewCard, NO_ANSWER } from './destination-card.js'
import { cleanText, sameWords, NOTE_TEXT_MAX, NOTE_LETTERS } from './note.js'

const CHANGE_WORDS = { save: 'Save', saving: 'Saving…', refused: 'Couldn’t save', noAnswer: NO_ANSWER }
/** The sizes' buttons: their names, and what each is for. */
const LETTERS_SAY = {
  normal: ['Normal', 'Letters to read from close by'],
  large: ['Large', 'Letters to read from further away, as on a sign'],
  huge: ['Huge', 'A few words on a card of the usual size'],
  giant: ['Giant', 'A letter or two on a card of the usual size: make the card bigger for more'],
}
export const DRAFT_BACK = 'These are the words you hadn’t finished with.'
export const DRAFT_MAYBE = 'These may have been added before the connection was lost. Look for the note first.'

/** How much room is left, in words. */
export function roomLeft(length) {
  const over = length - NOTE_TEXT_MAX
  const n = Math.abs(over).toLocaleString('en-US')
  return over > 0 ? `${n} character${over === 1 ? '' : 's'} too many` : `${n} character${over === -1 ? '' : 's'} left`
}

function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text) e.textContent = text
  return e
}

/** The card's elements, hidden, in `parent`. */
export function noteCardElements(parent) {
  const card = el('form', { id: 'note-card', class: 'view-card', role: 'dialog', 'aria-labelledby': 'nc-title', novalidate: '', hidden: '' })
  const head = el('div', { class: 'dc-head' })
  const title = el('span', { id: 'nc-title', class: 'dc-title' })
  const close = el('button', { class: 'dc-close', type: 'button', 'aria-label': 'Close', title: 'Close' }, '✕')
  head.append(title, close)
  const says = el('div', { class: 'dc-now', role: 'status' })
  const text = el('textarea', { id: 'nc-text', 'aria-label': 'The words on the note', placeholder: 'Type or paste your words here', rows: '6', dir: 'auto', 'aria-describedby': 'nc-room' })
  const row = el('div', { class: 'nc-row' })
  const letters = el('div', { class: 'nc-letters', role: 'group', 'aria-label': 'Size of the letters' })
  const sizes = Object.fromEntries(NOTE_LETTERS.map((size) => [size, el('button', { type: 'button', title: LETTERS_SAY[size][1] }, LETTERS_SAY[size][0])]))
  letters.append(el('span', { class: 'dc-label' }, 'Letters'), ...Object.values(sizes))
  const room = el('div', { id: 'nc-room', class: 'nc-room' })
  row.append(letters, room)
  const error = el('div', { class: 'dc-error', role: 'status' })
  const buttons = el('div', { class: 'dc-buttons' })
  const save = el('button', { class: 'primary', type: 'submit' })
  const cancel = el('button', { type: 'button' }, 'Cancel')
  buttons.append(save, cancel)
  card.append(head, says, text, row, error, buttons)
  parent.append(card)
  return { card, title, close, says, text, sizes, room, error, save, cancel }
}

/**
 * @param {object} args
 * @param {object} args.elements   `noteCardElements`'s
 * @param {object} args.deps
 * @param {() => void} [args.deps.onResize]       the card may be taller or shorter now
 * @param {() => void} [args.deps.focusBack]      it closed with the focus in it
 * @param {() => void} [args.deps.onChange]       a write went out, or was answered
 * @param {(text: string) => void} args.deps.showError   a refusal, once the card has gone
 * @param {() => number} [args.deps.pageScale]
 */
export function createNoteCard({ elements: els, deps }) {
  let open = null          // { key, node, value, send, words, done, hint } while the card shows
  let letters = 'normal'
  let waiting = null       // the seq of the card's own write
  let blocked = false
  let error = ''
  let says = ''
  let spot = null
  /**
   * Words not finished with: key → { text, letters, hint, landed? }. `landed`: they went out and
   * no answer came; it says whether the world has them (null: can't tell).
   */
  const drafts = new Map()
  /** Every write still out: the card may have closed meanwhile. */
  const out = new Map()

  const typed = () => ({ text: cleanText(els.text.value).trimEnd(), letters })
  const START = { text: '', letters: 'normal' }
  /** Is there something here that closing would lose? The size of the letters alone isn't, on a new one. */
  const unsaved = () => !!open && !sameWords(typed(), open.value ?? { ...START, letters })

  function render() {
    const now = typed(), words = open?.words ?? CHANGE_WORDS
    const long = now.text.length > NOTE_TEXT_MAX
    setIfChanged(els.says, 'textContent', says)
    setIfChanged(els.error, 'textContent', error)
    setIfChanged(els.room, 'textContent', roomLeft(now.text.length))
    els.room.classList.toggle('nc-over', long)
    for (const [size, button] of Object.entries(els.sizes)) {
      button.setAttribute('aria-pressed', String(letters === size))
      setIfChanged(button, 'disabled', waiting !== null)
    }
    setIfChanged(els.save, 'textContent', waiting !== null ? words.saving : words.save)
    setIfChanged(els.save, 'disabled', !open || blocked || waiting !== null || long || now.text.trim() === '' || sameWords(now, open.value))
    setIfChanged(els.text, 'readOnly', waiting !== null)   // not disabled: it would lose the focus
  }

  function keep() {
    if (!open) return
    const now = typed(), was = drafts.get(open.key)
    if (unsaved()) drafts.set(open.key, { ...now, hint: open.hint, landed: was && sameWords(now, was) ? was.landed : null })
    else drafts.delete(open.key)
  }

  /** The keys of the new notes not finished with, oldest first: `new`, `new#2`, … */
  const slots = (key) => [...drafts.keys()].filter((k) => k === key || (typeof k === 'string' && k.startsWith(`${key}#`)))
  function freeSlot(key) {
    let n = 1
    while (drafts.has(n === 1 ? key : `${key}#${n}`)) n += 1
    return n === 1 ? key : `${key}#${n}`
  }

  /** No answer will come for this write: its words, if they are kept, say so when they are back. */
  function unanswered(was) {
    const draft = drafts.get(was.key)
    if (draft && was.landed && sameWords({ text: draft.text, letters: draft.letters }, was.sent)) draft.landed = was.landed
  }

  /**
   * @param {object} o
   * @param {string} o.key           what the words belong to: a draft is kept under it
   * @param {string} o.title
   * @param {object|null} [o.node]   the note; null for one that isn't there yet
   * @param {{ text: string, letters: string }|null} [o.value]  what it says now
   * @param {{ text: string, hint: string }|null} [o.file]      words from a file, for a new one, and its name
   * @param {(words: { text: string, letters: string }, hint: string|null) => (number|null)} o.send
   *   the write's seq, or null when it can't go out now; may throw. `{ seq, landed }` for a new
   *   note: `landed()` says later whether the world has it (null: can't tell)
   * @param {{ save: string, saving: string, refused: string, noAnswer: string }} [o.words]
   * @param {(seq: number) => void} [o.done]  the server took it, with the card still open
   */
  function show({ key, title, node = null, value = null, file = null, send, words = CHANGE_WORDS, done }) {
    if (open) close()
    // what did arrive, though the connection went before the answer came, isn't offered again
    for (const k of slots(key)) {
      const { text, letters: size, landed } = drafts.get(k)
      if (landed?.() === true || sameWords({ text, letters: size }, value)) drafts.delete(k)
    }
    // a file's words are a new note's; words typed for another are not lost to them, nor they to those
    const at = file ? freeSlot(key) : slots(key)[0] ?? key
    const draft = file ? null : drafts.get(at) ?? null
    open = { key: at, node, value, send, words, done, hint: file?.hint ?? draft?.hint ?? null }
    waiting = null
    blocked = false
    error = ''
    says = !draft ? '' : draft.landed && draft.landed() === null ? DRAFT_MAYBE : DRAFT_BACK
    els.title.textContent = title
    els.text.value = file?.text ?? draft?.text ?? value?.text ?? ''
    letters = draft?.letters ?? value?.letters ?? 'normal'
    keep()
    els.card.hidden = false
    els.card.scrollTop = 0
    render()
    spot = null
    els.text.focus({ preventScroll: true })   // typing is what it is for: a phone's keyboard may come up
    const end = node || draft ? els.text.value.length : 0
    els.text.setSelectionRange?.(end, end)
    els.text.scrollTop = 0
    deps.onResize?.()
  }

  /** The words are kept; so is a write that is out (`onAnswer`). */
  function close() {
    if (!open) return
    keep()
    open = null
    waiting = null
    error = ''
    const at = els.card.ownerDocument?.activeElement
    const had = !!at && els.card.contains(at)
    if (had) at.blur()
    els.card.hidden = true
    if (had) deps.focusBack?.()
  }
  function cancel() {
    if (!open || waiting !== null) return
    const { key } = open
    close()
    drafts.delete(key)
  }

  function setError(text) {
    const changed = text !== error
    error = text
    render()
    if (changed) deps.onResize?.()
    if (text) els.error.scrollIntoView?.({ block: 'nearest' })
  }

  function save() {
    if (!open || els.save.disabled) return null
    const words = typed()
    let sent
    try { sent = open.send(words, open.hint) } catch (err) {
      setError(`${open.words.refused}: ${err?.message ?? err}`)
      return null
    }
    const seq = sent?.seq ?? sent
    if (seq == null) { setError('Not possible just now. Try again in a moment.'); return null }
    waiting = seq
    out.set(seq, { key: open.key, sent: words, words: open.words, landed: sent?.landed ?? null })
    setError('')
    deps.onChange?.()
    return seq
  }

  /** The server's answer. True for a write of this card's, closed since or not. */
  function onAnswer(seq, status, message = null) {
    const was = out.get(seq)
    if (!was) return false
    out.delete(seq)
    if (status === 'unknown') unanswered(was)
    const here = waiting === seq
    if (here) waiting = null
    const text = status === 'rejected' ? `${was.words.refused}: ${message || 'refused'}` : was.words.noAnswer
    if (status === 'accepted') {
      const done = here ? open.done : null
      if (here) close()
      const draft = drafts.get(was.key)
      if (draft && sameWords({ text: draft.text, letters: draft.letters }, was.sent)) drafts.delete(was.key)
      done?.(seq)
    } else if (here) setError(text)
    else deps.showError(`${text}${/[.!?]$/.test(text) ? '' : '.'} Your words are kept: open the note’s card again.`)
    deps.onChange?.()
    return true
  }

  /** What the world holds now, and whether a change can go out. Another owner's change shows, unless you have typed. */
  function update({ value, blocked: held = false }) {
    if (!open) return
    const changed = !sameWords(value ?? null, open.value ?? null)
    if (!changed && held === blocked) return
    const untouched = !unsaved()
    blocked = held
    if (changed) {
      open.value = value
      if (untouched && value && waiting === null) { els.text.value = value.text; letters = value.letters }
    }
    render()
  }

  function changed() {
    says = ''
    keep()
    setError('')
  }
  els.card.addEventListener('submit', (e) => { e.preventDefault(); save() })
  els.close.addEventListener('click', () => { if (waiting === null) close() })
  els.cancel.addEventListener('click', () => cancel())
  els.text.addEventListener('input', changed)
  for (const [size, button] of Object.entries(els.sizes)) {
    button.addEventListener('click', () => { letters = size; changed() })
  }
  // Keys are the card's while the focus is in it: Delete must not delete the note, nor Ctrl+Z undo a move
  els.card.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); save(); return }
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); if (waiting === null) close() }
  })

  return {
    show, close, cancel, save, onAnswer, update,
    isOpen: () => !!open,
    get node() { return open?.node ?? null },
    /** Is it for one that isn't there yet? */
    get adding() { return !!open && !open.node },
    get waiting() { return waiting !== null },
    get unsaved() { return unsaved() },
    /** Is something being typed? The card keeps still under it. */
    get typing() { return !!open && els.card.ownerDocument?.activeElement === els.text },
    hasDraft: (key) => drafts.has(key),
    /** The connection ended: no answer will come. What was typed is kept. */
    reset() {
      close()
      for (const was of out.values()) unanswered(was)
      out.clear()
    },
    /** Its note has gone from the world. True when there were words in it: they are a new note's now. */
    gone() {
      if (!open) return false
      const { key } = open
      close()
      const draft = drafts.get(key)
      if (!draft) return false
      drafts.delete(key)
      drafts.set(freeSlot('new'), { ...draft, landed: null })
      return true
    },
    place(around) { if (open) spot = placeViewCard(els.card, { ...around, spot, pageScale: deps.pageScale }) },
  }
}
