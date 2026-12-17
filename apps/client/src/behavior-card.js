// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * behavior-card.js — Behaviour's own card over the view (object-sections §30), opened
 * by Add…, Settings… and Import… on an object's ring.
 *
 * What is in it is the page's own: the Behaviour form's section and the importer's
 * panel (`behavior-form.js`, `graph-import-panel.js`) are moved out of the Edit panel,
 * once, and each still writes what it shows. The card gives them a title, a ✕ and a
 * place, and shows ONE of two things at a time: the settings, or the importer. The
 * importer may stay open behind the settings, or with the card closed: what has been
 * mapped isn't lost. The classic page has no card: there both stay in the panel.
 */

import { setIfChanged } from './dom-write.js'
import { placeViewCard } from './destination-card.js'

export const SETTINGS = 'settings'
export const IMPORT = 'import'
const TITLES = { [SETTINGS]: 'Behaviour', [IMPORT]: 'Import a graph' }
/** Fields a keyboard is up for; a tick box or the file button isn't one. */
const NOT_TYPED = new Set(['checkbox', 'file'])

/**
 * @param {object} args
 * @param {{ card: object, title: object, close: object, body: object }} args.elements  `addCardElements`'s
 * @param {object[]} args.section   what it holds, in order
 * @param {{ settings: object, import: object }} args.focus  what has the focus as each opens
 * @param {object} args.deps
 * @param {() => boolean} args.deps.importing   is the importer open (shown here or not)?
 * @param {() => number} [args.deps.pageScale]
 * @param {() => void} [args.deps.focusBack]    it closed with the focus in it
 * @param {() => void} [args.deps.onShow]       it shows something else, and needs a place
 */
export function createBehaviorCard({ elements: els, section, focus, deps }) {
  let open = null       // { node, view, direct }: `direct` came straight to the importer
  let spot = null
  for (const e of section) els.body.append(e)

  function render() {
    els.card.dataset.view = open.view
    setIfChanged(els.title, 'textContent', TITLES[open.view])
  }

  /** @param {object} node  the object it is about: the selection */
  function show(node, view = SETTINGS) {
    const same = open?.node === node
    open = { node, view, direct: view === IMPORT && (!same || open.direct) }
    render()
    els.card.hidden = false
    els.card.scrollTop = 0
    if (!same) spot = null
    focus[view]?.focus({ preventScroll: true })   // not a text box: it would raise a phone's keyboard
    deps.onShow?.()
  }

  function close() {
    if (!open) return
    open = null
    const at = els.card.ownerDocument?.activeElement
    const had = !!at && els.card.contains(at)
    if (had) at.blur()
    els.card.hidden = true
    if (had) deps.focusBack?.()
  }

  /** Cancel in the importer: back to the settings it was opened from, or away with it. */
  function importCancelled() {
    if (open?.view !== IMPORT) return
    if (open.direct) close()
    else show(open.node, SETTINGS)
  }

  /** The graph is saved: the settings show what the object has now. */
  function importSaved() { if (open?.view === IMPORT) show(open.node, SETTINGS) }

  /** Once a frame. `node` is what it may be about: the selection, in Edit; else null. */
  function sync(node) {
    if (!open) return
    if (node !== open.node) close()
    else if (open.view === IMPORT && !deps.importing()) show(open.node, SETTINGS)   // it went by itself
  }

  /** Scroll the card (never the page) so `e` is in it, clear of the title that stays on top. */
  function reveal(e) {
    const c = els.card, end = e.offsetTop + e.offsetHeight + 10, top = e.offsetTop - 44
    if (end > c.scrollTop + c.clientHeight) c.scrollTop = end - c.clientHeight
    else if (top < c.scrollTop) c.scrollTop = Math.max(0, top)
  }

  els.close.addEventListener('click', () => close())
  // Keys are the card's while the focus is in it: Delete must not delete the selection
  els.card.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close() }
  })

  return {
    show, close, sync, reveal, importCancelled, importSaved,
    isOpen: () => !!open,
    /** Is this what it shows now? */
    shows: (view) => open?.view === view,
    /** Is something being typed in it? The card keeps still under it. */
    get typing() {
      const at = els.card.ownerDocument?.activeElement
      return !!open && !!at && els.card.contains(at) && at.tagName === 'INPUT' && !NOT_TYPED.has(at.type)
    },
    place(around) { if (open) spot = placeViewCard(els.card, { ...around, spot, pageScale: deps.pageScale }) },
  }
}
