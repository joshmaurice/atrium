// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * halo-proto.js — the THROWAWAY sketch for devtasks/PREBRIEF-halos.md HL-L1.
 *
 * It runs only when the page address has `?halo-proto`. Without it this module
 * returns at once and the page is exactly as before.
 *
 * With it: the three bars at the top are hidden, and their real controls are
 * MOVED (never rebuilt) into sheets that open from two icons in the bottom-right
 * corner (HL-L2): the gear (your halo, HL-L3) and the ringed planet (the world's
 * halo, HL-L4). Because the elements move with their ids and handlers, everything
 * keeps working: Connect, sign-in, the saved worlds, Edit, Inspect.
 *
 * It is a sketch to try on a phone and a laptop, not the H1 code: no tests, no
 * model/view split (R1), and it polls a few things a real round would be told.
 * Known shortcuts are listed in the brief's §11.
 */

const params = new URLSearchParams(location.search)
if (params.has('halo-proto')) start()

function start() {
  const $ = (id) => document.getElementById(id)
  const viewport = $('viewport')
  if (!viewport) return

  document.body.classList.add('halo-proto')
  injectStyle()

  // ── The corner cluster: chips, then the planet, then the gear (in the corner)
  const cluster = el('div', { id: 'hp-cluster' })
  const notices = el('div', { id: 'hp-notices' })
  const chips = el('div', { id: 'hp-chips' })
  const icons = el('div', { id: 'hp-icons' })
  cluster.append(notices, chips, icons)

  const planetBtn = el('button', { id: 'hp-planet', class: 'hp-icon', title: 'This world', 'aria-label': 'This world', 'aria-expanded': 'false' })
  planetBtn.innerHTML = planetSvg()
  const badge = el('span', { class: 'hp-badge' })
  planetBtn.append(badge)
  const gearBtn = el('button', { id: 'hp-gear', class: 'hp-icon', title: 'You', 'aria-label': 'Your menu', 'aria-expanded': 'false' })
  gearBtn.innerHTML = gearSvg()
  icons.append(planetBtn, gearBtn)

  // The scrim: a tap on the view while a halo is open closes it and does
  // nothing else (R2) — it sits over the canvas, so the click never reaches it.
  const scrim = el('div', { id: 'hp-scrim', hidden: '' })
  const arc = el('div', { id: 'hp-arc', hidden: '', role: 'menu' })
  const sheet = el('div', { id: 'hp-sheet', hidden: '', role: 'dialog' })
  viewport.append(scrim, arc, sheet, cluster)

  // ── The sign-in notice (signin-sync I4): visible without opening anything.
  const authNotice = $('auth-notice')
  if (authNotice) notices.append(authNotice)

  // ── The status: the planet's badge mirrors #statusDot (HL-L4 (a)).
  const statusDot = $('statusDot')
  const syncStatus = () => {
    const state = ['connected', 'connecting', 'error'].find((c) => statusDot?.classList.contains(c)) ?? 'off'
    badge.dataset.state = state
    planetBtn.title = { connected: 'This world (connected)', connecting: 'This world (connecting…)', error: 'This world (connection failed)', off: 'This world (not connected)' }[state]
  }
  if (statusDot) new MutationObserver(syncStatus).observe(statusDot, { attributes: true, attributeFilter: ['class'] })
  syncStatus()

  // ── The sheets' content: the real elements, moved here once.
  const sections = {
    account: section('Account', [$('auth-logged-out'), $('auth-logged-in')]),
    worlds: section('My worlds', [
      $('world-browser'),
      labelled('New world', $('subbar-worlds')),
    ]),
    goto: section('Go to', [
      row('World', $('wsUrl'), $('connectBtn')),
      row('File', $('worldUrl'), $('loadBtn')),
    ]),
    view: section('View', [
      row('Look', $('mode-switcher')),
      note('Mouse lock [M] and first or third person [V] stay on their keys for now.'),
    ]),
    home: section('Home', [note('H1 adds a Home button here: it goes to your home world the way signing in does.')]),
    here: section('This world', [worldInfo()]),
    edit: section('Edit or Inspect', [row('', $('edit-toggle-btn'), $('inspect-toggle-btn')), editNote()]),
    visibility: section('Public and Delete', [note('In this sketch the Public switch and Delete are still in your halo, beside the saved worlds (My worlds), because that row is rebuilt as one piece. H1 moves them here: they act on the world you are in.')]),
  }
  // Every section stays IN the document (hidden when not shown), so any
  // getElementById the app makes later still finds its element.
  const sheetTabs = el('div', { class: 'hp-tabs', role: 'tablist' })
  const sheetBody = el('div', { class: 'hp-body' })
  for (const s of Object.values(sections)) { s.hidden = true; sheetBody.append(s) }
  sheet.append(sheetTabs, sheetBody)
  // The emptied bars stay in the page (app.js still holds them) but are hidden.
  for (const sel of ['.toolbar', '#subbar']) document.querySelector(sel)?.classList.add('hp-hidden')

  const halos = {
    you: { button: gearBtn, items: [
      { id: 'account', icon: '👤', label: 'Account' },
      { id: 'worlds', icon: '🗂️', label: 'My worlds' },
      { id: 'goto', icon: '🧭', label: 'Go to' },
      { id: 'view', icon: '👁️', label: 'View' },
      { id: 'home', icon: '🏠', label: 'Home' },
    ] },
    world: { button: planetBtn, items: [
      { id: 'here', icon: '📍', label: 'This world' },
      { id: 'edit', icon: '✏️', label: 'Edit' },
      { id: 'visibility', icon: '🔓', label: 'Public' },
    ] },
  }

  let open = null        // 'you' | 'world' | null
  let openItem = null    // an item id while its sheet shows

  function close() {
    open = null; openItem = null
    arc.hidden = true; sheet.hidden = true; scrim.hidden = true
    arc.replaceChildren()
    gearBtn.setAttribute('aria-expanded', 'false')
    planetBtn.setAttribute('aria-expanded', 'false')
    gearBtn.classList.remove('hp-on'); planetBtn.classList.remove('hp-on')
    chips.hidden = false
    notices.hidden = false
  }

  function openHalo(which) {
    if (open === which && !openItem) { close(); return }
    close()
    open = which
    if (document.pointerLockElement) document.exitPointerLock()   // R3
    const halo = halos[which]
    halo.button.setAttribute('aria-expanded', 'true')
    halo.button.classList.add('hp-on')
    scrim.hidden = false
    chips.hidden = true
    notices.hidden = true    // back on close: it never needs a halo opened (I4)
    layoutArc(halo)
    arc.hidden = false
    arc.querySelector('button')?.focus({ preventScroll: true })
  }

  /** The arc: items on a quarter circle around the button that opened it, fanning up and left. */
  function layoutArc(halo) {
    arc.replaceChildren()
    const n = halo.items.length
    // 54 px items about 58 px apart along the arc; the gear's arc starts a
    // little above straight left so its first item clears the planet.
    const fromGear = halo.button === gearBtn
    const start = fromGear ? Math.PI * 1.07 : Math.PI
    const span = Math.PI * 1.5 - start
    const radius = Math.max(fromGear ? 150 : 104, (58 * (n - 1)) / (span || 1))
    const b = halo.button.getBoundingClientRect()
    const v = viewport.getBoundingClientRect()
    const cx = b.left + b.width / 2 - v.left
    const cy = b.top + b.height / 2 - v.top
    halo.items.forEach((item, i) => {
      // from straight left (180°) round to straight up (270°)
      const a = start + span * (n === 1 ? 0.5 : i / (n - 1))
      const x = cx + radius * Math.cos(a)
      const y = cy + radius * Math.sin(a)
      const btn = el('button', { class: 'hp-item', role: 'menuitem', title: item.label, 'aria-label': item.label })
      btn.style.left = `${x}px`
      btn.style.top = `${y}px`
      btn.style.transitionDelay = `${i * 25}ms`
      btn.innerHTML = `<span class="hp-glyph">${item.icon}</span><span class="hp-label">${item.label}</span>`
      btn.addEventListener('click', () => openSheet(halo, item.id))
      arc.append(btn)
    })
    requestAnimationFrame(() => arc.classList.add('hp-shown'))
    arc.classList.remove('hp-shown')
  }

  /** An item's sheet, with the halo's items as a small strip of tabs along its top. */
  function openSheet(halo, id) {
    openItem = id
    arc.hidden = true
    const tabs = sheetTabs
    tabs.replaceChildren()
    for (const item of halo.items) {
      const t = el('button', { class: 'hp-tab' + (item.id === id ? ' hp-current' : ''), role: 'tab', title: item.label, 'aria-label': item.label, 'aria-selected': String(item.id === id) })
      t.textContent = item.icon
      t.addEventListener('click', () => openSheet(halo, item.id))
      tabs.append(t)
    }
    const closeBtn = el('button', { class: 'hp-close', title: 'Close', 'aria-label': 'Close' })
    closeBtn.textContent = '✕'
    closeBtn.addEventListener('click', close)
    tabs.append(closeBtn)
    for (const [key, s] of Object.entries(sections)) s.hidden = key !== id
    if (id === 'here') refreshWorldInfo()
    sheet.hidden = false
    sheet.querySelector('input, select, button:not(.hp-tab):not(.hp-close)')?.focus({ preventScroll: true })
  }

  gearBtn.addEventListener('click', () => openHalo('you'))
  planetBtn.addEventListener('click', () => openHalo('world'))
  scrim.addEventListener('click', close)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return
    const btn = halos[open].button
    e.stopImmediatePropagation()       // Escape closes the halo, not the selection
    close()
    btn.focus({ preventScroll: true })
  }, true)
  // A connect or a sign-in from a sheet closes the halo once it starts, so the world is in view.
  $('connectBtn')?.addEventListener('click', () => setTimeout(close, 0))
  $('loadBtn')?.addEventListener('click', () => setTimeout(close, 0))
  $('edit-toggle-btn')?.addEventListener('click', () => setTimeout(close, 0))
  $('inspect-toggle-btn')?.addEventListener('click', () => setTimeout(close, 0))
  addEventListener('resize', () => { if (open && !openItem) layoutArc(halos[open]) })

  // ── The chips: Undo and Redo while Edit is on (HL-L7 (a)), the clipboard while it holds something.
  const undoChip = chip('↶', 'Undo', () => $('ep-undo')?.click())
  const redoChip = chip('↷', 'Redo', () => $('ep-redo')?.click())
  const clipChip = chip('📋', 'Clipboard', () => {
    const paste = $('ep-paste')
    if (paste && !paste.disabled) { paste.click(); return }
    flash(clipChip, 'Turn on Edit in a world you can edit to paste this.')
  })
  clipChip.classList.add('hp-clip')
  // A visible way out of Edit and Inspect: on a phone there's no Escape key,
  // and the toggles are inside the world halo (found at DEV, 2026-12-10).
  const doneChip = chip('✓', 'Done editing', () => {
    const editOn = !!editPanel && getComputedStyle(editPanel).display !== 'none'
    ;(editOn ? $('edit-toggle-btn') : $('inspect-toggle-btn'))?.click()
  })
  doneChip.classList.add('hp-done')
  doneChip.querySelector('.hp-chip-text').textContent = 'Done'
  chips.append(clipChip, redoChip, undoChip, doneChip)

  const editPanel = $('edit-panel')
  const inspectPanel = $('inspect-panel')
  function syncChips() {
    const editOn = !!editPanel && getComputedStyle(editPanel).display !== 'none'
    const inspectOn = !!inspectPanel && getComputedStyle(inspectPanel).display !== 'none'
    doneChip.hidden = !(editOn || inspectOn)
    doneChip.title = editOn ? 'Done editing: close the Edit panel' : 'Done inspecting: close the Inspect panel'
    doneChip.setAttribute('aria-label', editOn ? 'Done editing' : 'Done inspecting')
    for (const [chipEl, src] of [[undoChip, $('ep-undo')], [redoChip, $('ep-redo')]]) {
      chipEl.hidden = !editOn
      if (src) { chipEl.disabled = src.disabled; chipEl.title = src.title }
    }
    const name = typeof window.__atriumClipboardName === 'function' ? window.__atriumClipboardName() : null
    clipChip.hidden = !name
    if (name) {
      clipChip.querySelector('.hp-chip-text').textContent = name
      clipChip.title = `Holding “${name}”. Tap to paste it in front of you.`
    }
  }
  setInterval(syncChips, 300)     // sketch only: a real round is told when these change
  syncChips()

  // ── helpers ───────────────────────────────────────────────────────────────
  function worldInfo() {
    const box = el('div', { class: 'hp-info' })
    box.innerHTML = '<div class="hp-row"><span>Name</span><b id="hp-world-name"></b></div><div class="hp-row"><span>Address</span><code id="hp-world-addr"></code></div>'
    return box
  }
  function refreshWorldInfo() {
    const name = $('hud-world')?.textContent?.replace(/^World:\s*/, '') || '—'
    const connected = badge.dataset.state === 'connected'
    $('hp-world-name').textContent = connected ? name : 'Not in a world'
    $('hp-world-addr').textContent = connected ? ($('wsUrl')?.value || '—') : '—'
  }
  function editNote() {
    return note('Edit shows when you can edit this world, Inspect when you can only look. The Edit panel itself is unchanged in this round (it becomes object halos in H2).')
  }
  function chip(glyph, label, onClick) {
    const c = el('button', { class: 'hp-chip', 'aria-label': label, hidden: '' })
    c.innerHTML = `<span>${glyph}</span><span class="hp-chip-text"></span>`
    c.addEventListener('click', onClick)
    return c
  }
  function flash(anchor, text) {
    let tip = cluster.querySelector('.hp-tip')
    if (!tip) { tip = el('div', { class: 'hp-tip' }); notices.append(tip) }
    tip.textContent = text
    clearTimeout(flash.t)
    flash.t = setTimeout(() => tip.remove(), 2500)
  }
  function section(title, children) {
    const s = el('div', { class: 'hp-section' })
    const h = el('div', { class: 'hp-title' })
    h.textContent = title
    s.append(h, ...children.filter(Boolean))
    return s
  }
  function row(label, ...controls) {
    const r = el('div', { class: 'hp-row' })
    const l = el('span')
    l.textContent = label
    r.append(l, ...controls.filter(Boolean))
    return r
  }
  function labelled(label, child) {
    if (!child) return null
    const wrap = el('div', { class: 'hp-block' })
    const l = el('div', { class: 'hp-sub' })
    l.textContent = label
    wrap.append(l, child)
    return wrap
  }
  function note(text) {
    const n = el('div', { class: 'hp-note' })
    n.textContent = text
    return n
  }
  function el(tag, attrs = {}) {
    const e = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    return e
  }
}

function gearSvg() {
  let teeth = ''
  for (let i = 0; i < 8; i++) teeth += `<rect x="10.6" y="1.2" width="2.8" height="5" rx="0.8" transform="rotate(${i * 45} 12 12)"/>`
  return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="#cbd5e1">${teeth}<circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="3" fill="#1e1e1e"/></svg>`
}

function planetSvg() {
  return `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
  <defs>
    <radialGradient id="hpOcean" cx="0.38" cy="0.35" r="0.75">
      <stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#1d4ed8"/>
    </radialGradient>
    <clipPath id="hpGlobe"><circle cx="16" cy="16" r="9"/></clipPath>
    <clipPath id="hpFront"><rect x="0" y="16" width="32" height="16"/></clipPath>
  </defs>
  <g transform="rotate(-20 16 16)">
    <ellipse cx="16" cy="16" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" opacity="0.85"/>
    <circle cx="16" cy="16" r="9" fill="url(#hpOcean)"/>
    <g clip-path="url(#hpGlobe)" fill="#22c55e">
      <path d="M9 11c2-2 5-2 6 0s-1 3-3 3-2 2-4 1-1-3 1-4z"/>
      <path d="M17 17c2-1 5 0 6 2s-1 4-3 4-2-1-3-2-2-3 0-4z"/>
      <path d="M18 9c1-1 3 0 3 1s-2 1-3 1-1-1 0-2z"/>
    </g>
    <ellipse cx="16" cy="16" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" clip-path="url(#hpFront)"/>
  </g>
</svg>`
}

function injectStyle() {
  const css = `
  body.halo-proto .hp-hidden { display: none !important; }
  .hp-section[hidden] { display: none; }
  #hp-cluster {
    position: absolute; right: 14px; bottom: calc(14px + env(safe-area-inset-bottom, 0px));
    display: flex; flex-direction: column; align-items: flex-end; gap: 8px; z-index: 12;
    pointer-events: none;
  }
  #hp-cluster > * { pointer-events: auto; }
  /* Clear of the touch stick and First person at the bottom left (touch-nav):
     the notice and the chips stay in the right-hand column. */
  #hp-notices { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; max-width: min(460px, calc(100vw - 170px)); }
  #hp-notices #auth-notice { max-width: none; }
  #hp-notices:empty, #hp-notices[hidden] { display: none; }
  .hp-tip { font-size: 12px; color: #e2e8f0; background: rgba(15,23,42,0.92); border: 1px solid #475569; border-radius: 6px; padding: 4px 8px; }
  #hp-chips { display: flex; flex-direction: column; gap: 8px; align-items: flex-end; margin-right: 5px; }
  #hp-chips[hidden] { display: none; }
  .hp-chip {
    display: inline-flex; align-items: center; gap: 5px; height: 36px; padding: 0 12px;
    border-radius: 18px; background: rgba(15,23,42,0.82); border: 1px solid #475569;
    color: #e2e8f0; font-size: 15px;
  }
  .hp-chip[hidden] { display: none; }
  .hp-chip.hp-done { height: 42px; padding: 0 14px; border-radius: 21px; border-color: #7c3aed; background: rgba(46,16,101,0.9); font-size: 15px; }
  .hp-chip:not(.hp-clip):not(.hp-done) { width: 42px; height: 42px; padding: 0; justify-content: center; border-radius: 50%; font-size: 18px; }
  .hp-chip:disabled { opacity: 0.45; }
  .hp-chip .hp-chip-text { font-size: 12px; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hp-chip .hp-chip-text:empty { display: none; }
  #hp-icons { display: flex; gap: 10px; }
  .hp-icon {
    position: relative; width: 52px; height: 52px; padding: 0; border-radius: 50%;
    display: grid; place-items: center;
    background: rgba(15,23,42,0.82); border: 1px solid #475569;
    box-shadow: 0 2px 10px rgba(0,0,0,0.45); touch-action: manipulation;
  }
  .hp-icon.hp-on { border-color: #a78bfa; box-shadow: 0 0 0 3px rgba(167,139,250,0.35); }
  .hp-badge { position: absolute; right: 4px; bottom: 4px; width: 11px; height: 11px; border-radius: 50%; border: 2px solid #0f172a; background: #888; }
  .hp-badge[data-state="connected"] { background: #5cb85c; }
  .hp-badge[data-state="connecting"] { background: #f0ad4e; }
  .hp-badge[data-state="error"] { background: #d9534f; }
  #hp-scrim { position: absolute; inset: 0; z-index: 11; background: rgba(0,0,0,0.18); }
  #hp-scrim[hidden], #hp-arc[hidden], #hp-sheet[hidden] { display: none; }
  #hp-arc { position: absolute; inset: 0; z-index: 12; pointer-events: none; }
  .hp-item {
    position: absolute; width: 54px; height: 54px; margin: -27px 0 0 -27px; padding: 0;
    border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
    background: rgba(30,27,46,0.94); border: 1px solid #7c3aed; color: #e2e8f0;
    pointer-events: auto; touch-action: manipulation;
    transform: scale(0.4); opacity: 0; transition: transform 140ms ease-out, opacity 140ms ease-out;
  }
  #hp-arc.hp-shown .hp-item { transform: scale(1); opacity: 1; }
  .hp-item .hp-glyph { font-size: 20px; line-height: 1; }
  .hp-item .hp-label { font-size: 9px; color: #cbd5e1; max-width: 54px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #hp-sheet {
    position: absolute; z-index: 12; right: 12px; bottom: calc(80px + env(safe-area-inset-bottom, 0px));
    width: min(360px, calc(100% - 24px)); max-height: calc(100% - 100px); overflow-y: auto; overscroll-behavior: contain;
    background: rgba(10,10,14,0.94); border: 1px solid #444; border-radius: 10px; padding: 8px 10px 10px; font-size: 12px;
  }
  .hp-tabs { display: flex; gap: 4px; align-items: center; margin-bottom: 8px; position: sticky; top: -8px; background: rgba(10,10,14,0.98); padding: 4px 0; }
  .hp-tab { width: 34px; height: 30px; padding: 0; font-size: 15px; border-radius: 6px; }
  .hp-tab.hp-current { border-color: #a78bfa; background: #2e1065; }
  .hp-close { margin-left: auto; width: 30px; height: 30px; padding: 0; }
  .hp-title { color: #a78bfa; font-weight: 600; font-size: 13px; margin-bottom: 8px; }
  .hp-sub { color: #94a3b8; font-size: 11px; margin: 10px 0 4px; }
  .hp-row { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; }
  .hp-row > span:first-child { width: 52px; color: #94a3b8; flex-shrink: 0; }
  .hp-row > span:first-child:empty { display: none; }
  .hp-note { color: #94a3b8; font-size: 11px; margin: 6px 0; line-height: 1.45; }
  .hp-info code { font-size: 11px; overflow-wrap: anywhere; color: #cbd5e1; }
  #hp-sheet input[type="text"], #hp-sheet input[type="password"], #hp-sheet select {
    flex: 1 1 140px; min-width: 0; background: #111; border: 1px solid #333; border-radius: 4px;
    color: #e2e8f0; padding: 7px 9px; font-size: 14px;
  }
  #hp-sheet input:focus, #hp-sheet select:focus { outline: none; border-color: #a78bfa; }
  #hp-sheet button { padding: 7px 12px; font-size: 13px; }
  #hp-sheet #auth-logged-out, #hp-sheet #auth-logged-in, #hp-sheet #subbar-worlds .wb-create { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  #hp-sheet #auth-logged-in[style*="none"] , #hp-sheet #auth-logged-out[style*="none"] { display: none !important; }
  #hp-sheet #subbar-worlds { display: block; }
  #hp-sheet #subbar-worlds[style*="none"] { display: none !important; }
  #hp-sheet #subbar-worlds .wb-header { display: none; }
  #hp-sheet #world-browser { display: block; max-height: none; background: none; border: none; padding: 0; }
  #hp-sheet #world-browser[style*="none"] { display: none !important; }
  #hp-sheet .wb-note { padding: 0 0 6px; }
  /* The Edit and Inspect panels reach the bottom of the view when tall (seen in
     landscape on a phone), so with the sketch they stop short of the corner. */
  body.halo-proto #edit-panel, body.halo-proto #inspect-panel { max-height: calc(100% - 230px); }
  /* Wide screens (desktop, a phone on its side): the chips go in a row beside the
     icons, clear of the touch stick and First person at the bottom left. */
  @media (min-width: 600px) {
    #hp-cluster { flex-direction: row; align-items: flex-end; gap: 10px; }
    #hp-chips { flex-direction: row-reverse; align-items: center; margin: 0 0 5px 0; }   /* Undo, Redo, clipboard, left to right */
    #hp-notices { position: absolute; right: 0; bottom: 64px; }
    body.halo-proto #edit-panel, body.halo-proto #inspect-panel { max-height: calc(100% - 90px); }
  }
  #hp-sheet #auth-error { max-width: none; width: 100%; }
  `
  const style = document.createElement('style')
  style.id = 'halo-proto-style'
  style.textContent = css
  document.head.append(style)
}
