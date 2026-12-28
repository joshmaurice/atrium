// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * halo-view.js — the main halo and the world halo on a flat screen
 * (devtasks/PREBRIEF-halos.md, halos-1). What each halo holds comes from
 * `halo-model.js`; this module lays it out and puts the page's EXISTING
 * controls where the halos show them.
 *
 * - R6, moved, not rebuilt: every control keeps its element, its id, its
 *   handlers and its enable rules. The app goes on writing to them exactly as
 *   before; only where they are shown changes.
 * - Everything moved stays IN the document (a closed sheet's sections are
 *   hidden, never detached), so any `getElementById` the app makes later still
 *   finds its element.
 * - HL-L2 (a): the gear (your halo) and the ringed planet (the world's halo) sit
 *   in the bottom-right corner on every screen. HL-L5 (a): an item opens a sheet
 *   beside the corner. The icon again, with a sheet open, goes back to the
 *   arc; on the arc it closes (the operator at DEV, 2026-12-11: the halo
 *   itself is how you reach the other items, so the sheet has no tabs).
 * - R2: one halo open at a time; Escape, the icon again, ✕ or a tap on the view
 *   closes it, and that tap does nothing else (the scrim takes it).
 * - R3: opening a halo leaves pointer lock.
 * - R9–R11: the sign-in notice, the clipboard chip, and Undo, Redo and Done stay
 *   on screen without opening anything. The notice hides while a halo is open
 *   (it covered the world halo on desktop, §11) and comes back on close.
 *
 * The app calls `refresh()` whenever something a halo shows may have changed
 * (the connection, the sign-in, Edit or Inspect, the saved worlds, the
 * clipboard). It is cheap and writes only what changed.
 */
import { youItems, worldItems, chipsFor, hintsFor, connectionOf, planetTitle, arcLayout, itemLabel, itemsKey, isGroupItem } from './halo-model.js'
import { groupMark } from './object-halo.js'
import { setIfChanged } from './dom-write.js'
import { createCopyAddress } from './copy-address.js'

/**
 * @param {object} deps
 * @param {HTMLElement} deps.viewport
 * @param {() => import('./halo-model.js').HaloState} deps.getState
 * @param {() => void} deps.onHome        Home's verb
 * @param {() => void} deps.onCommons     Commons' verb
 * @param {(kind: 'edit'|'inspect') => void} deps.onDone   leave Edit or Inspect
 * @param {() => boolean} deps.canPaste   Paste would run now
 * @param {() => void} deps.onPaste       run Paste (the panel's own handler)
 * @param {(id: string) => HTMLElement|null} [deps.byId]
 */
export function createHaloView(deps) {
  const { viewport, getState, onHome, onCommons, onDone, canPaste, onPaste, onOpenSheet, onRename, onOpen, onClose, onArcDrawn, onGroupItem, onOpenOver } = deps
  const $ = deps.byId ?? ((id) => document.getElementById(id))

  // ── The corner: notices, chips, then the planet and the gear ─────────────
  const cluster = el('div', { id: 'halo-cluster' })
  const notices = el('div', { id: 'halo-notices' })
  const chips = el('div', { id: 'halo-chips' })
  const icons = el('div', { id: 'halo-icons' })
  cluster.append(notices, chips, icons)

  const planetBtn = el('button', { id: 'halo-planet', class: 'halo-icon', type: 'button', 'aria-label': 'This world', 'aria-expanded': 'false' })
  planetBtn.innerHTML = planetSvg()
  const badge = el('span', { class: 'halo-badge', 'data-state': 'off' })
  planetBtn.append(badge)
  const gearBtn = el('button', { id: 'halo-gear', class: 'halo-icon', type: 'button', title: 'You', 'aria-label': 'Your menu', 'aria-expanded': 'false' })
  gearBtn.innerHTML = figureSvg()   // halos-2 HL-L3: the figure in a ring (the id keeps its H1 name)
  // halo-small D — in an empty home world, a bubble over each icon; a tap on one opens its halo
  const hints = el('div', { id: 'halo-hints', hidden: '' })
  const hintYou = el('button', { id: 'halo-hint-you', class: 'halo-hint', type: 'button', hidden: '' })
  const hintWorld = el('button', { id: 'halo-hint-world', class: 'halo-hint', type: 'button', hidden: '' })
  hintYou.addEventListener('click', () => openHalo('you'))
  hintWorld.addEventListener('click', () => openHalo('world'))
  hints.append(hintYou, hintWorld)
  icons.append(planetBtn, gearBtn, hints)

  const scrim = el('div', { id: 'halo-scrim', hidden: '' })
  const arc = el('div', { id: 'halo-arc', hidden: '', role: 'group' })
  const sheet = el('div', { id: 'halo-sheet', hidden: '', role: 'region' })
  const head = el('div', { class: 'halo-head' })
  const closeX = el('button', { class: 'halo-close', type: 'button', title: 'Close', 'aria-label': 'Close' }, '✕')
  closeX.addEventListener('click', () => close({ focusIcon: true }))
  head.append(closeX)
  const body = el('div', { class: 'halo-body' })
  sheet.setAttribute('tabindex', '-1')
  sheet.append(head, body)
  viewport.append(scrim, arc, sheet, cluster)
  // The fresh check's M1 — a click on the halos is theirs alone. They live
  // inside #viewport, whose click asks for the pointer lock when mouse lock is
  // on ([M]): without this, opening a halo took the lock at once, and so did
  // the scrim's closing tap and Done.
  for (const layer of [scrim, arc, sheet, cluster]) layer.addEventListener('click', (e) => e.stopPropagation())

  // R9 — the sign-in notice (signin-sync I4), visible without opening anything.
  const authNotice = $('auth-notice')
  if (authNotice) notices.append(authNotice)

  // ── The sheets: the page's own controls, moved here once ─────────────────
  // small-fixes' Public switch and Delete go to the world halo; the app's
  // `renderWorldList` draws them into this element instead of the row.
  const worldActionsEl = el('div', { id: 'wb-world-actions', class: 'wb-item wb-row' })
  const hereBox = el('div', { class: 'halo-info' })
  const hereName = el('b', { id: 'halo-world-name' })
  const hereAddr = el('code', { id: 'halo-world-address' })
  const hereState = el('span', { id: 'halo-world-state' })
  const hereCopy = createCopyAddress({ address: () => { const s = getState(); return connectionOf(s) === 'connected' ? s.worldUrl ?? null : null } })
  hereBox.append(row('Name', hereName), row('Address', hereAddr, hereCopy), row('State', hereState))
  // The operator at DEV — the owner of a saved world renames it here: the name
  // inside the world (the HUD's, every visitor's) and its name in My worlds.
  const renameInput = el('input', { id: 'halo-rename-input', type: 'text', maxlength: '100', placeholder: 'New name', 'aria-label': 'New name for this world' })
  const renameBtn = el('button', { id: 'halo-rename-btn', type: 'button' }, 'Rename')
  const renameMsg = el('div', { id: 'halo-rename-msg', class: 'halo-note', role: 'status' })
  const renameBox = el('div', { id: 'halo-rename', hidden: '' })
  renameBox.append(row('Rename', renameInput, renameBtn), renameMsg)
  hereBox.append(renameBox)
  let renaming = false
  async function rename() {
    if (renaming || !onRename) return
    renaming = true
    renameBtn.disabled = true
    renameMsg.textContent = 'Renaming…'
    let answer
    try {
      answer = await onRename(renameInput.value)
    } catch (error) {
      answer = { ok: false, message: String(error?.message ?? error) }
    }
    renaming = false
    renameBtn.disabled = false
    renameMsg.textContent = answer?.ok ? 'Renamed.' : (answer?.message || 'Couldn’t rename the world')
    refresh()
  }
  renameBtn.addEventListener('click', rename)
  renameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); rename() } })

  // Every element is looked up BEFORE any is moved: a section isn't in the
  // document until the end, and `getElementById` can't find an element inside
  // one (the visibility note sits inside #world-browser, which My worlds takes).
  const E = Object.fromEntries([
    'auth-logged-out', 'auth-logged-in', 'world-browser', 'subbar-worlds', 'wsUrl', 'connectBtn', 'disconnectBtn',
    'worldUrl', 'loadBtn', 'mode-switcher', 'edit-toggle-btn', 'inspect-toggle-btn', 'wb-visibility-note',
  ].map((id) => [id, $(id)]))
  const sections = {
    account: section('Account', [E['auth-logged-out'], E['auth-logged-in']]),
    worlds: section('My worlds', [E['world-browser'], sub('New world', E['subbar-worlds'])]),
    goto: section('Go to', [
      row('World', E.wsUrl),
      indented(E.connectBtn, E.disconnectBtn),
      row('File', E.worldUrl, E.loadBtn),
    ]),
    view: section('View', [
      row('Look', E['mode-switcher']),
      note('Mouse lock [M] and first or third person [V] stay on their keys.'),
    ]),
    here: section('This world', [hereBox]),
    visibility: section('Public and Delete', [E['wb-visibility-note'], worldActionsEl]),
  }
  for (const s of Object.values(sections)) { s.hidden = true; body.append(s) }
  // The Edit and Inspect toggles: the world halo's Edit (or Inspect) item
  // presses them, in one tap (the operator at DEV). They stay in the document,
  // hidden, so app.js goes on showing, hiding and marking them as before (R6).
  const toggles = el('div', { id: 'halo-toggles', hidden: '' })
  toggles.append(...[E['edit-toggle-btn'], E['inspect-toggle-btn']].filter(Boolean))
  body.append(toggles)
  // The saved worlds' one error line goes with whichever of its two sheets is
  // open (opening a world, creating one; the switch, Delete), and otherwise
  // sits beside the icons: the fresh check's S1, a failed open (or Home)
  // writes it after the halo has closed. The sign-in notice likewise shows
  // inside the Account sheet while that is open (its N8), else beside the icons.
  const wbError = $('wb-error')
  const homeOf = new Map([[wbError, notices], [authNotice, notices]])
  const visitorsFor = { worlds: [wbError], visibility: [wbError], account: [authNotice] }
  function sendHome() {
    for (const [elx, home] of homeOf) if (elx && elx.parentElement !== home) home.prepend(elx)
  }
  sendHome()
  // The outside review's M3 — signin-sync I4: a notice that arrives while a
  // halo is open somewhere it can't be read (any sheet but Account's, or the
  // arc) closes the halo, so it is read at once. In the Account sheet it shows
  // in place (a failed Logout's notice, say).
  if (authNotice && typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      if (!open || !(authNotice.textContent || '').trim()) return
      if (openItem === 'account' && sections.account.contains(authNotice)) return
      close()
    }).observe(authNotice, { childList: true, characterData: true, subtree: true })
  }

  // ── The chips (R10, R11, and Done) ────────────────────────────────────────
  const clipChip = el('button', { id: 'halo-clip', class: 'halo-chip', type: 'button', hidden: '' })
  const clipText = el('span', { class: 'halo-chip-text' })
  clipChip.append(el('span', { 'aria-hidden': 'true' }, '📋'), clipText)
  const undoBtn = $('ep-undo')
  const redoBtn = $('ep-redo')
  for (const [b, glyph, label] of [[undoBtn, '↶', 'Undo'], [redoBtn, '↷', 'Redo']]) {
    if (!b) continue
    b.classList.add('halo-chip', 'halo-round')
    b.textContent = glyph
    b.setAttribute('aria-label', label)
    b.hidden = true
  }
  const doneChip = el('button', { id: 'halo-done', class: 'halo-chip halo-done', type: 'button', hidden: '' })
  doneChip.append(el('span', { 'aria-hidden': 'true' }, '✓'), el('span', {}, 'Done'))
  // Narrow screens: a column up the right side (clear of the touch stick and
  // First person); CSS turns it into a row beside the icons on wide screens.
  chips.append(...[clipChip, redoBtn, undoBtn, doneChip].filter(Boolean))

  let open = null         // 'you' | 'world' | null
  let openItem = null     // the item whose sheet shows
  let lastState = null
  let arcKey = ''         // the drawn arc's items: it is redrawn only when they change

  function itemsOf(which, s) { return which === 'you' ? youItems(s) : worldItems(s) }
  function buttonOf(which) { return which === 'you' ? gearBtn : planetBtn }

  function close({ focusIcon = false } = {}) {
    const was = open
    if (was) onClose?.()   // object-sections §22 — what is open over the arc goes with it
    // N1 — focus inside what is about to hide goes back to the icon
    const focusInside = arc.contains(document.activeElement) || sheet.contains(document.activeElement)
    open = null; openItem = null; arcKey = ''
    arc.hidden = true; sheet.hidden = true; scrim.hidden = true
    arc.replaceChildren()
    for (const b of [gearBtn, planetBtn]) { b.setAttribute('aria-expanded', 'false'); b.classList.remove('halo-on', 'halo-under') }
    chips.hidden = false
    notices.hidden = false
    showHints()
    sendHome()
    if ((focusIcon || focusInside) && was) buttonOf(was).focus({ preventScroll: true })
  }

  function openHalo(which) {
    if (open === which) {
      if (openItem) { backToArc(); return }   // the icon again, from a sheet: back to the halo
      close({ focusIcon: true }); return      // and on the halo itself, it closes (R2)
    }
    close()
    onOpen?.()   // object-sections §35 — nothing else stays over the view
    open = which
    if (document.pointerLockElement) document.exitPointerLock()   // R3
    const btn = buttonOf(which)
    btn.setAttribute('aria-expanded', 'true')
    btn.classList.add('halo-on')
    buttonOf(which === 'you' ? 'world' : 'you').classList.add('halo-under')   // as an item's neighbours do while its own halo is open
    scrim.hidden = false
    chips.hidden = true
    notices.hidden = true
    showHints()
    drawArc()
    arc.hidden = false
    arc.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
  }

  /** From a sheet back to its halo's arc. */
  function backToArc() {
    openItem = null
    sheet.hidden = true
    sendHome()
    drawArc()
    arc.hidden = false
    arc.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
  }

  /** What the arc shows, as one string: a refresh redraws it only when this changes. */
  const keyOf = (items) => `${itemsKey(items)}${items.map((i) => i.label).join('|')}`   // groups' items too (§22)

  function drawArc() {
    const s = getState()
    const items = itemsOf(open, s)
    arcKey = keyOf(items)
    const btn = buttonOf(open)
    const { radius: r0, angles } = arcLayout(items.length, { fromGear: open === 'you' })
    const radius = r0 * scaleK()   // S4 — in screen px at any page zoom
    const b = btn.getBoundingClientRect()
    const v = viewport.getBoundingClientRect()
    const cx = b.left + b.width / 2 - v.left
    const cy = b.top + b.height / 2 - v.top
    arc.replaceChildren()
    arc.classList.remove('halo-shown')
    items.forEach((item, i) => {
      const x = cx + radius * Math.cos(angles[i])
      const y = cy + radius * Math.sin(angles[i])
      const it = el('button', { class: 'halo-item', type: 'button', 'data-id': item.id, title: item.title, 'aria-label': item.label })
      it.style.left = `${x}px`
      it.style.top = `${y}px`
      it.style.transitionDelay = `${i * 25}ms`
      // halos-2 R20 — a dot on the rim of an item that opens something
      // object-sections §22 — a group's mark, as on an object's ring (halo-groups HG4)
      if (isGroupItem(item)) { it.classList.add('halo-group'); it.append(groupMark()) }
      it.append(el('span', { class: 'halo-glyph', 'aria-hidden': 'true' }), el('span', { class: 'halo-opens', 'aria-hidden': 'true' }), el('span', { class: 'halo-label' }))
      updateItem(it, item)
      // the item is looked up again on the click: the button may have been
      // updated in place since it was drawn
      it.addEventListener('click', () => {
        const now = itemsOf(open, getState()).find((x) => x.id === item.id)
        if (now) choose(now, it)
      })
      arc.append(it)
    })
    onArcDrawn?.(arc)   // §22 — a group's ring open over the arc finds its item again
    requestAnimationFrame(() => arc.classList.add('halo-shown'))
  }

  /** One arc button brought up to date with its item, in place. */
  function updateItem(b, item) {
    setIfChanged(b, 'title', item.title)
    setAttrIfChanged(b, 'aria-label', isGroupItem(item) ? `${item.label}, ${item.items.length} items` : itemLabel(item))
    setIfChanged(b, 'disabled', !item.enabled)
    setIfChanged(b.querySelector('.halo-glyph'), 'textContent', item.icon)
    if (isGroupItem(item)) onGroupItem?.(b, item)
    // halos-2 R20 — "…" after an item that opens something; R27 — what its own halo shows
    setIfChanged(b.lastChild, 'textContent', itemLabel(item))
    setAttrIfChanged(b, 'data-label', item.label)
    setAttrIfChanged(b, 'data-kind', item.kind)
    b.classList.toggle('halo-sheet-item', item.kind === 'sheet')
    // a mode item (Edit, Inspect) shows whether its mode is on
    if ('pressed' in item) setAttrIfChanged(b, 'aria-pressed', String(!!item.pressed))
    b.classList.toggle('halo-pressed', !!item.pressed)
  }

  function choose(item, button) {
    if (!item.enabled) return
    // §22 — a group's ring, or a list, opens over the arc
    if (isGroupItem(item) || item.choose) { onOpenOver?.(button, item); return }
    if (item.kind === 'run') {
      close()
      if (item.id === 'home') onHome()
      if (item.id === 'commons') onCommons()
      // one tap for Edit or Inspect: the item presses the page's own toggle
      // (its handler, its rules); the same item, or Done, turns it off
      if (item.id === 'edit') (item.label === 'Inspect' ? E['inspect-toggle-btn'] : E['edit-toggle-btn'])?.click()
      return
    }
    openSheet(item.id)
  }

  function openSheet(id) {
    const s = getState()
    const items = itemsOf(open, s).filter((i) => i.kind === 'sheet')
    if (!items.some((i) => i.id === id)) { close(); return }
    openItem = id
    arc.hidden = true
    for (const [key, sec] of Object.entries(sections)) sec.hidden = key !== id
    sendHome()
    for (const v of visitorsFor[id] ?? []) if (v) sections[id].querySelector('.halo-title').after(v)
    sheet.setAttribute('aria-label', items.find((i) => i.id === id)?.label ?? 'Halo')
    sheet.hidden = false
    layout()
    refreshSheet(s)
    // R5 — focus moves into the sheet itself: not into a text field, which
    // would pop a phone's keyboard up over the view
    sheet.focus({ preventScroll: true })
    if (id === 'here') {   // the rename box starts from the name the world has now
      renameInput.value = s.worldName || ''
      renameMsg.textContent = ''
    }
    // the operator at DEV — the app may bring a sheet's content up to date
    // (My worlds and Public and Delete fetch the saved worlds again)
    onOpenSheet?.(id)
  }

  function refreshSheet(s) {
    if (openItem === 'here') {
      const connected = connectionOf(s) === 'connected'
      setIfChanged(hereName, 'textContent', connected ? (s.worldName || '—') : 'Not in a world')
      setIfChanged(hereAddr, 'textContent', connected ? (s.worldAddress || '—') : '—')
      setIfChanged(hereCopy, 'hidden', !(connected && s.worldUrl))
      setIfChanged(hereState, 'textContent', { off: 'Not connected', connecting: 'Connecting…', connected: 'Connected', error: 'The connection failed' }[connectionOf(s)])
      setIfChanged(renameBox, 'hidden', !(connected && s.inOwnWorld && onRename))
    }
  }

  /** The bubbles: only while no halo is open. */
  function showHints(s = lastState) {
    const h = open || !s ? { you: null, world: null } : hintsFor(s)
    for (const [b, text] of [[hintYou, h.you], [hintWorld, h.world]]) {
      setIfChanged(b, 'hidden', !text)
      if (text) setIfChanged(b, 'textContent', text)
    }
    setIfChanged(hints, 'hidden', !h.you && !h.world)
  }

  /** Everything a halo shows, brought up to date (cheap; writes only changes). */
  function refresh() {
    const s = getState()
    lastState = s
    setIfChanged(badge.dataset, 'state', connectionOf(s))
    setIfChanged(planetBtn, 'title', planetTitle(s))
    setAttrIfChanged(planetBtn, 'aria-label', planetTitle(s))   // the outside review's S6: the name a screen reader says
    setIfChanged(gearBtn, 'title', s.signedIn ? `You (${s.userLabel || 'signed in'})` : 'You (not signed in)')

    showHints(s)
    const c = chipsFor(s)
    if (undoBtn) setIfChanged(undoBtn, 'hidden', !c.undo)
    if (redoBtn) setIfChanged(redoBtn, 'hidden', !c.redo)
    setIfChanged(doneChip, 'hidden', !c.done)
    if (c.done) {
      const label = c.done === 'edit' ? 'Done editing' : 'Done inspecting'
      setIfChanged(doneChip, 'title', label)
      setAttrIfChanged(doneChip, 'aria-label', label)
    }
    setIfChanged(clipChip, 'hidden', !c.clipboard)
    if (c.clipboard) {
      setIfChanged(clipText, 'textContent', c.clipboard)
      const label = canPaste() ? `Paste “${c.clipboard}” in front of you` : `Holding “${c.clipboard}”`
      setIfChanged(clipChip, 'title', label)
      setAttrIfChanged(clipChip, 'aria-label', label)
    }

    if (open) {
      if (openItem) {
        // a sheet whose item is gone (signed out on My worlds, say) closes
        const sheetItems = itemsOf(open, s).filter((i) => i.kind === 'sheet')
        if (!sheetItems.some((i) => i.id === openItem)) close()
        else {
          refreshSheet(s)
        }
      } else {
        const items = itemsOf(open, s)
        if (keyOf(items) !== arcKey) {
          // the app refreshes often (every edit tick). Same items in the same
          // order: update the buttons in place, so a press on one is never
          // lost to a rebuild under it (the outside review's S2). Only a
          // change in which items there are redraws the arc.
          const ids = [...arc.children].map((b) => b.dataset.id)
          if (ids.length === items.length && items.every((it, i) => it.id === ids[i])) {
            items.forEach((it, i) => updateItem(arc.children[i], it))
            arcKey = keyOf(items)
          } else {
            const focused = arc.contains(document.activeElement) ? document.activeElement.dataset.id : null
            drawArc()
            if (focused) arc.querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true })
          }
        }
      }
    }
  }

  // ── Events ────────────────────────────────────────────────────────────────
  gearBtn.addEventListener('click', () => openHalo('you'))
  planetBtn.addEventListener('click', () => openHalo('world'))
  scrim.addEventListener('click', () => close())
  // R2 — Escape closes an open halo and nothing else (not the selection's "up").
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return
    e.stopImmediatePropagation()
    e.preventDefault()
    close({ focusIcon: true })
  }, true)
  // A control that takes you somewhere closes the halo once pressed, so the
  // world is in view: Connect (with an address in the box) goes there, even
  // from a connected world. Disconnect is its own button and leaves the Go to
  // sheet open for the next address (the operator at DEV).
  E.connectBtn?.addEventListener('click', () => {
    if (E.wsUrl && !E.wsUrl.value.trim()) return
    queueMicrotask(() => close())
  })
  E.loadBtn?.addEventListener('click', () => queueMicrotask(() => close()))
  sections.worlds.addEventListener('change', (e) => {
    if (e.target?.id === 'wb-select') queueMicrotask(() => close())
  })
  doneChip.addEventListener('click', () => {
    const c = chipsFor(getState())
    if (c.done) onDone(c.done)
  })
  let tip = null
  clipChip.addEventListener('click', () => {
    if (canPaste()) { onPaste(); return }
    if (!tip) tip = el('div', { class: 'halo-tip', role: 'status' })
    // N3 — in Edit, Paste's own title says why it can't run now
    const s = getState()
    const why = s.editOn || s.editAllowed ? 'Paste can’t run right now. Try again in a moment.' : 'Go to a world you can change to paste this.'
    tip.textContent = why
    notices.append(tip)
    clearTimeout(clipChip._t)
    clipChip._t = setTimeout(() => tip.remove(), 2500)
  })
  // ── S4: screen px at any page zoom, and the room the corner takes ─────────
  // In Chrome's "desktop site" mode the page is laid out about 980 px wide and
  // zoomed out (visualViewport.scale about 0.4), which drew the icons and items
  // about 21 screen px across. As touch-nav does for the stick (N-8), the
  // corner, the arc's items and the sheet are scaled by 1 / scale and placed
  // in screen px. The corner's actual size is published as --halo-reserve-w
  // and --halo-reserve-h, which the Edit and Inspect panels and the hint lines
  // keep clear of (S2, S3).
  function scaleK() { return 1 / (window.visualViewport?.scale || 1) }
  function layout() {
    const k = scaleK()
    const t = k === 1 ? '' : `scale(${k})`
    cluster.style.right = `${14 * k}px`
    cluster.style.bottom = `calc(${14 * k}px + env(safe-area-inset-bottom, 0px))`
    cluster.style.transformOrigin = 'right bottom'
    cluster.style.transform = t
    arc.style.setProperty('--halo-k', String(k))
    const vw = (window.visualViewport?.width ?? innerWidth) / k     // screen px
    const vh = (window.visualViewport?.height ?? innerHeight) / k
    sheet.style.right = `${12 * k}px`
    sheet.style.bottom = `calc(${80 * k}px + env(safe-area-inset-bottom, 0px))`
    sheet.style.transformOrigin = 'right bottom'
    sheet.style.transform = t
    sheet.style.width = `${Math.max(200, Math.min(360, vw - 24))}px`
    sheet.style.maxHeight = `${Math.max(160, vh - 100)}px`
    reserve()
  }
  function reserve() {
    const r = cluster.getBoundingClientRect()
    const v = viewport.getBoundingClientRect()
    if (!r.width || !v.width) return
    const root = document.documentElement.style
    const w = `${Math.ceil(v.right - r.left + 8)}px`
    const h = `${Math.ceil(v.bottom - r.top + 8)}px`
    if (root.getPropertyValue('--halo-reserve-w') !== w) root.setProperty('--halo-reserve-w', w)
    if (root.getPropertyValue('--halo-reserve-h') !== h) root.setProperty('--halo-reserve-h', h)
  }
  // the chips, the notice and the error line change the corner's size
  if (typeof ResizeObserver === 'function') new ResizeObserver(reserve).observe(cluster)
  const onResize = () => { layout(); if (open && !openItem) drawArc() }
  addEventListener('resize', onResize)
  window.visualViewport?.addEventListener('resize', onResize)

  layout()
  refresh()
  return {
    refresh,
    close,
    worldActionsEl,
    isOpen: () => open !== null,
    /** The open halo's items as they are now (object-sections §22). */
    items: () => (open && !openItem ? itemsOf(open, getState()) : []),
    /** The open halo's icon, its middle in window px: a group's ring fans away from it. */
    centre() {
      if (!open) return null
      const r = buttonOf(open).getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    },
    get state() { return lastState },
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  function section(title, children) {
    const s = el('div', { class: 'halo-section' })
    s.append(el('div', { class: 'halo-title' }, title), ...children.filter(Boolean))
    return s
  }
  function row(label, ...controls) {
    const r = el('div', { class: 'halo-row' })
    r.append(el('span', {}, label), ...controls.filter(Boolean))
    return r
  }
  function indented(...controls) {
    const r = el('div', { class: 'halo-row halo-indent' })
    r.append(...controls.filter(Boolean))
    return r
  }
  function sub(label, child) {
    if (!child) return null
    const w = el('div', {})
    w.append(el('div', { class: 'halo-sub' }, label), child)
    return w
  }
  function note(text) { return el('div', { class: 'halo-note' }, text) }
}

function setAttrIfChanged(e, name, value) {
  if (e.getAttribute(name) !== value) e.setAttribute(name, value)
}

function el(tag, attrs = {}, text) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text !== undefined) e.textContent = text
  return e
}

/** halos-2 HL-L3 — a small human figure inside a tilted ring, the planet's pair. */
function figureSvg() {
  return `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
  <defs><clipPath id="haloFigureFront"><rect x="0" y="17" width="32" height="15"/></clipPath></defs>
  <g transform="rotate(-20 16 17)">
    <ellipse cx="16" cy="17" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" opacity="0.85"/>
  </g>
  <circle cx="16" cy="8.2" r="4" fill="#c4b5fd"/>
  <path d="M9.2 26.5c0-6 3-10.2 6.8-10.2s6.8 4.2 6.8 10.2c0 1-0.8 1.5-1.8 1.5H11c-1 0-1.8-0.5-1.8-1.5z" fill="#c4b5fd"/>
  <g transform="rotate(-20 16 17)">
    <ellipse cx="16" cy="17" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" clip-path="url(#haloFigureFront)"/>
  </g>
</svg>`
}

/** HL-L4 — the operator's little blue and green planet with a ring around it. */
function planetSvg() {
  return `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
  <defs>
    <radialGradient id="haloOcean" cx="0.38" cy="0.35" r="0.75">
      <stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#1d4ed8"/>
    </radialGradient>
    <clipPath id="haloGlobe"><circle cx="16" cy="16" r="9"/></clipPath>
    <clipPath id="haloFront"><rect x="0" y="16" width="32" height="16"/></clipPath>
  </defs>
  <g transform="rotate(-20 16 16)">
    <ellipse cx="16" cy="16" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" opacity="0.85"/>
    <circle cx="16" cy="16" r="9" fill="url(#haloOcean)"/>
    <g clip-path="url(#haloGlobe)" fill="#22c55e">
      <path d="M9 11c2-2 5-2 6 0s-1 3-3 3-2 2-4 1-1-3 1-4z"/>
      <path d="M17 17c2-1 5 0 6 2s-1 4-3 4-2-1-3-2-2-3 0-4z"/>
      <path d="M18 9c1-1 3 0 3 1s-2 1-3 1-1-1 0-2z"/>
    </g>
    <ellipse cx="16" cy="16" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" clip-path="url(#haloFront)"/>
  </g>
</svg>`
}
