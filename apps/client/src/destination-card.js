// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * destination-card.js — where a teleporter goes: a small card over the view with
 * your worlds and an address box (object-sections OS-L5). Destination… on a
 * teleporter's ring opens it, and Teleporter… in the planet's Add (§22) opens it for
 * one that isn't there yet, with its own title, words and `send`.
 *
 * The address box is the one value: choosing a world writes its address there, and
 * the list shows the world the box names, if it is one of yours. So what is saved
 * is always what can be read.
 *
 * `destinationCardElements` makes the elements; `createDestinationCard` is the
 * logic, with the elements, the world list and the send handed in, so it is
 * tested without a browser.
 */

import { setIfChanged } from './dom-write.js'
import { numberBoxSpot } from './number-box.js'

export const BAD_DESTINATION = 'That isn’t a world’s address. Use /worlds/name/world, or one that starts with wss://'
export const NO_ANSWER = 'The world did not answer; try again'
const CHANGE_WORDS = { save: 'Save', saving: 'Saving…', refused: 'Couldn’t save', noAnswer: NO_ANSWER }

/**
 * A card over the view (this one, and `add-card.js`'s): at an edge, clear of the
 * page's controls and of the object, as the number box is; never taller than what
 * can be seen (a phone's keyboard), nor than the room above `above`, where a tall
 * one would run under the corner's buttons (a phone on its side, §30).
 * @returns {{ x: number, y: number }} the spot, to hand back next time
 */
export function placeViewCard(card, { view, fixed, object, above = null, spot = null, pageScale }) {
  const k = 1 / (pageScale?.() ?? 1)             // screen px whatever the page zoom
  card.style.transform = k === 1 ? '' : `scale(${k})`
  const room = above ? above.y - view.y : 0
  card.style.maxHeight = `${Math.max(120, (room >= 200 ? Math.min(room, view.h) : view.h) / k - 20)}px`
  const inView = (r) => ({ ...r, x: r.x - view.x, y: r.y - view.y })
  const at = numberBoxSpot({
    view, box: { w: card.offsetWidth * k, h: card.offsetHeight * k },
    fixed: fixed.map(inView), object: object && inView(object), current: spot,
  })
  card.style.left = `${view.x + at.x}px`
  card.style.top = `${view.y + at.y}px`
  return at
}

/** `el('button', { type: 'button' }, 'text')` */
function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text) e.textContent = text
  return e
}

/** The card's elements, hidden, in `parent`. */
export function destinationCardElements(parent) {
  const card = el('form', { id: 'destination-card', class: 'view-card', role: 'dialog', 'aria-labelledby': 'dc-title', novalidate: '', hidden: '' })
  const head = el('div', { class: 'dc-head' })
  const title = el('span', { id: 'dc-title', class: 'dc-title' })
  const close = el('button', { class: 'dc-close', type: 'button', 'aria-label': 'Close', title: 'Close' }, '✕')
  head.append(title, close)
  const now = el('div', { class: 'dc-now' })
  const worldLabel = el('label', { class: 'dc-label', for: 'dc-world' }, 'A world')
  const world = el('select', { id: 'dc-world' })
  const addressLabel = el('label', { class: 'dc-label', for: 'dc-address' }, 'Or its address')
  const address = el('input', {
    id: 'dc-address', type: 'text', inputmode: 'url', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'off',
    autocorrect: 'off', spellcheck: 'false', placeholder: '/worlds/name/world or wss://…',
  })
  const note = el('div', { class: 'dc-note', role: 'status' })   // §22: a new one's, where visitors arrive
  const error = el('div', { class: 'dc-error', role: 'status' })
  const buttons = el('div', { class: 'dc-buttons' })
  const save = el('button', { class: 'primary', type: 'submit' })
  const cancel = el('button', { type: 'button' }, 'Cancel')
  buttons.append(save, cancel)
  card.append(head, now, worldLabel, world, addressLabel, address, note, error, buttons)
  parent.append(card)
  return { card, title, close, now, world, address, note, error, save, cancel }
}

/** The list's options: the placeholder, The commons, then your worlds. Names are text, never markup. */
export function fillWorldList(select, options, { loading = false, manualOnly = false } = {}) {
  const rows = manualOnly
    ? [['', 'This world is on another server: type an address']]
    : [['', loading ? 'Loading your worlds…' : 'Choose a world'], ['/', 'The commons'], ...options.map((o) => [o.value, o.label])]
  select.replaceChildren(...rows.map(([value, label]) => {
    const o = el('option', {}, label)
    o.value = value
    return o
  }))
}

/**
 * @param {object} args
 * @param {object} args.elements   `destinationCardElements`'s
 * @param {object} args.deps
 * @param {() => (Promise<{value: string, label: string}[]>|null)} args.deps.listWorlds
 *   null, at once, for a world on another server (an address only)
 * @param {(select: object, options: object[], how?: object) => void} [args.deps.fillWorlds]
 * @param {(dest: string) => boolean} args.deps.isValidDestination
 * @param {(dest: string) => (string|null)} args.deps.resolveDestination
 * @param {(dest: string) => (string|null)} args.deps.worldKey  the same for one world however it is written
 * @param {(dest: string) => string} args.deps.labelFor    a destination in words
 * @param {() => void} [args.deps.onResize]                the card may be taller or shorter now
 * @param {() => void} [args.deps.focusBack]               it closed with the focus in it
 * @param {() => void} [args.deps.onChange]                a write went out, or was answered
 * @param {(text: string) => void} args.deps.showError     a refusal, once the card has gone
 * @param {() => number} [args.deps.pageScale]
 */
export function createDestinationCard({ elements: els, deps }) {
  const fillWorlds = deps.fillWorlds ?? fillWorldList
  let open = null          // { node, value, send, words, done } while the card shows
  let waiting = null       // the seq of the card's own write
  let blocked = false      // something else is out: Save waits
  let manualOnly = false
  let error = ''
  let note = ''
  let opening = 0          // the world list belongs to the opening that asked for it
  let spot = null
  /** Every write still out, with its node and words: the card may have closed meanwhile. */
  const out = new Map()

  const typed = () => els.address.value.trim()

  function render() {
    setIfChanged(els.now, 'textContent', open?.value ? `Now: ${deps.labelFor(open.value)}` : '')
    setIfChanged(els.error, 'textContent', error)
    if (els.note) setIfChanged(els.note, 'textContent', open ? note : '')
    const words = open?.words ?? CHANGE_WORDS
    setIfChanged(els.save, 'textContent', waiting !== null ? words.saving : words.save)
    setIfChanged(els.save, 'disabled', !open || blocked || waiting !== null || !typed() || typed() === open.value)
    setIfChanged(els.world, 'disabled', manualOnly || waiting !== null)
    setIfChanged(els.address, 'readOnly', waiting !== null)   // not disabled: it would lose the focus
  }

  /** The list shows the world the box names, if it has it. */
  function showWorld() {
    const dest = typed(), at = dest ? deps.worldKey(dest) : null
    const options = [...els.world.options].map((o) => o.value).filter(Boolean)
    els.world.value = options.find((v) => v === dest) ?? options.find((v) => at !== null && deps.worldKey(v) === at) ?? ''
  }

  /**
   * @param {object} o
   * @param {string} o.title
   * @param {object|null} [o.node]   the teleporter; null for one that isn't there yet
   * @param {string|null} [o.value]  where it goes now
   * @param {(dest: string) => (number|null)} o.send  the write's seq, or null when it can't go out now; may throw
   * @param {{ save: string, saving: string, refused: string, noAnswer: string }} [o.words]  the button's, a refusal's, and for no answer
   * @param {(seq: number) => void} [o.done]  the server took it, with the card still open
   */
  function show({ title, node = null, value = null, send, words = CHANGE_WORDS, done }) {
    open = { node, value, send, words, done }
    note = ''
    waiting = null
    blocked = false
    error = ''
    els.title.textContent = title
    els.address.value = value ?? ''
    const mine = ++opening
    const worlds = deps.listWorlds()
    manualOnly = worlds === null
    fillWorlds(els.world, [], { manualOnly, loading: !manualOnly })
    const filled = (options) => {
      if (mine !== opening) return
      fillWorlds(els.world, options ?? [])
      showWorld()
    }
    if (!manualOnly) worlds.then(filled, () => filled([]))
    showWorld()
    render()
    els.card.hidden = false
    spot = null
    // the list, not the box: a focused box raises a phone's keyboard over the view
    ;(manualOnly ? els.close : els.world).focus({ preventScroll: true })
  }

  /** Closing forgets the card's wait only: the answer still comes (`onAnswer`). */
  function close() {
    if (!open) return
    open = null
    waiting = null
    opening += 1
    const at = els.card.ownerDocument?.activeElement
    const had = !!at && els.card.contains(at)
    if (had) at.blur()
    els.card.hidden = true
    error = ''
    render()
    if (had) deps.focusBack?.()
  }

  /** Scroll the card (never the page) so `e` is in it: with a keyboard up it may not all fit. */
  function reveal(e) {
    const c = els.card, end = e.offsetTop + e.offsetHeight + 10
    if (end > c.scrollTop + c.clientHeight) c.scrollTop = end - c.clientHeight
    else if (e.offsetTop < c.scrollTop) c.scrollTop = Math.max(0, e.offsetTop - 10)
  }

  function setError(text) {
    const changed = text !== error
    error = text
    render()
    if (changed) deps.onResize?.()     // a line more or less: still all in sight?
    if (text) reveal(els.error)
  }

  function save() {
    if (!open || waiting !== null || blocked) return null
    const dest = typed()
    if (!dest) return null
    if (dest === open.value) { close(); return null }     // Enter, with nothing changed
    if (!deps.isValidDestination(dest) || !deps.resolveDestination(dest)) { setError(BAD_DESTINATION); return null }
    let seq
    try {
      seq = open.send(dest)
    } catch (err) {
      setError(`${open.words.refused}: ${err?.message ?? err}`)
      return null
    }
    if (seq == null) { setError('Not possible just now. Try again in a moment.'); return null }
    waiting = seq
    out.set(seq, { node: open.node, words: open.words })
    setError('')
    deps.onChange?.()
    return seq
  }

  /** The server's answer. Returns true for a write of this card's, closed since or not. */
  function onAnswer(seq, status, message = null) {
    if (!out.has(seq)) return false
    const { node, words } = out.get(seq)
    out.delete(seq)
    const here = waiting === seq
    if (here) waiting = null
    const done = open?.done
    if (status === 'accepted') { if (here) { close(); done?.(seq) } }
    else if (here) setError(status === 'rejected' ? `${words.refused}: ${message || 'refused'}` : words.noAnswer)
    else if (!node) deps.showError(status === 'rejected' ? `${words.refused}: ${message || 'refused'}` : words.noAnswer)
    else if (status === 'rejected') deps.showError(`Couldn’t change where “${node?.name ?? 'it'}” goes: ${message || 'refused'}`)
    deps.onChange?.()
    return true
  }

  /**
   * What the world holds now, and whether a change can go out. Another owner's
   * change shows in "Now:", and in the box too unless something else is typed there.
   */
  function update({ value, blocked: held = false, note: says = '' }) {
    if (!open) return
    if (says !== note) { note = says; render(); deps.onResize?.() }
    if (value === open.value && held === blocked) return
    if (value !== open.value) {
      const untouched = typed() === (open.value ?? '')
      open.value = value
      if (untouched) { els.address.value = value ?? ''; showWorld() }
    }
    const was = els.now.textContent
    blocked = held
    render()
    if (els.now.textContent !== was) deps.onResize?.()
  }

  els.card.addEventListener('submit', (e) => { e.preventDefault(); save() })
  els.close.addEventListener('click', () => close())
  els.cancel.addEventListener('click', () => close())
  els.world.addEventListener('change', () => {
    if (els.world.value) els.address.value = els.world.value
    showWorld()
    setError('')
  })
  els.address.addEventListener('input', () => { showWorld(); setError('') })
  // Keys are the card's while the focus is in it: Delete on one of its buttons must
  // not delete the teleporter, nor Escape deselect it
  els.card.addEventListener('keydown', (e) => {
    e.stopPropagation()
    // the box's Enter is ours: a form whose Save is dimmed (nothing changed) isn't submitted
    if (e.key === 'Enter' && e.target === els.address && !e.isComposing) { e.preventDefault(); save(); return }
    if (e.key !== 'Escape') return
    e.preventDefault()
    if (waiting === null) close()
  })

  render()
  return {
    open: show, close, save, onAnswer, update,
    isOpen: () => !!open,
    get node() { return open?.node ?? null },
    /** Is it for one that isn't there yet (§22)? */
    get adding() { return !!open && !open.node },
    get waiting() { return waiting !== null },
    /** Is an address being typed? The card keeps still under it. */
    get typing() { return !!open && els.card.ownerDocument?.activeElement === els.address },
    /** Is a write for this teleporter still out? */
    busy: (node) => [...out.values()].some((w) => w.node === node),
    /** The connection ended: no answer will come for what was out. */
    reset() { out.clear(); close() },

    /**
     * At an edge of the view, clear of the page's controls and of the object, as
     * the number box is; never taller than what can be seen (a phone's keyboard).
     */
    place({ view, fixed, object }) {
      if (!open) return
      spot = placeViewCard(els.card, { view, fixed, object, spot, pageScale: deps.pageScale })
      const at = els.card.ownerDocument?.activeElement
      if (at && at !== els.close && els.card.contains(at)) reveal(at)
    },
  }
}
