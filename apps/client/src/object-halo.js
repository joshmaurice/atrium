// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * object-halo.js — the object halo, and every item's own halo
 * (devtasks/PREBRIEF-halos-2.md, halos-2). Built on the sketch (§11), with the
 * operator's DEV notes (§11a) and rules R14–R28.
 *
 * What it holds comes from `halo-model.js` (`objectItems`, `itemHalo`,
 * `ringLayout`); which presses open it from `halo-press.js`. This module lays
 * the ring out, follows the object, dims the view around a spotlight, and
 * keeps a stack of halos so an item's halo opens over the halo it came from
 * (R27). Every verb is the app's: `deps.run(id, node, point)` presses the
 * existing panel's button or does what a tap or a double-click does (R6).
 */
import { objectItems, itemLabel, itemHalo, ringLayout, isGroupItem, groupRingLayout, itemsKey } from './halo-model.js'
import { createHaloPress, LONG_PRESS_MS, LONG_PRESS_HINT_MS } from './halo-press.js'

const ITEM_PX = 54
const MAX_RING_PX = 150      // §11a note 3: a comfortable maximum
const DIM = 0.45             // R26: the view outside the spotlight
/** HG4 — how far a group's mark (its ring of small circles) reaches past the item's rim, in px. */
const GROUP_MARK_PX = 10
/** HG4 — the mark: a ring of small circles around the rim (the operator's pick, ~20:12 PT). */
export function groupMark() {
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'ohalo-mark')
  svg.setAttribute('viewBox', '0 0 96 96')
  svg.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < 8; i++) {
    const a = ((i * 45 + 22.5) * Math.PI) / 180
    const c = document.createElementNS(NS, 'circle')
    c.setAttribute('cx', String(48 + 33 * Math.cos(a)))
    c.setAttribute('cy', String(48 + 33 * Math.sin(a)))
    c.setAttribute('r', '3.5')
    svg.append(c)
  }
  return svg
}
/**
 * object-sections OS3 — the icons that are drawings: a fixed set of our own,
 * in a 24 × 24 box, never anything from a world. Go in and Go out (OS-L1 (c)):
 * a part inside a larger square, with an arrow from the outer to the inner, or
 * from the inner to the outer. Add to (OS-D6): a part outside, with an arrow
 * into the larger square.
 */
const FRAME = { x: 1, y: 1, width: 22, height: 22, rx: 3 }
const PART = { x: 12, y: 12, width: 7.5, height: 7.5, rx: 1.2 }
const DRAWINGS = Object.freeze({
  'go-in': { rects: [FRAME, PART], path: 'M4.2 4.2L10.2 10.2M10.2 10.2L5.8 9.8M10.2 10.2L9.8 5.8' },
  'go-out': { rects: [FRAME, PART], path: 'M10.2 10.2L4.2 4.2M4.2 4.2L8.6 4.6M4.2 4.2L4.6 8.6' },
  'add-to': { rects: [{ x: 9, y: 4.5, width: 14, height: 15, rx: 2.5 }, { x: 1, y: 9.2, width: 5.6, height: 5.6, rx: 1.2 }], path: 'M9 12H17.5M17.5 12L14.2 8.7M17.5 12L14.2 15.3' },
  grouping: {
    rects: [FRAME, ...[[5, 5], [13.5, 5], [5, 13.5], [13.5, 13.5]].map(([x, y]) => ({ x, y, width: 5.5, height: 5.5, rx: 1 }))],
    path: '',
  },
  // OS-L4 — Animation: a strip of film; Play, Stop, Loop; Choose clip: a list, one of it played
  animation: { rects: [{ x: 1, y: 4, width: 22, height: 16, rx: 2 }], path: 'M6 4V20M18 4V20M1 9.3H6M1 14.7H6M18 9.3H23M18 14.7H23' },
  play: { rects: [], path: 'M7 4.5L19 12L7 19.5Z' },
  stop: { rects: [{ x: 5.5, y: 5.5, width: 13, height: 13, rx: 1.5 }], path: '' },
  loop: { rects: [], path: 'M4 11A8 8 0 0 1 18.2 7L20 9M20 4V9H15M20 13A8 8 0 0 1 5.8 17L4 15M4 20V15H9' },
  'choose-clip': { rects: [], path: 'M3 5H21M3 12H10M3 19H10M14 10.5L21 15L14 19.5Z' },
  // OS-L3 — Behaviour: a lightning bolt; on and off, its settings, add, import, remove
  behavior: { rects: [], path: 'M13.5 1.5L4.5 13.5H11L9.5 22.5L19.5 9.5H12.5Z' },
  power: { rects: [], path: 'M12 2.5V11M7 5.5A8.2 8.2 0 1 0 17 5.5' },
  settings: { rects: [{ x: 13, y: 2.5, width: 4, height: 5, rx: 1 }, { x: 6, y: 9.5, width: 4, height: 5, rx: 1 }, { x: 14.5, y: 16.5, width: 4, height: 5, rx: 1 }], path: 'M2 5H13M17 5H22M2 12H6M10 12H22M2 19H14.5M18.5 19H22' },
  add: { rects: [], path: 'M12 4V20M4 12H20' },
  import: { rects: [], path: 'M12 2.5V15M12 15L7 10M12 15L17 10M3 15V21H21V15' },
  // OS-L5 — Destination: a map pin
  destination: { rects: [], path: 'M12 22C12 22 19 14.5 19 9A7 7 0 0 0 5 9C5 14.5 12 22 12 22ZM12 6.5A2.5 2.5 0 1 0 12 11.5A2.5 2.5 0 1 0 12 6.5' },
  // §22 — Add in the planet's halo: a cube, a model's facets, shelves
  shape: { rects: [], path: 'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22' },
  model: { rects: [], path: 'M12 2L20 8L17 21H7L4 8ZM4 8H20M12 2L8.5 8L12 21L15.5 8Z' },
  upload: { rects: [], path: 'M12 15V2.5M12 2.5L7 7.5M12 2.5L17 7.5M3 15V21H21V15' },
  // pictures-notes — a framed picture; View: its corners pulled out; Opens large: a tap on it
  picture: { rects: [{ x: 1.5, y: 4, width: 21, height: 16, rx: 2 }], path: 'M4.5 17L10 10.5L14 15L16.5 12.5L20 17M15.5 8.2H15.6' },
  note: { rects: [], path: 'M5 2.5H15L19.5 7V21.5H5ZM15 2.5V7H19.5M8 11.5H16M8 14.75H16M8 18H13' },
  'edit-note': { rects: [], path: 'M4 20L5 15.5L16.5 4L20 7.5L8.5 19ZM13.8 6.7L17.3 10.2M12 21H20' },
  'view-large': { rects: [], path: 'M9 3H3V9M15 3H21V9M9 21H3V15M15 21H21V15' },
  'opens-large': { rects: [{ x: 2, y: 3, width: 20, height: 14, rx: 2 }], path: 'M12 21.5V9.5M12 9.5L8.5 13M12 9.5L15.5 13' },
  library: { rects: [{ x: 2, y: 2.5, width: 8, height: 8, rx: 1.2 }, { x: 14, y: 2.5, width: 8, height: 8, rx: 1.2 }, { x: 2, y: 13.5, width: 8, height: 8, rx: 1.2 }, { x: 14, y: 13.5, width: 8, height: 8, rx: 1.2 }], path: '' },
  remove: { rects: [], path: 'M3.5 6H20.5M9 6V3H15V6M5.5 6L6.7 21H17.3L18.5 6M10 10V17M14 10V17' },
})
/** An item's icon: its drawing where it names one we have, else its character. */
function glyph(it) {
  const span = document.createElement('span')
  span.className = 'ohalo-glyph'
  span.setAttribute('aria-hidden', 'true')
  const d = Object.hasOwn(DRAWINGS, it.drawing ?? '') ? DRAWINGS[it.drawing] : null
  if (!d) { span.textContent = it.icon; return span }
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'ohalo-drawing')
  for (const r of d.rects) {
    const e = document.createElementNS(NS, 'rect')
    for (const [k, v] of Object.entries(r)) e.setAttribute(k, String(v))
    svg.append(e)
  }
  if (d.path) {
    const e = document.createElementNS(NS, 'path')
    e.setAttribute('d', d.path)
    svg.append(e)
  }
  span.append(svg)
  return span
}
/** Each halo button's item (HG1: a group button opens its ring, however it's asked). */
const haloItemOf = new WeakMap()

/** Items that open a panel: the halo closes, and the panel is in sight again (Inspect's; the Edit panel has gone, §33). */
const PANELS = new Set(['about'])
const CLOSES = new Set([...PANELS, 'behavior-add', 'behavior-settings', 'behavior-import', 'destination', 'move', 'rotate', 'scale', 'near', 'use', 'delete', 'rename', 'view-large', 'edit-note'])
const REDRAWS = new Set(['duplicate', 'copy', 'group', 'ungroup', 'hide', 'show', 'go-in', 'go-out'])

/**
 * @param {object} deps
 * @param {typeof import('three')} deps.THREE
 * @param {HTMLElement} deps.viewportEl
 * @param {HTMLCanvasElement} deps.canvas
 * @param {() => import('three').Camera} deps.camera
 * @param {(x: number, y: number) => object|null} deps.pick       the SOM node a click there selects
 * @param {(node: object) => import('three').Object3D|null} deps.objectFor
 * @param {(node: object) => 'edit'|'inspect'|null} deps.selectForHalo   R16
 * @param {(node: object, mode: string) => object} deps.stateFor          ObjectHaloState minus showGoNear
 * @param {(node: object) => {inReach: boolean, small: boolean}|null} deps.reachFor  R24
 * @param {(id: string, node: object, point: {x:number,y:number}|null, choice?: any) => void} deps.run
 * @param {(id: string, node: object) => {note: string, choices: {label: string, path?: string, out?: boolean, current?: boolean, danger?: boolean, value: any}[]}} deps.choicesFor  what an item with `choose` offers (OS-D6)
 * @param {() => object|null} deps.currentSelection
 * @param {() => void} deps.closeCornerHalo
 * @param {() => boolean} deps.cornerHaloOpen
 * @param {() => object[]} [deps.cornerItems]   the open corner halo's items, as they are now (§22)
 * @param {() => {x: number, y: number}|null} [deps.cornerCentre]  its icon's middle, in window px
 * @param {(node: object) => boolean} [deps.isBare]   nothing is drawn for it (an empty group)
 * @param {() => boolean} deps.onHandle
 * @param {() => void} deps.resetTouch
 * @param {() => number} deps.pageScale
 * @param {() => number} deps.touchSlop
 * @param {number} deps.clickSlop
 * @param {(hidden: boolean) => void} deps.setOutlineHidden
 * @param {() => boolean} deps.canRename
 * @param {(node: object) => string[]} [deps.aboutFor]   what its name's card says of it, in Edit (§33)
 * @param {(e: PointerEvent) => void} [deps.onTapAway]   a press outside closed the ring
 * @param {(open: boolean) => void} deps.onOpenChange   the panels and the handles follow the ring
 * @param {{ draw: (camera: object, object: object, overlays: object[]) => boolean }} [deps.spotlight]  §13.2
 * @param {() => object[]} [deps.spotlightOverlays]  drawn over the dimming (the outline)
 */
export function createObjectHalo(deps) {
  const { viewportEl, canvas } = deps
  const press = createHaloPress({ touchSlop: deps.touchSlop, clickSlop: deps.clickSlop })

  // ── the layer ────────────────────────────────────────────────────────────
  const scrim = el('div', { id: 'ohalo-scrim', hidden: '' })
  const ring = el('div', { id: 'ohalo-ring', hidden: '', role: 'group' })
  const label = el('button', { id: 'ohalo-label', class: 'ohalo-label', type: 'button' })
  ring.append(label)
  // §33 — a tap on the name opens its card (Rename…, the credit, the model); until
  // Details went, only a right-click or a long press did
  label.addEventListener('click', (e) => { e.stopPropagation(); if (press.canClick(performance.now())) openCardFor(label) })
  const hint = el('div', { id: 'ohalo-hint', hidden: '' })
  const cards = el('div', { id: 'ohalo-cards' })
  viewportEl.append(scrim, ring, hint)
  document.body.append(cards)

  let node = null           // the object whose ring is open
  let mode = null
  let openPoint = null      // where it was opened (the big-object centre)
  let items = []            // [{ ...item, el }]
  let raf = 0
  let outlineHidden = false   // §13.1: only while the object's box covers the whole view
  let shape = false           // §13.2: the object's own shape is the spotlight (else the circle)
  let heldBox = null          // object-sections OS-L4: the object's on-screen box, while a live group is open
  let ringCentre = null       // halo-groups HG2: the ring's centre in the view (a group fans away from it)
  /** R27 — the item halos over the ring (or over a corner arc), innermost last. */
  const stack = []
  const pressTargets = new Map()   // touch id → the item element pressed, or null for the view
  let pressTimer = 0

  ring.setAttribute('aria-label', 'Object halo')
  scrim.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation()
    closeAll()
    deps.onTapAway?.(e)   // edit-mode EM2
    // R22 — a right-click or a long press on another object moves the halo
    // there: the press that closed the ring also arms R14/R15 (the fresh
    // check's S-6). A left click or a short tap only closes (R2).
    if (e.pointerType === 'mouse' && e.button === 2) press.rightDown({ x: e.clientX, y: e.clientY, locked: false })
    else if (e.pointerType === 'touch') armTouch(e, null, false)
  })
  scrim.addEventListener('click', (e) => e.stopPropagation())
  scrim.addEventListener('contextmenu', (e) => e.preventDefault())

  // R14, R15 — the browser's own menu never on the view
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())

  // No text selection while a halo is open or a long press is under way (the
  // operator on DEV, 2026-12-14: Chrome on Android drew its selection handles
  // beside the ring). Fields to type in keep theirs.
  const editable = (t) => !!t?.closest?.('input, textarea, [contenteditable]:not([contenteditable="false"])')
  document.addEventListener('selectstart', (e) => {
    const t = e.target?.nodeType === 1 ? e.target : e.target?.parentElement
    if ((node || press.armed || pressTargets.size) && !editable(t)) e.preventDefault()
  }, true)
  const clearSelection = () => {
    if (editable(document.activeElement)) return
    const sel = window.getSelection?.()
    if (sel && sel.rangeCount) sel.removeAllRanges()
  }

  // R22 — Escape steps back one level (R27), then closes the ring
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (stack.length) { e.stopImmediatePropagation(); e.preventDefault(); popCard(); return }
    if (node) { e.stopImmediatePropagation(); e.preventDefault(); close() }
  }, true)

  // R28 — no item click while the opening finger is down, nor just after
  document.addEventListener('click', (e) => {
    if (press.canClick(performance.now())) return
    if (e.target.closest?.('.ohalo-item, .halo-item, .ohalo-label, .ohalo-card')) { e.stopPropagation(); e.preventDefault() }
  }, true)

  // ── R14: the right button on the view ────────────────────────────────────
  viewportEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 2) return
    const locked = !!document.pointerLockElement
    if (!locked && e.target !== canvas) return
    press.rightDown({ x: e.clientX, y: e.clientY, locked })
  }, true)
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') press.rightMove({ dx: e.movementX || 0, dy: e.movementY || 0 })
    else if (pressTargets.has(e.pointerId) && press.touchMove({ id: e.pointerId, x: e.clientX, y: e.clientY }) === 'cancel') {
      pressTargets.delete(e.pointerId); hideHint()
    }
  }, true)
  document.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 2) return
    const r = press.rightUp({ x: e.clientX, y: e.clientY })
    if (!r) return
    let { x, y } = r.open
    if (r.open.locked) {
      const b = viewportEl.getBoundingClientRect()
      x = b.left + b.width / 2; y = b.top + b.height / 2
      document.exitPointerLock?.()
    }
    openAt(x, y)
  }, true)

  // ── R27: a right-click on any halo item, or a ring's label ──────────────
  document.addEventListener('contextmenu', (e) => {
    const target = e.target.closest?.('.ohalo-item, .halo-item, .ohalo-label')
    if (!target) return
    e.preventDefault(); e.stopPropagation(); clearSelection()
    // Chrome on Android sends its own contextmenu for a long press: R15's timer
    // already answers that one (the fresh check's S-7)
    if (press.armed || !press.canClick(performance.now())) return
    openCardFor(target)
  }, true)

  // ── R15: a long press on the view, on a handle, or on a halo item ───────
  viewportEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || e.target !== canvas) return
    // bubble phase: TransformControls has already said whether it took the press
    armTouch(e, null, deps.onHandle())
  })
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    const target = e.target.closest?.('.ohalo-item, .halo-item, .ohalo-label')
    if (target) armTouch(e, target, false)
  }, true)
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, (e) => {
      if (e.pointerType !== 'touch') return
      const out = press.touchUp({ id: e.pointerId, t: performance.now() })
      if (out.cancelled) { pressTargets.delete(e.pointerId); hideHint() }
      // R28 — a press on a handle held some verbs off; draw the ring again
      if (out.lifted && node && !stack.length) { const n = node; requestAnimationFrame(() => { if (node === n) redraw() }) }
    }, true)
  }
  // N-2 — a release that never came (a lost pointerup) must not disable the
  // items until a reload: a new first finger, or the page hidden, starts over
  document.addEventListener('visibilitychange', () => { if (document.hidden) { press.reset(); pressTargets.clear(); hideHint() } })
  window.addEventListener('blur', () => { press.reset(); pressTargets.clear(); hideHint() })
  // Duet's S-1 (Animation) — a mouse button, or Space, down on an item: its click
  // comes with the release, so nothing is drawn again until then
  let held = false
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button === 0) held = !!e.target.closest?.('.ohalo-item, .ohalo-label')
  }, true)
  document.addEventListener('keydown', (e) => { if (e.key === ' ' && e.target.closest?.('.ohalo-item, .ohalo-label')) held = true }, true)
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => { if (e.pointerType === 'mouse') held = false }, true)
  document.addEventListener('keyup', (e) => { if (e.key === ' ') held = false }, true)
  window.addEventListener('blur', () => { held = false })
  function armTouch(e, target, handle) {
    if (e.isPrimary) { press.reset(); pressTargets.clear() }
    press.touchDown({ id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), handle })
    pressTargets.set(e.pointerId, target)
    if (!pressTimer) pressTimer = setInterval(tickPress, 30)
  }
  function tickPress() {
    const { hint: hints, open } = press.tick(performance.now())
    for (const h of hints) showHint(h.x, h.y)
    if (open) {
      clearSelection()   // anything the browser selected while the finger was down
      const target = pressTargets.get(open.id)
      pressTargets.delete(open.id)
      hideHint()
      if (target) openCardFor(target)
      else {
        // the finger is the halo's now, not a look — but only if a halo opens
        // (the fresh check's S-4: a still finger on the sky can still look)
        const b = viewportEl.getBoundingClientRect()
        const at = { x: open.x - b.left, y: open.y - b.top }
        const on = open.handle ? deps.currentSelection() : deps.pick(open.x, open.y)
        if (on) { deps.resetTouch(); openOn(on, at) }
        else press.touchUp({ id: open.id, t: -Infinity })   // nothing opened: nothing is held
      }
    }
    if (!press.armed) { clearInterval(pressTimer); pressTimer = 0 }
  }
  function showHint(x, y) {
    const b = viewportEl.getBoundingClientRect()
    hint.style.left = `${x - b.left}px`
    hint.style.top = `${y - b.top}px`
    hint.style.setProperty('--ohalo-k', String(1 / deps.pageScale()))
    hint.style.setProperty('--ohalo-grow', `${LONG_PRESS_MS - LONG_PRESS_HINT_MS}ms`)
    hint.hidden = false
    hint.classList.remove('ohalo-grow'); void hint.offsetWidth; hint.classList.add('ohalo-grow')
  }
  function hideHint() { hint.hidden = true; hint.classList.remove('ohalo-grow') }

  // ── opening and closing ──────────────────────────────────────────────────
  function openAt(clientX, clientY) {
    const target = deps.pick(clientX, clientY)
    if (!target) return
    const b = viewportEl.getBoundingClientRect()
    openOn(target, { x: clientX - b.left, y: clientY - b.top })
  }

  /** Open the ring on `target`; `point` is in view px (null: the object's centre). */
  function openOn(target, point = null) {
    closeCards()
    if (node) close({ keep: true })
    deps.closeCornerHalo()          // R22: one halo at a time
    const m = deps.selectForHalo(target)
    if (!m) { deps.onOpenChange(false); return }
    node = target
    mode = m
    openPoint = point
    build()
    scrim.hidden = false
    ring.hidden = false
    deps.onOpenChange(true)
    place()
    requestAnimationFrame(() => ring.classList.add('ohalo-shown'))
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(follow)
    ;(items[0]?.el ?? label).focus({ preventScroll: true })
    window.__objectHalo = { node: target.name, mode, items: items.map((i) => i.id), spotlight: shape ? 'shape' : 'circle' }
  }

  function close({ keep = false } = {}) {
    closeCards()
    if (!node) return
    node = null
    mode = null
    cancelAnimationFrame(raf)
    ring.classList.remove('ohalo-shown')
    ring.hidden = true
    scrim.hidden = true
    for (const it of items) it.el.remove()
    items = []
    if (outlineHidden) { deps.setOutlineHidden(false); outlineHidden = false }
    // the fresh check's N-2: a ring that reopens at once keeps its spotlight
    // (no frame of the old scrim between); a real close clears it, as does
    // the next frame if nothing reopens
    if (!keep) setShape(false)
    if (!keep) deps.onOpenChange(false)
    window.__objectHalo = null
  }
  function closeAll() { close() }

  /** Rebuild around whatever is selected now (after a verb that keeps the ring). */
  function redraw() {
    const now = deps.currentSelection()
    const p = openPoint
    if (now) openOn(now, p)
    else close()
  }

  // ── the items (§4) ───────────────────────────────────────────────────────
  function build() {
    const s = deps.stateFor(node, mode)
    label.textContent = s.name || node.name || ''
    label.title = s.name || node.name || ''
    label.dataset.label = label.textContent
    label.dataset.kind = 'label'
    if (mode === 'edit') label.dataset.edit = ''; else delete label.dataset.edit
    items = itemsNow(s).map((it) => {
      const b = itemButton(it)
      b.addEventListener('click', onItemClick)
      ring.append(b)
      return { ...it, el: b }
    })
  }

  /** A tap on an item of the ring, or of a group's ring: what the button holds NOW. */
  function onItemClick(e) {
    e.stopPropagation()
    if (!press.canClick(performance.now())) return
    const b = e.currentTarget
    const it = haloItemOf.get(b)
    if (!it || it.enabled === false) return   // OS-L4: its last answer is still out
    // HG1 — a pure group has no action: a tap opens its halo
    if (isGroupItem(it)) openGroup(b, it)
    else if (it.choose) openChoices(b, it)
    else useItem(it)
  }

  /** What an item's button says about its state: its title, on or off, and whether it can be used now. */
  function showState(b, it) {
    b.title = it.title
    b.setAttribute('aria-label', isGroupItem(it) ? `${it.label}, ${it.items.length} items` : itemLabel(it))
    if ('pressed' in it) b.setAttribute('aria-pressed', String(!!it.pressed))
    if (it.enabled === false) b.setAttribute('aria-disabled', 'true')
    else b.removeAttribute('aria-disabled')
    haloItemOf.set(b, it)
  }

  /** One halo item's button: its icon and label; "…" (R20) or a group's mark (HG4). */
  function itemButton(it, extraClass = '') {
    const group = isGroupItem(it)
    const b = el('button', {
      class: 'ohalo-item' + (it.id === 'delete' ? ' ohalo-danger' : '') + (group ? ' ohalo-group' : '') + extraClass, type: 'button',
      'data-id': it.id, 'data-kind': it.kind, 'data-label': it.label,
    })
    if (group) {
      // the fresh check's N-1: a group of buttons, not a menu; expanded while open
      b.setAttribute('aria-expanded', 'false')
      b.append(groupMark())
    }
    b.append(glyph(it), el('span', { class: 'ohalo-label-text' }, itemLabel(it)))
    if (it.kind === 'sheet') b.append(el('span', { class: 'ohalo-opens', 'aria-hidden': 'true' }))
    showState(b, it)
    return b
  }

  /** What an item does when it's used (a tap), on the ring or in a group's ring. */
  function useItem(it) {
    if (!node) {   // §22 — an item of the planet's halo
      closeCards(); deps.closeCornerHalo()
      deps.run(it.id, null, null)
      return
    }
    const n = node
    const p = openPoint ? { ...openPoint } : null
    if (it.stay) {   // OS-L4 — Play, Stop, Loop: the halo stays as it is, and shows the change
      deps.run(it.id, n, p, it.pressed)
      refreshOpen()
      return
    }
    if (CLOSES.has(it.id)) close({ keep: PANELS.has(it.id) || it.id === 'rename' })
    else if (stack.length) closeCards()   // a verb from inside a group: back to the ring, redrawn below
    deps.run(it.id, n, p)
    if (REDRAWS.has(it.id) && node) redraw()
    if (PANELS.has(it.id)) deps.onOpenChange(false, { showPanel: true })
  }

  /**
   * HG2 — a group's halo: a small ring of its items around its item, the
   * object's ring dimmed behind; one more level of the halo stack (R27), so a
   * tap outside or Escape steps back. Laid out again with the ring every frame
   * (the fresh check's S-1), and kept on the view (M-1).
   */
  function openGroup(target, group) {
    const top = stack[stack.length - 1]
    if (top?.group === group) return
    const sub = el('div', { class: 'ohalo-sub', role: 'group', 'aria-label': group.label })
    // the group's own item, lit, over the dimmed ring; a tap on it steps back
    const self = itemButton(group, ' ohalo-lit')
    self.setAttribute('aria-label', `Close ${group.label}`)
    self.setAttribute('aria-expanded', 'true')
    self.title = `Close ${group.label}`
    self.addEventListener('click', (e) => { e.stopPropagation(); if (press.canClick(performance.now())) popCard() })
    const name = el('div', { class: 'ohalo-label ohalo-sub-label', 'aria-hidden': 'true' }, group.label)
    sub.append(self, name)
    const level = { group, self, name, buttons: groupButtons(sub, group), at: null, around: false }
    pushLevel(sub, target, level)
    target.setAttribute('aria-expanded', 'true')
    layoutGroup(level)
    requestAnimationFrame(() => sub.classList.add('ohalo-shown'))
    ;(level.buttons[0] ?? self).focus({ preventScroll: true })
    recordGroup(level)
  }
  function groupButtons(sub, group) {
    return group.items.map((it) => {
      const b = itemButton(it, ' ohalo-sub-item')
      b.addEventListener('click', onItemClick)
      sub.append(b)
      return b
    })
  }
  function recordGroup(level) {
    const { group } = level
    setRecord(level, { depth: stack.indexOf(level) + 1, label: group.label, note: group.title || '', items: group.items.map((i) => i.id), group: true, around: level.around })
  }

  const sameIds = (a, b) => a.length === b.length && a.every((it, i) => it.id === b[i].id)
  /** What the object offers now (§4), with Go near worked out. */
  function itemsNow(state = deps.stateFor(node, mode)) {
    const s = { ...state }
    const reach = deps.reachFor(node)
    s.showGoNear = !!reach && (!reach.inReach || reach.small)
    return objectItems(s)
  }

  /**
   * OS-L4 — what is open follows what changed: Stop can be used once the server
   * has answered a Play, and Play again when the clip ends or someone else stops it.
   * With no group open it is the ring; a group that is `live` (Animation) is
   * drawn again where it is. Other groups, and a card over one, wait until
   * they're closed, as before.
   */
  function refreshOpen() {
    if (press.armed || held) return   // a press is under way: not from under it
    const top = stack[stack.length - 1]
    if (top ? !top.group?.live : !node) return
    const now = node ? itemsNow() : deps.cornerItems?.() ?? []   // §22: Add, in the planet's halo
    if (!top) {
      if (itemsKey(now) === itemsKey(items)) return
      if (!sameIds(now, items)) {
        // Duet's N-5: the focus stays on the item it was on, if that is still there
        const was = items.find((i) => i.el === document.activeElement)?.id
        openOn(node, openPoint)
        if (was) items.find((i) => i.id === was)?.el.focus({ preventScroll: true })
        return
      }
      // the same items, one of them changed (or what one holds): the ring stays put
      items.forEach((it, i) => { Object.assign(it, now[i]); showState(it.el, now[i]) })
      return
    }
    const group = now.find((i) => i.id === top.group.id)
    if (!isGroupItem(group)) { popCard(); return }   // nothing left to hold: the ring is drawn again next
    if (itemsKey(group.items) === itemsKey(top.group.items)) return
    const same = sameIds(group.items, top.group.items)
    top.group = group
    // the ring's own button opens it as it is now
    const own = items.find((i) => i.el === top.from)
    if (own) { Object.assign(own, group); showState(own.el, group) }
    if (same) {
      top.buttons.forEach((b, i) => showState(b, group.items[i]))
      return
    }
    // other items: new buttons, the focus where it was
    const at = top.buttons.indexOf(document.activeElement)
    const was = at < 0 ? null : document.activeElement.dataset.id
    for (const b of top.buttons) b.remove()
    top.buttons = groupButtons(top.card, group)
    layoutGroup(top)
    if (at >= 0) (top.buttons.find((b) => b.dataset.id === was) ?? top.buttons[Math.min(at, top.buttons.length - 1)]).focus({ preventScroll: true })
    recordGroup(top)
  }

  /**
   * HG2 — place a group's level from where its item is now: on the object's
   * ring it fans away from the ring's centre; inside a group, away from that
   * group's item (the fresh check's S-3); always on the view (M-1).
   */
  function layoutGroup(level) {
    const k = 1 / deps.pageScale()
    const r = level.from.getBoundingClientRect()
    if (!r.width) return
    const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    let from = { x: at.x, y: at.y + 1 }
    if (level.from.closest('#ohalo-ring') && ringCentre) {
      const vb = viewportEl.getBoundingClientRect()
      from = { x: vb.left + ringCentre.x, y: vb.top + ringCentre.y }
    } else if (level.from.closest('#halo-arc')) {
      from = deps.cornerCentre?.() ?? from   // §22: away from the planet
    } else {
      const parent = stack.find((lv) => lv.card.contains(level.from))
      if (parent?.at) from = parent.at
    }
    const L = groupRingLayout({
      n: level.group.items.length, at, from, view: { w: window.innerWidth, h: window.innerHeight },
      edge: 10 * k, size: ITEM_PX * k, gap: 8 * k, mark: GROUP_MARK_PX * k,
      name: { w: (level.name.offsetWidth || 90) * k, h: (level.name.offsetHeight || 26) * k },
    })
    level.at = at
    level.around = L.around
    level.card.style.setProperty('--ohalo-k', String(k))
    level.self.style.left = `${at.x}px`; level.self.style.top = `${at.y}px`
    level.name.style.visibility = L.label ? '' : 'hidden'   // N-9: no clear place for it
    if (L.label) { level.name.style.left = `${L.label.x}px`; level.name.style.top = `${L.label.y}px` }
    level.buttons.forEach((b, i) => { b.style.left = `${L.points[i].x}px`; b.style.top = `${L.points[i].y}px` })
  }

  /** N-4 — what checks read for the top level, kept on the level to come back to. */
  function setRecord(level, record) {
    level.record = record
    window.__itemHalo = record
  }

  /** A level beneath another: dimmed, and out of Tab's reach (Duet's N-10). */
  function under(level, on) {
    level.classList.toggle('ohalo-under', on)
    level.inert = on
  }
  // N-10 — a phone turned with a card open: put it beside its item again, once
  // the ring under it has been laid out for the new view
  window.addEventListener('resize', () => requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const lv of stack) if (!lv.group && lv.from?.isConnected) placeCard(lv.card, lv.from)
  })))

  /** The arc beneath, the same: its items can't be reached with Tab either (§29, N-1). */
  function underArc(on) {
    const arc = document.getElementById('halo-arc')
    if (arc) under(arc, on)
  }
  /**
   * §29, S-1 — a tap that steps back is only that. A touch's click comes after its
   * release, and goes to whatever is under the finger by then: with the catcher gone
   * at the press, that was the item beneath (a copy made, Edit turned off). So the
   * catcher stays, unseen, until that click has come, or just after a release
   * that brings none (a drag, the right button).
   */
  function spendCatcher(catcher, pointerId) {
    catcher.spent = true
    catcher.classList.add('ohalo-spent')
    const up = (e) => {
      if (e.pointerId !== pointerId) return
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      setTimeout(() => catcher.remove(), 350)
    }
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
  }

  /** R27 — one more level over the halo: a catcher under it, the levels below dimmed. */
  function pushLevel(card, from, level = {}) {
    const catcher = el('div', { class: 'ohalo-catcher' })
    catcher.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation()
      if (catcher.spent) { catcher.remove(); return }   // a new press: the last one is over
      spendCatcher(catcher, e.pointerId)
      popCard()
    })
    catcher.addEventListener('click', (e) => { e.stopPropagation(); if (catcher.spent) catcher.remove() })
    catcher.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation() })
    const depth = stack.length + 1
    catcher.style.zIndex = String(40 + depth * 2)
    card.style.zIndex = String(41 + depth * 2)
    cards.append(catcher, card)
    for (const c of stack) under(c.card, true)
    if (node) under(ring, true)
    underArc(true)
    Object.assign(level, { card, catcher, from })
    stack.push(level)
    return level
  }

  // ── where it goes (R17, R25, R26) ────────────────────────────────────────
  const THREE = deps.THREE
  const box3 = new THREE.Box3()
  const v = new THREE.Vector3()
  /**
   * §22 — an empty group has nothing to measure: a small box where it is, or the
   * middle of the view when that is behind you or out of sight, so that its ring
   * (Arrange, Delete, …) can always be opened.
   */
  function bareBox(obj) {
    const b = viewportEl.getBoundingClientRect()
    const view = { w: b.width, h: b.height }
    obj.getWorldPosition(v)
    box3.setFromCenterAndSize(v, new THREE.Vector3(0.3, 0.3, 0.3))
    v.project(deps.camera())
    let x = (v.x + 1) / 2 * b.width, y = (1 - v.y) / 2 * b.height
    if (!(v.z < 1) || x < 0 || y < 0 || x > b.width || y > b.height) { x = b.width / 2; y = b.height / 2 }
    return { view, box: { minX: x - 20, minY: y - 20, maxX: x + 20, maxY: y + 20 } }
  }
  function screenBox(obj) {
    obj.updateWorldMatrix(true, true)
    box3.setFromObject(obj)
    if (box3.isEmpty()) return null
    const cam = deps.camera()
    const b = viewportEl.getBoundingClientRect()
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, front = 0
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z).project(cam)
      if (v.z < 1) front++
      const x = (v.x + 1) / 2 * b.width, y = (1 - v.y) / 2 * b.height
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    if (!front) return null
    // a box partly behind the camera projects wildly: treat it as filling the view
    if (front < 8) { minX = Math.min(minX, 0); minY = Math.min(minY, 0); maxX = Math.max(maxX, b.width); maxY = Math.max(maxY, b.height) }
    return { box: { minX, minY, maxX, maxY }, view: { w: b.width, h: b.height } }
  }

  /**
   * §13.1 — does this world box cover the whole view? Its edges are clipped at
   * the near plane in view space before they are projected, and corners past
   * the far plane still count (the fresh check's N-1: a wall beside you that
   * runs behind you, or a road past the far plane, doesn't cover the view).
   */
  const corners = Array.from({ length: 8 }, () => new THREE.Vector3())
  const clipped = []
  const tmp = new THREE.Vector3()
  function coversView(box) {
    const cam = deps.camera()
    cam.updateMatrixWorld()
    const near = -(cam.near ?? 0.01)
    for (let i = 0; i < 8; i++) {
      corners[i].set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
        .applyMatrix4(cam.matrixWorldInverse)
    }
    clipped.length = 0
    for (const c of corners) if (c.z <= near) clipped.push(c.clone())
    // the twelve edges: corners that differ in one bit
    for (let i = 0; i < 8; i++) {
      for (const bit of [1, 2, 4]) {
        const j = i | bit
        if (j === i) continue
        const a = corners[i], b = corners[j]
        if ((a.z <= near) === (b.z <= near)) continue
        const t = (near - a.z) / (b.z - a.z)
        clipped.push(tmp.copy(a).lerp(b, t).clone())
      }
    }
    if (!clipped.length) return false
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const p of clipped) {
      p.applyMatrix4(cam.projectionMatrix)
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
    }
    return x0 <= -1 && x1 >= 1 && y0 <= -1 && y1 >= 1
  }

  function place() {
    const obj = node && deps.objectFor(node)
    const s = obj && (screenBox(obj) ?? (deps.isBare?.(node) ? bareBox(obj) : null))
    if (!s) { close(); return }
    // OS-L4 — a model whose parts move has a box that moves: while Animation is
    // open the halo stays where it was, or its items would slide from under a finger
    if (!stack.some((lv) => lv.group?.live)) heldBox = null
    else if (heldBox && heldBox.w === s.view.w && heldBox.h === s.view.h) s.box = heldBox.box
    else heldBox = { box: s.box, w: s.view.w, h: s.view.h }
    const k = 1 / deps.pageScale()
    const L = ringLayout({
      n: items.length, box: s.box, view: s.view, click: openPoint,
      size: ITEM_PX * k, gap: 8 * k, edge: 10 * k, maxR: MAX_RING_PX * k,
    })
    ring.style.setProperty('--ohalo-k', String(k))
    items.forEach((it, i) => {
      it.el.style.left = `${L.points[i].x}px`
      it.el.style.top = `${L.points[i].y}px`
    })
    label.style.left = `${L.label.x}px`
    label.style.top = `${L.label.y}px`
    ringCentre = { x: L.cx, y: L.cy }
    // the fresh check's S-1: an open group follows its item on the ring
    for (const lv of stack) if (lv.group) layoutGroup(lv)
    // R26 — the spotlight's fallback, the soft circle (§13.2: the object's own
    // shape when the renderer can draw it; see afterRender)
    const r = L.hole.r
    scrim.style.background = `radial-gradient(circle at ${L.hole.x}px ${L.hole.y}px, rgba(0,0,0,0) ${r}px, rgba(0,0,0,${DIM}) ${r + 28 * k}px)`
    // §13.1 — the outline stays unless the object's box covers the whole view
    const covers = coversView(box3)
    if (covers !== outlineHidden) { deps.setOutlineHidden(covers); outlineHidden = covers }
  }

  // §13.2 — after each frame the stage renders: dim around the object's shape
  let spotlightBroken = false
  function afterRender() {
    if (!node || !deps.spotlight || spotlightBroken) { setShape(false); return }
    const obj = deps.objectFor(node)
    try {
      setShape(!!obj && deps.spotlight.draw(deps.camera(), obj, deps.spotlightOverlays?.() ?? []))
    } catch (err) {
      // a renderer that can't draw it keeps the soft circle, for the page's life
      spotlightBroken = true
      setShape(false)
      console.warn('[halo] the object spotlight could not be drawn; using the circle', err)
    }
  }
  function setShape(on) {
    if (on === shape) return
    shape = on
    scrim.classList.toggle('ohalo-shape', on)
    viewportEl.classList.toggle('ohalo-shape-on', on)
    if (window.__objectHalo) window.__objectHalo.spotlight = on ? 'shape' : 'circle'
  }

  let frames = 0
  function follow() {
    if (!node) return
    if (!deps.objectFor(node)) { close(); return }
    // S-2 (the fresh check) — the ring and the selection never part: a verb
    // whose answer selects something else (Duplicate's copy, Group's group)
    // moves the ring there, and a verb the panel held off while a request was
    // pending comes back when it is answered
    if (++frames % 10 === 0) {
      const now = deps.currentSelection()
      // Duet's N-1: whatever is open over the ring, too (Edit lost with a group open)
      if (now !== node) { if (now) openOn(now, openPoint); else close(); return }
      // the fresh check's S-3: the whole tree, groups' items included
      const was = raf
      refreshOpen()
      if (raf !== was) return   // the ring was opened again: it follows from there
    }
    place()
    raf = requestAnimationFrame(follow)
  }

  // ── R27: item halos ──────────────────────────────────────────────────────
  /** Open the small halo of a halo item (ring item, corner-arc item, or a ring's label). */
  function openCardFor(target) {
    // HG1 — a group's halo is the ring of its items, however it's asked for
    const asGroup = haloItemOf.get(target)
    if (isGroupItem(asGroup)) {
      // the open group's own item: a right-click or long press closes it, as a
      // tap does (the operator on a laptop, ~22:30 PT: both buttons alike)
      if (target.classList.contains('ohalo-lit')) {
        const i = stack.findIndex((lv) => lv.self === target)
        if (i >= 0) while (stack.length > i) popCard()
        return
      }
      openGroup(target, asGroup)
      return
    }
    const isObjectLabel = target === label
    const isCard = !!target.closest('.ohalo-card')
    // the fresh check's S-3: the item itself where it's known (an item that
    // holds items shows them), else what its button says (the corner arcs)
    const known = haloItemOf.get(target)
    const item = known && !isObjectLabel ? { label: known.label, title: known.title || '', kind: known.kind || 'run', items: known.items } : {
      label: target.dataset.label || target.getAttribute('aria-label') || target.textContent.trim(),
      title: target.getAttribute('title') || '',
      kind: target.dataset.kind || 'run',
    }
    if (isObjectLabel) item.title = ''
    const h = itemHalo(item, { isObjectLabel, canRename: isObjectLabel && mode === 'edit' && deps.canRename(), about: isObjectLabel && mode === 'edit' ? deps.aboutFor?.(node) : [] })
    const card = el('div', { class: 'ohalo-card', role: 'dialog', 'aria-label': h.label })
    const name = el('button', { class: 'ohalo-label ohalo-card-label', type: 'button', 'data-label': h.label, 'data-kind': 'label', title: h.label }, h.label)
    card.append(name)
    if (h.note) card.append(el('div', { class: 'ohalo-card-note' }, h.note))
    if (h.about.length) {
      const about = el('div', { class: 'ohalo-card-about' })
      for (const line of h.about) about.append(el('div', {}, line))
      card.append(about)
    }
    for (const it of h.items) {
      const b = el('button', { class: 'ohalo-item ohalo-card-item', type: 'button', title: it.title, 'data-id': it.id, 'data-kind': it.kind, 'data-label': it.label, 'aria-label': itemLabel(it) })
      b.append(glyph(it), el('span', { class: 'ohalo-label-text' }, itemLabel(it)))
      if (it.kind === 'sheet') b.append(el('span', { class: 'ohalo-opens', 'aria-hidden': 'true' }))
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        if (!press.canClick(performance.now())) return
        const n = node
        close({ keep: true })
        deps.run(it.id, n, null)
      })
      card.append(b)
    }
    // a catcher under the card: a tap outside steps back one level
    const cardLevel = pushLevel(card, target)
    placeCard(card, target)
    ;(card.querySelector('.ohalo-card-item') ?? name).focus({ preventScroll: true })
    setRecord(cardLevel, { depth: stack.length, label: h.label, note: h.note, items: h.items.map((i) => i.id), about: h.about })
  }

  /**
   * object-sections OS-D6 — an item that chooses from a list (Add to): a card
   * with the choices, one more level of the halo, so a tap outside or Escape
   * steps back. The labels are names from the world: text, never markup.
   */
  function openChoices(target, it) {
    const n = node
    const { note, choices } = deps.choicesFor(it.id, n)
    const card = el('div', { class: 'ohalo-card ohalo-choices', role: 'dialog', 'aria-label': it.heading ?? it.label })
    card.append(el('div', { class: 'ohalo-choices-title' }, it.heading ?? it.label))
    const list = el('div', { class: 'ohalo-choices-list' })
    for (const c of choices) {
      // Duet's N-11: its own name first, where it is under it; `out` (no group) is
      // drawn unlike any group, whatever a group is called
      const b = el('button', { class: 'ohalo-choice' + (c.out ? ' ohalo-choice-out' : '') + (c.danger ? ' ohalo-choice-danger' : ''), type: 'button', title: c.path ? `${c.path} › ${c.label}` : c.label })
      b.append(el('span', { class: 'ohalo-choice-name' }, c.label))
      if (c.path) b.append(el('span', { class: 'ohalo-choice-path' }, `in ${c.path}`))
      if (c.current) {   // OS-L4: the clip it has now (N-6: said in its name too)
        b.setAttribute('aria-current', 'true')
        b.setAttribute('aria-label', `${c.label} (now)`)
      }
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        if (!press.canClick(performance.now())) return
        const p = openPoint ? { ...openPoint } : null
        if (it.stay) popCard()   // OS-L4: back to Animation, to play it (OS-L3: to Behaviour)
        else closeCards()
        if (!n) deps.closeCornerHalo()   // §22: a list in the planet's halo
        deps.run(it.id, n, p, c.value)
        if (it.stay) refreshOpen()
        else if (node) redraw()
      })
      list.append(b)
    }
    if (choices.length) card.append(list)
    if (note) card.append(el('div', { class: 'ohalo-card-note' }, note))
    const level = pushLevel(card, target)
    placeCard(card, target)
    // N-4: only the list scrolls to the current one; focus could pan a zoomed page
    const first = card.querySelector('.ohalo-choice[aria-current]') ?? card.querySelector('.ohalo-choice')
    if (first) {
      const a = first.getBoundingClientRect(), l = list.getBoundingClientRect()
      if (a.bottom > l.bottom || a.top < l.top) list.scrollTop += a.top - l.top - (l.height - a.height) / 2
      first.focus({ preventScroll: true })
    }
    setRecord(level, { depth: stack.length, label: it.label, note, items: choices.map((c) => c.label) })
  }

  /** A card beside what it came from, kept on screen. */
  function placeCard(card, target) {
    const r = target.getBoundingClientRect()
    const k = 1 / deps.pageScale()
    card.style.setProperty('--ohalo-k', String(k))
    const cw = card.offsetWidth, ch = card.offsetHeight
    const vw = window.innerWidth, vh = window.innerHeight
    let x = r.right + 8 * k, y = r.top + r.height / 2 - ch / 2
    if (x + cw > vw - 8) x = r.left - 8 * k - cw
    x = Math.min(Math.max(x, 8), Math.max(8, vw - cw - 8))
    y = Math.min(Math.max(y, 8), Math.max(8, vh - ch - 8))
    card.style.left = `${x}px`
    card.style.top = `${y}px`
  }

  function popCard() {
    const top = stack.pop()
    if (!top) return
    top.card.remove()
    if (!top.catcher.spent) top.catcher.remove()
    if (top.group) top.from?.setAttribute?.('aria-expanded', 'false')
    const prev = stack[stack.length - 1]
    if (prev) under(prev.card, false)
    else {
      under(ring, false)
      underArc(false)
    }
    top.from?.focus?.({ preventScroll: true })
    window.__itemHalo = prev ? (prev.record ?? { depth: stack.length }) : null
    if (!node && prev) refreshOpen()   // §29, N-6: what changed while a list was over Add's ring
  }
  function closeCards() { while (stack.length) popCard() }

  /** R21 — the keyboard: open the halo of what is selected. */
  function openOnSelection() {
    const sel = deps.currentSelection()
    if (sel) openOn(sel, null)
  }

  return {
    openOn, openAt, openOnSelection, close, closeCards, afterRender,
    /** HG-L7 — the keyboard's way to an item's own halo (the fresh check's S-2). */
    openHaloOf: (target) => { if (target) openCardFor(target) },
    /** §22 — the planet's halo: a group's ring, or a list, over its arc. */
    openOver(target, it) {
      if (!press.canClick(performance.now())) return
      openPoint = null   // the last object's
      if (isGroupItem(it)) openGroup(target, it)
      else if (it.choose) openChoices(target, it)
    },
    /** The item an arc's group button holds now (a right-click opens its ring too). */
    setItem: (target, it) => { haloItemOf.set(target, it) },
    refreshCorner() { if (!node && stack.length) refreshOpen() },
    /** The corner halo closed: what was open over it goes too. */
    cornerClosed() { if (!node) closeCards() },
    /** The arc was drawn again (a turned phone, another item): its group's ring follows its item. */
    cornerDrawn(arc) {
      if (node || !stack.length) return
      const from = arc.querySelector(`[data-id="${stack[0].from.dataset.id}"]`)
      if (!from) { closeCards(); return }
      stack[0].from = from
      under(arc, true)
      for (const lv of stack) { if (lv.group) { layoutGroup(lv); lv.from.setAttribute('aria-expanded', 'true') } else placeCard(lv.card, lv.from) }
    },
    isOpen: () => !!node,
    get depth() { return stack.length },
  }
}

function el(tag, attrs = {}, text) {
  const e = document.createElement(tag)
  for (const [k, val] of Object.entries(attrs)) e.setAttribute(k, val)
  if (text !== undefined) e.textContent = text
  return e
}
