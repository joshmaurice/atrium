// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * number-box.js — the small box of three numbers that Move, Rotate and Scale
 * open on the view (object-sections OS-D5, OS-L7).
 *
 * It owns its elements and nothing else: what it shows is handed in (`update`),
 * and what is typed or switched goes back out through `deps`. The app writes
 * numbers through the Edit panel's own path (`commitVectorField`, OS6).
 *
 * An input's `dataset.shown` is the text last written to it, as in the panel: the
 * commit uses it to tell which axis changed.
 */

import { setIfChanged } from './dom-write.js'

/** What each mode shows. `field` is the SOM's name for it. */
export const NUMBER_BOX_MODES = {
  translate: { field: 'translation', title: 'Move', unit: 'm', unitName: 'metres', snap: 'Snap to 0.25 m', axes: true, note: '' },
  rotate: { field: 'rotation', title: 'Rotate', unit: '°', unitName: 'degrees', snap: 'Snap to 15°', axes: true, note: '' },
  scale: { field: 'scale', title: 'Scale', unit: '×', unitName: 'times', snap: 'Snap to 0.1', axes: false, note: 'The white cube scales all three.' },
}

const MARGIN_PX = 10

/** The area two rects share. Rects are { x, y, w, h }. */
function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/**
 * Where the box goes: an edge of the view, clear of the page's own controls
 * (`fixed`: the stick, the corner icons, the world's name) first and of the
 * object second. The top spots come first: a phone's keyboard covers the bottom.
 * `current` is kept while it is clear of both, so the box doesn't hop about.
 *
 * @param {object} o
 * @param {{ w: number, h: number }} o.view
 * @param {{ w: number, h: number }} o.box
 * @param {{x: number, y: number, w: number, h: number}[]} [o.fixed]
 * @param {{x: number, y: number, w: number, h: number}|null} [o.object]
 * @param {{ x: number, y: number }|null} [o.current]
 * @returns {{ x: number, y: number }}
 */
export function numberBoxSpot({ view, box, fixed = [], object = null, current = null }) {
  const right = Math.max(0, view.w - box.w - MARGIN_PX)
  const bottom = Math.max(0, view.h - box.h - MARGIN_PX)
  const left = Math.min(MARGIN_PX, right)
  const top = Math.min(MARGIN_PX, bottom)
  const midX = Math.max(0, (view.w - box.w) / 2)
  const midY = Math.max(0, (view.h - box.h) / 2)
  const spots = [[right, top], [midX, top], [left, top]]
  // just under whatever holds the top (on a phone the world's name does)
  const under = fixed.filter((r) => r.y < view.h / 3).map((r) => r.y + r.h + MARGIN_PX).filter((y) => y <= bottom)
  for (const y of under) spots.push([right, y], [left, y])
  spots.push([right, midY], [left, midY], [midX, bottom], [right, bottom], [left, bottom])

  const cost = (x, y) => {
    const r = { x, y, w: box.w, h: box.h }
    return { fixed: fixed.reduce((sum, f) => sum + overlap(r, f), 0), object: object ? overlap(r, object) : 0 }
  }
  if (current && current.x <= right && current.y <= bottom) {
    const c = cost(current.x, current.y)
    if (c.fixed === 0 && c.object === 0) return { x: current.x, y: current.y }
  }
  let best = null
  for (const [x, y] of spots) {
    const c = cost(x, y)
    if (!best || c.fixed < best.c.fixed || (c.fixed === best.c.fixed && c.object < best.c.object)) best = { x, y, c }
  }
  return { x: best.x, y: best.y }
}

/** `el('button', { type: 'button' }, 'text')` */
function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text) e.textContent = text
  return e
}

/**
 * @param {object} deps
 * @param {HTMLElement} deps.parent
 * @param {(e: KeyboardEvent) => void} deps.onKey        the panel's own field keys (Enter, Escape)
 * @param {(field: string) => void} deps.onCommit        a number was typed
 * @param {() => void} deps.onLeave                      a field was left: show the object's numbers again
 * @param {(on: boolean) => void} deps.onSnap
 * @param {(space: 'world'|'local') => void} deps.onSpace
 * @param {() => void} deps.onClose
 * @param {() => number} deps.pageScale
 */
export function createNumberBox(deps) {
  const box = el('div', { id: 'number-box', role: 'group', hidden: '' })
  const head = el('div', { class: 'nb-head' })
  const title = el('span', { class: 'nb-title' })
  const close = el('button', { class: 'nb-close', type: 'button', 'aria-label': 'Close the numbers', title: 'Close' }, '✕')
  head.append(title, close)

  const row = el('div', { class: 'nb-row' })
  const inputs = ['X', 'Y', 'Z'].map((axis, i) => {
    const label = el('label', { class: `nb-axis nb-${axis.toLowerCase()}` })
    const input = el('input', { type: 'text', 'data-i': String(i), autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' })
    label.append(el('span', { 'aria-hidden': 'true' }, axis), input)
    row.append(label)
    return input
  })
  const unit = el('span', { class: 'nb-unit', 'aria-hidden': 'true' })
  row.append(unit)

  const check = (cls) => {
    const label = el('label', { class: `nb-check ${cls}` })
    const input = el('input', { type: 'checkbox' })
    const text = el('span')
    label.append(input, text)
    return { label, input, text }
  }
  const snap = check('nb-snap')
  const keep = check('nb-keep')
  keep.text.textContent = 'Keep proportions'
  keep.input.checked = true                    // OS-L7: on by default

  const axes = el('div', { class: 'nb-axes', role: 'group', 'aria-label': 'Handles follow' })
  const spaces = { world: el('button', { type: 'button', title: 'The handles follow the world’s directions' }, 'World'),
    local: el('button', { type: 'button', title: 'The handles follow the object’s own directions' }, 'Local') }
  axes.append(spaces.world, spaces.local)
  const options = el('div', { class: 'nb-options' })
  options.append(snap.label, keep.label, axes)
  const note = el('div', { class: 'nb-note' })
  const error = el('div', { class: 'nb-error', role: 'status' })
  box.append(head, row, options, note, error)
  deps.parent.append(box)

  let mode = null
  let spot = null

  close.addEventListener('click', () => deps.onClose())
  snap.input.addEventListener('change', () => deps.onSnap(snap.input.checked))
  for (const [space, button] of Object.entries(spaces)) button.addEventListener('click', () => deps.onSpace(space))
  for (const input of inputs) {
    input.addEventListener('keydown', deps.onKey)
    input.addEventListener('change', () => {
      // a phone's number pad may offer only a comma for the decimals
      if (mode === 'scale') input.value = input.value.trim().replace(/^(\d*),(\d+)$/, '$1.$2')
      deps.onCommit(NUMBER_BOX_MODES[mode].field)
    })
    // the object may have moved while the field was being typed in
    input.addEventListener('blur', () => deps.onLeave())
  }

  return {
    el: box,
    inputs,
    get open() { return !box.hidden },
    get keepProportions() { return keep.input.checked },

    /**
     * @param {object} s
     * @param {'translate'|'rotate'|'scale'} s.mode
     * @param {string[]} s.texts   the three numbers, as the panel words them
     * @param {boolean} s.snap
     * @param {'world'|'local'} s.space
     * @param {boolean} s.disabled
     */
    update(s) {
      const m = NUMBER_BOX_MODES[s.mode]
      if (mode !== s.mode) {
        mode = s.mode
        box.dataset.mode = mode
        box.setAttribute('aria-label', `${m.title}: the numbers`)
        title.textContent = m.title
        unit.textContent = m.unit
        snap.text.textContent = m.snap
        note.textContent = m.note
        keep.label.hidden = mode !== 'scale'
        axes.hidden = !m.axes
        inputs.forEach((input, i) => {
          input.setAttribute('aria-label', `${'XYZ'[i]}, ${m.unitName}`)
          // a number pad only where a minus sign is never needed: some have none
          input.setAttribute('inputmode', mode === 'scale' ? 'decimal' : 'text')
        })
      }
      inputs.forEach((input, i) => {
        setIfChanged(input, 'disabled', s.disabled)
        if (document.activeElement === input) return      // being typed in
        setIfChanged(input, 'value', s.texts[i])
        setIfChanged(input.dataset, 'shown', s.texts[i])
      })
      setIfChanged(snap.input, 'checked', s.snap)
      for (const [space, button] of Object.entries(spaces)) {
        const on = String(space === s.space)
        if (button.getAttribute('aria-pressed') !== on) button.setAttribute('aria-pressed', on)
      }
    },

    setError(text) { setIfChanged(error, 'textContent', text || '') },

    show() { box.hidden = false },
    hide() {
      if (box.contains(document.activeElement)) document.activeElement.blur()
      box.hidden = true
      spot = null
    },

    /** Put the box where `numberBoxSpot` says. `fixed` and `object` are in view px. */
    place({ fixed, object }) {
      if (box.hidden) return
      const k = 1 / deps.pageScale()                      // screen px whatever the page zoom
      box.style.transform = k === 1 ? '' : `scale(${k})`
      const view = { w: deps.parent.clientWidth, h: deps.parent.clientHeight }
      spot = numberBoxSpot({ view, box: { w: box.offsetWidth * k, h: box.offsetHeight * k }, fixed, object, current: spot })
      box.style.left = `${spot.x}px`
      box.style.top = `${spot.y}px`
    },
  }
}
