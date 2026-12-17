// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * object-halo.js — how an open ring, and Animation's group, follow what changes
 * (object-sections OS-L4; Claude Duet's S-1, S-3, N-1, N-4 and N-5, 2026-12-15).
 * A small stand-in for the page: only what the halo touches. The real page is
 * checked by devtasks/harness/checks/object-sections/os5.py.
 */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { panelState } from '../src/model-animation-panel.js'

// ── the stand-in ───────────────────────────────────────────────────────────
class Target {
  listeners = {}
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn) }
  fire(type, props = {}) {
    const e = { type, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...props }
    for (const fn of this.listeners[type] ?? []) fn(e)
    return e
  }
}
class El extends Target {
  attrs = {}; children = []; parent = null; inert = false; scrollTop = 0; text = ''
  style = { setProperty(k, v) { this[k] = v } }
  classList = {
    of: () => new Set((this.attrs.class ?? '').split(' ').filter(Boolean)),
    set: (s) => { this.attrs.class = [...s].join(' ') },
    add: (c) => { const s = this.classList.of(); s.add(c); this.classList.set(s) },
    remove: (c) => { const s = this.classList.of(); s.delete(c); this.classList.set(s) },
    contains: (c) => this.classList.of().has(c),
    toggle: (c, on) => (on ? this.classList.add(c) : this.classList.remove(c)),
  }
  dataset = new Proxy({}, { get: (_, k) => this.attrs[`data-${k}`], set: (_, k, v) => { this.attrs[`data-${k}`] = String(v); return true } })
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  removeAttribute(k) { delete this.attrs[k] }
  set className(v) { this.attrs.class = v }
  set title(v) { this.attrs.title = v }
  get title() { return this.attrs.title ?? '' }
  set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden }
  get hidden() { return 'hidden' in this.attrs }
  set textContent(v) { this.text = v }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join('') }
  append(...els) { for (const e of els) { e.parent = this; this.children.push(e) } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; if (document.activeElement === this) document.activeElement = document.body }
  contains(e) { for (let p = e; p; p = p.parent) if (p === this) return true; return false }
  get isConnected() { return document.body.contains(this) }
  matches(sel) {
    return sel.split(',').some((one) => [...one.trim().matchAll(/([.#])([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, kind, name, attr, val]) => (
      kind === '.' ? this.classList.contains(name) : kind === '#' ? this.attrs.id === name : attr in this.attrs && (val === undefined || this.attrs[attr] === val))))
  }
  closest(sel) { for (let p = this; p; p = p.parent) if (p.matches(sel)) return p; return null }
  all(sel) { return this.children.flatMap((c) => [...(c.matches(sel) ? [c] : []), ...c.all(sel)]) }
  querySelector(sel) { return this.all(sel)[0] ?? null }
  focus(opts) { document.activeElement = this; focuses.push(opts) }
  getBoundingClientRect() {
    if (this === view) return { left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700 }
    const left = parseFloat(this.style.left) || 0, top = parseFloat(this.style.top) || 0
    return { left: left - 27, top: top - 27, width: 54, height: 54, right: left + 27, bottom: top + 27 }
  }
  click() { this.fire('click') }
}
let frames, view, canvas, focuses
const step = (n = 1) => { for (let i = 0; i < n; i++) { const now = [...frames.values()]; frames.clear(); for (const f of now) f() } }
class Vector3 {
  set(x, y, z) { Object.assign(this, { x, y, z }); return this }
  project() { return this.set(this.x, this.y, 0.5) }
  applyMatrix4() { return this }
  copy(v) { return this.set(v.x, v.y, v.z) }
  clone() { return new Vector3().copy(this) }
}
class Box3 {
  setFromObject(o) { const { x, r } = o; this.min = { x: x - r, y: -r, z: -2 }; this.max = { x: x + r, y: r, z: -1 }; return this }
  isEmpty() { return false }
}

const CLIPS = ['Survey', 'Walk', 'Run']
const anim = (state, { clips = CLIPS, loop = false, waiting = false } = {}) => ({ ...panelState({ status: { state, clips }, loop, value: null }), waiting })

/** A halo over one object, `w.state` what the panel would say of it. */
async function makeHalo(state = {}) {
  frames = new Map(); focuses = []
  let id = 0
  globalThis.requestAnimationFrame = (f) => { frames.set(++id, f); return id }
  globalThis.cancelAnimationFrame = (i) => frames.delete(i)
  const doc = new Target()
  globalThis.document = doc
  doc.createElement = doc.createElementNS = () => new El()
  doc.body = new El(); doc.activeElement = doc.body
  doc.getElementById = (x) => doc.body.querySelector(`#${x}`)
  globalThis.window = Object.assign(new Target(), { innerWidth: 1000, innerHeight: 700 })
  view = new El(); canvas = new El(); view.append(canvas); doc.body.append(view)
  const { createObjectHalo } = await import('../src/object-halo.js')
  const node = { name: 'fox' }
  const w = {
    node, selected: node, runs: [], opened: 0, object: { x: 0, r: 0.2, updateWorldMatrix() {} },
    state: { mode: 'edit', name: 'fox', canDuplicate: true, canCopy: true, canDelete: true, canGroup: true, visible: true, animation: anim('stopped'), ...state },
    choices: CLIPS.map((c) => ({ value: c, label: c, current: c === 'Walk' })),
  }
  w.halo = createObjectHalo({
    THREE: { Vector3, Box3 }, viewportEl: view, canvas, clickSlop: 5, touchSlop: () => 10, pageScale: () => 1,
    camera: () => ({ near: 0.1, updateMatrixWorld() {} }),
    objectFor: (n) => (n ? w.object : null), currentSelection: () => w.selected,
    selectForHalo: () => { w.opened++; return 'edit' }, stateFor: () => w.state, reachFor: () => null,
    run: (...a) => { w.runs.push(a); w.onRun?.(...a) }, choicesFor: () => ({ note: '', choices: w.choices }),
    closeCornerHalo() {}, cornerHaloOpen: () => false, onHandle: () => false, resetTouch() {}, pick: () => null,
    setOutlineHidden() {}, canRename: () => false, onOpenChange: (...a) => { w.panel?.push(a) },
  })
  w.ringItem = (i) => view.querySelector(`.ohalo-item[data-id="${i}"]`)
  w.sub = () => doc.body.all('.ohalo-sub-item')
  w.subItem = (i) => w.sub().find((b) => b.dataset.id === i)
  w.usable = () => w.sub().filter((b) => b.getAttribute('aria-disabled') !== 'true').map((b) => b.dataset.id)
  w.places = () => w.sub().map((b) => `${b.dataset.id} ${b.style.left} ${b.style.top}`)
  w.openAnimation = () => { w.ringItem('animation').click(); step(2) }
  w.halo.openOn(node); step(2)
  w.opened = 0
  return w
}

let w
beforeEach(async () => { w = await makeHalo() })

// ── the ring, with nothing open over it ────────────────────────────────────
test('nothing changed: nothing is drawn again', () => {
  const before = view.all('.ohalo-item')
  step(40)
  assert.equal(w.opened, 0)
  assert.ok(view.all('.ohalo-item').every((b, i) => b === before[i]), 'the same buttons')
})

test('the same items, one changed: in place, the ring not opened again, the focus kept', () => {
  const b = w.ringItem('animation')
  w.ringItem('delete').focus()
  w.state.animation = anim('playing'); step(12)
  assert.equal(w.opened, 0)
  assert.ok(w.ringItem('animation') === b, 'the same button')
  assert.equal(document.activeElement.dataset.id, 'delete')
  w.openAnimation()
  assert.deepEqual(w.usable(), ['stop', 'loop', 'choose-clip'], 'and it opens as it is now')
})

test('other items: the ring is opened again, once, with the focus on the same item (N-5)', () => {
  w.ringItem('delete').focus()
  w.state.visible = false; step(40)
  assert.equal(w.opened, 1)
  assert.ok(w.ringItem('show') && !w.ringItem('hide'))
  assert.equal(document.activeElement.dataset.id, 'delete')
})

// ── Animation open ─────────────────────────────────────────────────────────
test('S-1: its items keep their places and their buttons, whatever the model does', () => {
  w.openAnimation()
  const places = w.places(), buttons = w.sub()
  assert.equal(places.length, 4)
  const states = [
    [anim('playing'), ['stop', 'loop', 'choose-clip']],
    [anim('ended'), ['play', 'stop', 'loop', 'choose-clip']],
    [anim('playing', { waiting: true }), []],
    [anim('stopped', { loop: true }), ['play', 'loop', 'choose-clip']],
  ]
  for (const [a, usable] of states) {
    w.state.animation = a; step(12)
    assert.deepEqual(w.places(), places)
    assert.ok(w.sub().every((b, i) => b === buttons[i]), 'the same buttons')
    assert.deepEqual(w.usable(), usable)
  }
  assert.equal(w.subItem('loop').getAttribute('aria-pressed'), 'true')
  assert.equal(w.opened, 0)
})

test('an item that is dimmed does nothing; Loop is sent with what its button showed (N-3)', () => {
  w.openAnimation()
  w.subItem('stop').click()
  assert.equal(w.runs.length, 0)
  w.state.animation = anim('stopped', { loop: true })   // changed, not drawn yet
  w.subItem('loop').click()
  assert.deepEqual([w.runs[0][0], w.runs[0][3]], ['loop', false])
})

test('the group follows its own action at once, and stays open', () => {
  w.openAnimation()
  w.onRun = () => { w.state.animation = anim('stopped', { waiting: true }) }
  w.subItem('play').click()
  assert.deepEqual(w.usable(), [])
  assert.equal(w.halo.depth, 1)
})

test('other clips: new buttons, the focus where it was', () => {
  w.openAnimation()
  w.subItem('loop').focus()
  w.state.animation = anim('stopped', { clips: ['Only'] }); step(12)
  assert.deepEqual(w.sub().map((b) => b.dataset.id), ['play', 'stop', 'loop'])
  assert.equal(document.activeElement, w.subItem('loop'))
  w.state.animation = null; step(24)
  assert.equal(w.halo.depth, 0, 'no clips at all: the group closes')
  assert.ok(w.halo.isOpen() && !w.ringItem('animation'), 'and the ring is drawn without it')
})

test('another group open: it waits until it is closed, as before', () => {
  w.ringItem('arrange').click(); step(2)
  const before = w.sub()
  w.state.visible = false; step(24)
  assert.ok(w.halo.depth === 1 && w.sub().every((b, i) => b === before[i]) && w.ringItem('hide'))
  w.halo.closeCards(); step(12)
  assert.ok(w.ringItem('show'))
})

// ── Behaviour open (OS-L3) ─────────────────────────────────────────────────
const beh = (more = {}) => ({ has: true, enabled: true, label: 'x', waiting: false, ...more })
test('Behaviour: Turn off becomes Turn on in the same place, the focus with it', () => {
  w.state.behavior = beh(); step(24)
  w.ringItem('behavior').click(); step(2)
  const places = w.sub().map((b) => `${b.style.left} ${b.style.top}`)
  w.onRun = () => { w.state.behavior = beh({ waiting: true }) }
  w.subItem('behavior-off').focus(); w.subItem('behavior-off').click()
  assert.deepEqual([w.runs[0][0], w.usable()], ['behavior-off', []])
  w.state.behavior = beh({ enabled: false }); step(12)
  assert.deepEqual(w.usable(), ['behavior-on', 'behavior-settings', 'behavior-import', 'behavior-remove'])
  assert.deepEqual(w.sub().map((b) => `${b.style.left} ${b.style.top}`), places)
  assert.equal(document.activeElement, w.subItem('behavior-on'))
})

test('Remove asks first: a tap removes nothing; the answer does, and the group then offers Add', () => {
  w.state.behavior = beh(); step(24)
  w.ringItem('behavior').click(); step(2)
  w.choices = [{ value: 'key', label: 'Remove it', danger: true }]
  w.subItem('behavior-remove').click()
  assert.equal(w.runs.length, 0)
  w.onRun = () => { w.state.behavior = beh({ has: false, enabled: false }) }
  document.body.all('.ohalo-choice')[0].click()
  assert.deepEqual([w.runs[0][0], w.runs[0][3]], ['behavior-remove', 'key'])
  assert.deepEqual(w.sub().map((b) => b.dataset.id), ['behavior-add', 'behavior-import'])
})

test('Settings…, Add… and Import… close the halo, and leave the Edit panel out of sight (§30)', () => {
  for (const [id, b] of [['behavior-settings', beh()], ['behavior-import', beh()], ['behavior-add', beh({ has: false })]]) {
    w.state.behavior = b; w.halo.openOn(w.node); step(2); w.panel = []; w.runs = []
    w.ringItem('behavior').click(); step(2)
    w.subItem(id).click()
    assert.ok(!w.halo.isOpen(), id)
    assert.equal(w.runs[0][0], id)
    assert.ok(w.panel.length > 0 && !w.panel.some(([open, how]) => open || how?.showPanel), id)
  }
})

// ── a press under way ──────────────────────────────────────────────────────
test('S-1: nothing is drawn again while a finger, a mouse button or Space is down on an item', () => {
  const presses = [
    [() => document.fire('pointerdown', { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 0, clientY: 0, target: w.ringItem('delete') }),
      () => document.fire('pointerup', { pointerType: 'touch', pointerId: 1 })],
    [() => document.fire('pointerdown', { pointerType: 'mouse', button: 0, target: w.ringItem('delete') }),
      () => document.fire('pointerup', { pointerType: 'mouse', button: 0 })],
    [() => document.fire('keydown', { key: ' ', target: w.ringItem('delete') }), () => document.fire('keyup', { key: ' ' })],
    [() => document.fire('pointerdown', { pointerType: 'mouse', button: 0, target: w.ringItem('delete') }), () => window.fire('blur')],
  ]
  for (const [down, up] of presses) {
    w.opened = 0
    down()
    w.state.visible = !w.state.visible; step(24)
    assert.equal(w.opened, 0, 'held')
    up(); step(12)
    assert.equal(w.opened, 1, 'and then drawn')
  }
})

// ── the selection, and where the halo stands ───────────────────────────────
test('N-1: the selection gone with a group open: all of it closes; another object: the ring goes there', () => {
  w.openAnimation()
  w.selected = { name: 'other' }; step(12)
  assert.ok(w.halo.isOpen() && w.halo.depth === 0)
  assert.equal(window.__objectHalo.node, 'other')
  w.openAnimation()
  w.selected = null; step(12)
  assert.ok(!w.halo.isOpen() && w.halo.depth === 0)
})

test('the halo stands still while Animation is open, and is let go after', () => {
  const at = () => `${w.ringItem('delete').style.left} ${w.ringItem('delete').style.top}`
  const first = at()
  w.openAnimation()
  w.object.x = 0.4; step(3)
  assert.equal(at(), first, 'held')
  w.halo.closeCards(); step(2)
  const moved = at()
  assert.notEqual(moved, first, 'let go')
  w.openAnimation()
  w.object.x = 0; step(3)
  assert.equal(at(), moved, 'held where it was opened')
})

// ── the list ───────────────────────────────────────────────────────────────
test('the list: the current clip has the focus and says so, without moving the page (N-4, N-6)', () => {
  w.openAnimation()
  w.subItem('choose-clip').click()
  const on = document.activeElement
  assert.equal(on.getAttribute('aria-current'), 'true')
  assert.equal(on.getAttribute('aria-label'), 'Walk (now)')
  assert.deepEqual(focuses.at(-1), { preventScroll: true })
  document.body.all('.ohalo-choice')[2].click()
  assert.deepEqual([w.runs[0][0], w.runs[0][3]], ['choose-clip', 'Run'])
  assert.equal(w.halo.depth, 1, 'back in Animation')
})

test('§35 — the press that opened a name\'s card does not open it again when it lifts', async () => {
  const label = document.getElementById('ohalo-label'), cards = () => document.body.all('.ohalo-card').length
  label.fire('click'); assert.equal(cards(), 1, 'a tap opens it')
  w.halo.closeCards()
  document.fire('pointerdown', { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 0, clientY: 0, target: label })
  await new Promise((r) => setTimeout(r, 600))
  assert.equal(cards(), 1, 'a long press opens it')
  label.fire('click'); assert.equal(cards(), 1, 'and its own click, with the finger down, does nothing')
  document.fire('pointerup', { pointerType: 'touch', pointerId: 1 })
  label.fire('click'); assert.equal(cards(), 1, 'nor just after')
})
