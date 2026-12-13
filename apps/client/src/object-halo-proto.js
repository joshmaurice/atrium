// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * object-halo-proto.js — THROWAWAY sketch for halos-2 (devtasks/PREBRIEF-halos-2.md
 * HL-L0/HL-L1 again). On only with `?halo-proto` in the page address; without it
 * nothing here runs and the page is unchanged.
 *
 * What it tries, for the operator to feel on a phone and a laptop:
 * - right-click (on release, under the click slop; a right-drag still looks) and
 *   a long press (500 ms, cancelled by 10 px of travel) open an object's halo;
 * - the ring sits around the object on screen, never under a tappable minimum
 *   (HL-L13), clamped onto the screen, and follows the object while open;
 * - Go near, shown when the object is out of reach or looks small (HL-L19's
 *   draft numbers), moves you to it; nothing else moves you;
 * - "…" marks an item that opens something (HL-L15 (a));
 * - the figure in a ring in place of the gear (HL-L3).
 *
 * Not the design: verbs press the Edit and Inspect panels' own buttons after
 * selecting (HL-L14 (a)); no unit tests; Use, Ctrl-click and the keyboard are
 * left out; the reach rule is only shown, the server still uses 10 m.
 */

const LONG_PRESS_MS = 500       // HL-L18 (a): TAP_MAX_MS, so a tap never overlaps
const HINT_MS = 200             // the growing ring starts here
const ITEM_PX = 54
const GAP_PX = 8
const EDGE_PX = 10

// HL-L19 drafts (R24)
const BASE_REACH = 10
const K = 10
const CAP = 100
const SMALL = 0.02

/** Reach and smallness from the avatar: `r` the radius, `d` the distance. */
export function reachOf(r, d) {
  const reach = Math.min(CAP, Math.max(BASE_REACH, K * r))
  return { reach, inReach: d <= reach, small: d > 0 ? r / d < SMALL : false }
}

export function installObjectHaloProto(deps) {
  const {
    THREE, viewportEl, canvas, camera, pick, objectFor, nav, avatarNode,
    canEdit, canInspect, selectForHalo, closeCornerHalo, onHandle, resetTouch,
    pageScale, touchSlop, clickSlop,
  } = deps

  injectStyle()

  // ── the figure in a ring (HL-L3) ────────────────────────────────────────────
  const gear = document.getElementById('halo-gear')
  if (gear) gear.innerHTML = figureSvg()

  // ── the layer ───────────────────────────────────────────────────────────────
  const scrim = el('div', { id: 'ohalo-scrim', hidden: '' })
  const ring = el('div', { id: 'ohalo-ring', hidden: '', role: 'group' })
  const title = el('div', { id: 'ohalo-title' })
  ring.append(title)
  const hint = el('div', { id: 'ohalo-hint', hidden: '' })
  viewportEl.append(scrim, ring, hint)

  let node = null         // the SOM node whose halo is open
  let items = []          // [{ el, … }]
  let raf = 0
  let hiddenPanels = []
  // The finger that opened the ring is still down when it appears; its release
  // must not press the item that happens to be under it (found in the harness:
  // the release clicked Move). Items ignore clicks until that finger is up,
  // and for a moment after.
  let holdingId = null
  let quietUntil = 0

  scrim.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); close() })
  scrim.addEventListener('click', (e) => e.stopPropagation())
  scrim.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && node) { e.stopPropagation(); close() } }, true)

  // The browser's own menu: never on the view (R14, R15's Android long press).
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())

  // ── right-click (R14) ───────────────────────────────────────────────────────
  let right = null
  viewportEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 2 || e.target !== canvas) return
    right = { x: e.clientX, y: e.clientY, locked: !!document.pointerLockElement, moved: 0 }
  }, true)
  document.addEventListener('pointermove', (e) => {
    if (!right) return
    // under pointer lock the pointer doesn't move: count the movement itself
    right.moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0)
  }, true)
  document.addEventListener('pointerup', (e) => {
    if (!right || e.button !== 2) return
    const r = right
    right = null
    const travel = r.locked ? r.moved : Math.hypot(e.clientX - r.x, e.clientY - r.y)
    if (travel >= clickSlop) return            // a right-drag was a look
    let x = e.clientX, y = e.clientY
    if (r.locked) {
      const b = viewportEl.getBoundingClientRect()
      x = b.left + b.width / 2; y = b.top + b.height / 2
      document.exitPointerLock?.()
    }
    openAt(x, y)
  }, true)

  // ── long press (R15) ────────────────────────────────────────────────────────
  const presses = new Map()   // pointerId → { x, y, timer, hintTimer }
  viewportEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || e.target !== canvas) return
    // bubble phase: TransformControls has already said whether it took the press.
    // A handle sits on the selected object's centre, and doesn't move before
    // 10 px (touch-nav), so a long press on it opens the selected object's halo.
    const p = { x: e.clientX, y: e.clientY, handle: onHandle() }
    p.hintTimer = setTimeout(() => showHint(p.x, p.y), HINT_MS)
    p.timer = setTimeout(() => {
      presses.delete(e.pointerId)
      holdingId = e.pointerId
      hideHint()
      resetTouch()             // the finger is now the halo's, not a look
      if (p.handle) { const sel = deps.currentSelection(); if (sel) open(sel) } else openAt(p.x, p.y)
    }, LONG_PRESS_MS)
    presses.set(e.pointerId, p)
  })
  document.addEventListener('pointermove', (e) => {
    const p = presses.get(e.pointerId)
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) >= touchSlop()) cancelPress(e.pointerId)
  }, true)
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, (e) => {
      cancelPress(e.pointerId)
      if (e.pointerId === holdingId) {
        holdingId = null
        quietUntil = performance.now() + 350
        // a press on a handle holds the panel's verbs off until it ends: now
        // that it has, draw the ring again with them (found in the harness)
        if (node) { const n = node; requestAnimationFrame(() => { if (node === n) { close(); open(n) } }) }
      }
    }, true)
  }
  function cancelPress(id) {
    const p = presses.get(id)
    if (!p) return
    clearTimeout(p.timer); clearTimeout(p.hintTimer)
    presses.delete(id)
    hideHint()
  }
  function showHint(x, y) {
    const b = viewportEl.getBoundingClientRect()
    hint.style.left = `${x - b.left}px`
    hint.style.top = `${y - b.top}px`
    hint.style.setProperty('--ohalo-k', String(1 / pageScale()))
    hint.hidden = false
    hint.classList.remove('ohalo-grow'); void hint.offsetWidth; hint.classList.add('ohalo-grow')
  }
  function hideHint() { hint.hidden = true; hint.classList.remove('ohalo-grow') }

  // ── open and close ──────────────────────────────────────────────────────────
  function openAt(clientX, clientY) {
    const target = pick(clientX, clientY)
    if (!target) return
    open(target)
  }

  function open(target) {
    if (node) close()
    if (!canEdit() && !canInspect()) return
    closeCornerHalo()                 // R2/R22: one halo at a time
    const mode = selectForHalo(target)  // 'edit' | 'inspect' | null
    if (!mode) return
    node = target
    // The panel stays in the document, out of sight, from the ring's opening
    // until Details (or About) asks for it, or Edit and Inspect end: on a phone
    // it would otherwise cover the view (found in the harness: the next press
    // landed on the panel).
    for (const p of [document.getElementById('edit-panel'), document.getElementById('inspect-panel')]) {
      if (p && !hiddenPanels.includes(p)) { p.style.visibility = 'hidden'; hiddenPanels.push(p) }
    }
    build(mode)
    title.textContent = target.extras?.displayName || target.name || ''
    scrim.hidden = false
    ring.hidden = false
    place()
    requestAnimationFrame(() => ring.classList.add('ohalo-shown'))
    raf = requestAnimationFrame(follow)
    items[0]?.el.focus({ preventScroll: true })
    window.__objectHalo = { node: target.name, mode, items: items.map((i) => i.label) }
  }

  function close({ keepPanels = false } = {}) {
    if (!node) return
    node = null
    cancelAnimationFrame(raf)
    ring.classList.remove('ohalo-shown')
    ring.hidden = true
    scrim.hidden = true
    for (const it of items) it.el.remove()
    items = []
    void keepPanels
    window.__objectHalo = null
  }

  // the panels come back when Edit and Inspect end, so the toggles find them
  setInterval(() => { if (hiddenPanels.length && !deps.editingOrInspecting()) showPanels() }, 300)

  function showPanels() {
    for (const p of hiddenPanels) p.style.visibility = ''
    hiddenPanels = []
  }

  // ── the items (§4, sketched) ────────────────────────────────────────────────
  function build(mode) {
    const list = []
    const btn = (id) => document.getElementById(id)
    const usable = (b) => !!b && !b.disabled && b.getClientRects().length > 0
    const press = (b) => () => { b.click() }
    const modeBtn = (m) => document.querySelector(`#ep-modes button[data-mode="${m}"]`)

    if (mode === 'edit') {
      for (const [m, label, glyph] of [['translate', 'Move', '✥'], ['rotate', 'Rotate', '⟳'], ['scale', 'Scale', '⤢']]) {
        const b = modeBtn(m)
        if (b) list.push({ label, glyph, run: () => { b.click(); close() } })
      }
      const dup = btn('ep-duplicate'); if (usable(dup)) list.push({ label: 'Duplicate', glyph: '⧉', run: press(dup) })
      const copy = btn('ep-copy'); if (usable(copy)) list.push({ label: 'Copy', glyph: '⎘', run: press(copy) })
      const grp = btn('ep-group'); if (usable(grp)) list.push({ label: 'Group', glyph: '▣', run: press(grp) })
      const ungrp = btn('ep-ungroup'); if (usable(ungrp)) list.push({ label: 'Ungroup', glyph: '▢', run: press(ungrp) })
      const vis = btn('ep-visible')
      if (vis && !vis.disabled) {
        list.push({ label: vis.checked ? 'Hide' : 'Show', glyph: vis.checked ? '◌' : '●', run: () => { vis.click() } })
      }
      list.push({ label: 'Details', glyph: '☰', opens: true, run: () => { close({ keepPanels: true }); showPanels() } })
    } else {
      list.push({ label: 'About', glyph: 'ⓘ', opens: true, run: () => { close({ keepPanels: true }); showPanels() } })
      const copy = btn('ip-copy'); if (usable(copy)) list.push({ label: 'Copy', glyph: '⎘', run: press(copy) })
    }
    const far = measure()
    if (far && (!far.inReach || far.small)) list.push({ label: 'Go near', glyph: '➜', run: () => { goNear(); close() } })
    if (mode === 'edit') {
      const del = btn('ep-delete'); if (usable(del)) list.push({ label: 'Delete', glyph: '✕', danger: true, run: () => { del.click(); close() } })
    }

    items = list.map((it) => {
      const b = el('button', { class: 'ohalo-item' + (it.danger ? ' ohalo-danger' : ''), type: 'button', title: it.label + (it.opens ? '…' : '') })
      b.append(el('span', { class: 'ohalo-glyph' }, it.glyph), el('span', { class: 'ohalo-label' }, it.label + (it.opens ? '…' : '')))
      if (it.opens) b.append(el('span', { class: 'ohalo-opens', 'aria-hidden': 'true' }))
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        if (holdingId !== null || performance.now() < quietUntil) return
        it.run()
        // a verb that leaves the ring open (Duplicate, Group, Hide…) redraws it
        // around whatever is selected now, so its items are current
        if (node && !it.opens) {
          close()
          const now = deps.currentSelection()
          if (now) open(now)
        }
      })
      ring.append(b)
      return { ...it, el: b }
    })
  }

  // ── where the ring goes (R17) ───────────────────────────────────────────────
  const box = new THREE.Box3()
  const v = new THREE.Vector3()

  function screenBox(obj) {
    obj.updateWorldMatrix(true, true)
    box.setFromObject(obj)
    if (box.isEmpty()) return null
    const cam = camera()
    const b = viewportEl.getBoundingClientRect()
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, front = 0
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam)
      if (v.z < 1) front++
      const x = (v.x + 1) / 2 * b.width, y = (1 - v.y) / 2 * b.height
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    if (!front) return null
    return { minX, minY, maxX, maxY, w: b.width, h: b.height }
  }

  function place() {
    const obj = node && objectFor(node)
    const s = obj && screenBox(obj)
    if (!s) { close(); return }
    const k = 1 / pageScale()
    const item = ITEM_PX * k, gap = GAP_PX * k, edge = EDGE_PX * k
    const n = items.length
    const step = (2 * Math.PI) / Math.max(n, 1)
    const minR = n > 1 ? (item + gap) / (2 * Math.sin(step / 2)) : item
    const halfDiag = Math.hypot(Math.min(s.maxX, s.w) - Math.max(s.minX, 0), Math.min(s.maxY, s.h) - Math.max(s.minY, 0)) / 2
    let R = Math.max(minR, halfDiag + item / 2 + gap)
    R = Math.min(R, Math.max(minR, Math.min(s.w, s.h) / 2 - item / 2 - edge))
    // centre: the object's visible box, moved so the whole ring stays on screen
    let cx = (Math.max(s.minX, 0) + Math.min(s.maxX, s.w)) / 2
    let cy = (Math.max(s.minY, 0) + Math.min(s.maxY, s.h)) / 2
    const m = R + item / 2 + edge
    cx = s.w >= 2 * m ? Math.min(Math.max(cx, m), s.w - m) : s.w / 2
    cy = s.h >= 2 * m ? Math.min(Math.max(cy, m), s.h - m) : s.h / 2
    ring.style.setProperty('--ohalo-k', String(k))
    title.style.left = `${cx}px`
    title.style.top = `${cy - R - item / 2 - 14 * k}px`
    items.forEach((it, i) => {
      const a = -Math.PI / 2 + i * step
      it.el.style.left = `${cx + R * Math.cos(a)}px`
      it.el.style.top = `${cy + R * Math.sin(a)}px`
    })
  }

  function follow() {
    if (!node) return
    if (!objectFor(node)) { close(); return }
    place()
    raf = requestAnimationFrame(follow)
  }

  // ── reach and Go near (HL-L19, R19) ─────────────────────────────────────────
  function sphereOf(obj) {
    obj.updateWorldMatrix(true, true)
    box.setFromObject(obj)
    if (box.isEmpty()) return null
    const s = new THREE.Sphere()
    box.getBoundingSphere(s)
    return s
  }
  function measure() {
    const obj = node && objectFor(node)
    const a = avatarNode()
    const s = obj && sphereOf(obj)
    if (!s || !a?.translation) return null
    const p = a.translation
    const d = Math.hypot(s.center.x - p[0], s.center.y - p[1], s.center.z - p[2])
    return { ...reachOf(s.radius, d), r: s.radius, d, s }
  }
  function goNear() {
    const m = measure()
    const a = avatarNode()
    if (!m || !a) return
    if (nav.mode === 'ORBIT') nav.setMode('WALK')
    const c = m.s.center, p = a.translation
    let dx = p[0] - c.x, dz = p[2] - c.z
    const h = Math.hypot(dx, dz) || 1
    dx /= h; dz /= h
    const cam = camera()
    const half = ((cam.fov || 60) * Math.PI / 180) / 2
    const dist = Math.max(m.r + 2, (m.r / Math.sin(half)) * 1.1, 1.5)
    const nx = c.x + dx * dist, nz = c.z + dz * dist, ny = p[1]
    // where the camera sits relative to the avatar (third person: behind and
    // above), turned with the avatar, so the pitch aims from the real camera
    const camPos = cam.getWorldPosition(new THREE.Vector3())
    const yaw0 = nav.yaw
    const yaw = Math.atan2(-(c.x - nx), -(c.z - nz))
    const ox = camPos.x - p[0], oy = camPos.y - p[1], oz = camPos.z - p[2]
    const t = yaw - yaw0, cs = Math.cos(t), sn = Math.sin(t)
    const camX = nx + ox * cs + oz * sn, camZ = nz - ox * sn + oz * cs, camY = ny + oy
    a.translation = [nx, ny, nz]
    nav.yaw = yaw
    nav.pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(c.y - camY, Math.hypot(c.x - camX, c.z - camZ))))
  }

  return { open, close, isOpen: () => !!node, reachOf }
}

// ── helpers ───────────────────────────────────────────────────────────────────
function el(tag, attrs = {}, text) {
  const e = document.createElement(tag)
  for (const [k, val] of Object.entries(attrs)) e.setAttribute(k, val)
  if (text !== undefined) e.textContent = text
  return e
}

/** HL-L3 — a small human figure inside a tilted ring, the planet's pair. */
function figureSvg() {
  return `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
  <defs><clipPath id="ohaloFront"><rect x="0" y="17" width="32" height="15"/></clipPath></defs>
  <g transform="rotate(-20 16 17)">
    <ellipse cx="16" cy="17" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" opacity="0.85"/>
  </g>
  <circle cx="16" cy="8.2" r="4" fill="#c4b5fd"/>
  <path d="M9.2 26.5c0-6 3-10.2 6.8-10.2s6.8 4.2 6.8 10.2c0 1-0.8 1.5-1.8 1.5H11c-1 0-1.8-0.5-1.8-1.5z" fill="#c4b5fd"/>
  <g transform="rotate(-20 16 17)">
    <ellipse cx="16" cy="17" rx="14.5" ry="4.2" fill="none" stroke="#e2e8f0" stroke-width="1.6" clip-path="url(#ohaloFront)"/>
  </g>
</svg>`
}

function injectStyle() {
  const s = document.createElement('style')
  s.textContent = `
  #viewport canvas { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
  #ohalo-scrim { position: absolute; inset: 0; z-index: 13; background: rgba(0,0,0,0.12); }
  #ohalo-scrim[hidden], #ohalo-ring[hidden], #ohalo-hint[hidden] { display: none; }
  #ohalo-ring { position: absolute; inset: 0; z-index: 14; pointer-events: none; }
  #ohalo-title { position: absolute; transform: translate(-50%, -50%) scale(var(--ohalo-k, 1)); white-space: nowrap;
    font-size: 12px; color: #e2e8f0; background: rgba(15,23,42,0.85); border: 1px solid #475569; border-radius: 10px; padding: 2px 8px; }
  .ohalo-item {
    position: absolute; width: ${ITEM_PX}px; height: ${ITEM_PX}px; margin: -${ITEM_PX / 2}px 0 0 -${ITEM_PX / 2}px; padding: 0;
    border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
    background: rgba(30,27,46,0.94); border: 1px solid #7c3aed; color: #e2e8f0; pointer-events: auto; touch-action: manipulation;
    transform: scale(calc(0.4 * var(--ohalo-k, 1))); opacity: 0; transition: transform 140ms ease-out, opacity 140ms ease-out;
  }
  #ohalo-ring.ohalo-shown .ohalo-item { transform: scale(var(--ohalo-k, 1)); opacity: 1; }
  .ohalo-item:hover { background: rgba(46,16,101,0.96); }
  .ohalo-item.ohalo-danger { border-color: #ef4444; }
  .ohalo-glyph { font-size: 19px; line-height: 1; }
  .ohalo-label { font-size: 9px; color: #cbd5e1; max-width: 52px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* HL-L15 (a): a dot on the rim marks an item that opens something */
  .ohalo-opens { position: absolute; right: 3px; top: 3px; width: 8px; height: 8px; border-radius: 50%; background: #a78bfa; border: 1.5px solid #0f172a; }
  #ohalo-hint { position: absolute; z-index: 14; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%;
    border: 3px solid rgba(167,139,250,0.9); pointer-events: none; transform: scale(calc(0.2 * var(--ohalo-k, 1))); opacity: 0; }
  #ohalo-hint.ohalo-grow { transition: transform ${LONG_PRESS_MS - HINT_MS}ms linear, opacity 120ms; transform: scale(var(--ohalo-k, 1)); opacity: 1; }
  @media (prefers-reduced-motion: reduce) { .ohalo-item, #ohalo-hint.ohalo-grow { transition: none; } }
  `
  document.head.append(s)
}
