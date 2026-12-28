// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// halo-model.test.js — halos-1 R1, R7, R9–R11 (PREBRIEF-halos.md §4, §5):
// what the main halo and the world halo hold in each state, what stays on
// screen without opening anything, the planet's state, and the arc.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  youItems, worldItems, WORLD_EDIT_IDS, chipsFor, connectionOf, planetTitle, homeReason, commonsReason, hintsFor, arcLayout, addItems,
} from '../src/halo-model.js'

const ids = (items) => items.map((i) => i.id)
const guest = { signedIn: false, connection: 'off' }
const alice = { signedIn: true, userLabel: 'alice', connection: 'connected', worldName: 'Garden' }

describe('the main halo (you)', () => {
  test('a guest: sign in, go to, view; no saved worlds and no home (R7)', () => {
    const items = youItems(guest)
    assert.deepEqual(ids(items), ['account', 'goto', 'view'])
    assert.equal(items[0].label, 'Sign in')
  })
  test('signed in: account, my worlds, go to, view, home', () => {
    const items = youItems(alice)
    assert.deepEqual(ids(items), ['account', 'worlds', 'goto', 'view', 'home'])
    assert.equal(items[0].label, 'Account')
    assert.match(items[0].title, /alice/)
  })
  test('home is a verb (runs at once), the rest open sheets', () => {
    for (const i of youItems(alice)) assert.equal(i.kind, i.id === 'home' ? 'run' : 'sheet')
  })
  test('home is shown but off while you are home, with the reason as its title', () => {
    const home = youItems({ ...alice, atHome: true }).find((i) => i.id === 'home')
    assert.equal(home.enabled, false)
    assert.equal(home.title, 'You are in your home world')
  })
  test('home waits while a connect is under way', () => {
    assert.equal(homeReason({ ...alice, connection: 'connecting' }), 'Connecting…')
    assert.equal(homeReason({ ...alice, connecting: true }), 'Connecting…')
    assert.equal(homeReason({ ...alice, connection: 'off' }), null)
    assert.equal(homeReason(guest), 'Sign in to have a home world')
  })
})

describe('the world halo', () => {
  test('not connected: only This world', () => {
    const items = worldItems(guest)
    assert.deepEqual(ids(items), ['here'])
    assert.equal(items[0].title, 'Not in a world')
  })
  test('where you can edit: Edit, a verb (one tap), showing whether it is on', () => {
    const items = worldItems({ ...alice, editAllowed: true })
    assert.deepEqual(ids(items), ['here', 'edit'])
    assert.equal(items[1].label, 'Edit')
    assert.equal(items[1].kind, 'run')
    assert.equal(items[1].pressed, false)
    const on = worldItems({ ...alice, editAllowed: true, editOn: true })[1]
    assert.equal(on.pressed, true)
    assert.equal(on.title, 'Stop editing')
  })
  test('where you can only look: Inspect, in the same place, the same way', () => {
    const items = worldItems({ ...alice, inspectAllowed: true })
    assert.deepEqual(ids(items), ['here', 'edit'])
    assert.equal(items[1].label, 'Inspect')
    assert.equal(items[1].kind, 'run')
    assert.equal(worldItems({ ...alice, inspectAllowed: true, inspectOn: true })[1].pressed, true)
  })
  test('Edit wins when both are (wrongly) set: the app offers exactly one', () => {
    assert.equal(worldItems({ ...alice, editAllowed: true, inspectAllowed: true })[1].label, 'Edit')
  })
  test('Public and Delete only in one of your saved worlds (R7, small-fixes R13)', () => {
    assert.deepEqual(ids(worldItems({ ...alice, editAllowed: true, inOwnWorld: false })), ['here', 'edit'])
    const own = worldItems({ ...alice, editAllowed: true, inOwnWorld: true, inOwnWorldPublic: true })
    assert.deepEqual(ids(own), ['here', 'edit', 'visibility'])
    assert.equal(own[2].label, 'Public')
    assert.equal(worldItems({ ...alice, inOwnWorld: true })[1].label, 'Private')
  })
  test('a guest never gets Public and Delete, even if the list says so', () => {
    assert.deepEqual(ids(worldItems({ ...guest, connection: 'connected', inOwnWorld: true })), ['here'])
  })
})

describe('what stays on screen (R9–R11, and the DEV finding)', () => {
  test('nothing at all by default', () => {
    assert.deepEqual(chipsFor(guest), { undo: false, redo: false, done: null, clipboard: null })
  })
  test('Edit on: Undo, Redo and Done', () => {
    assert.deepEqual(chipsFor({ editOn: true }), { undo: true, redo: true, done: 'edit', clipboard: null })
  })
  test('Inspect on: Done alone (a phone has no Escape key)', () => {
    assert.deepEqual(chipsFor({ inspectOn: true }), { undo: false, redo: false, done: 'inspect', clipboard: null })
  })
  test('the clipboard shows whatever is copied, in or out of Edit', () => {
    assert.equal(chipsFor({ clipboardName: 'Lamp' }).clipboard, 'Lamp')
    assert.equal(chipsFor({ clipboardName: '' }).clipboard, null)
    assert.equal(chipsFor({ clipboardName: 42 }).clipboard, null)
  })
})

describe('the planet (HL-L4 (a))', () => {
  test('its state is the connection, unknown reads as off', () => {
    for (const c of ['off', 'connecting', 'connected', 'error']) assert.equal(connectionOf({ connection: c }), c)
    assert.equal(connectionOf({ connection: 'disconnected' }), 'off')
    assert.equal(connectionOf(undefined), 'off')
  })
  test('its title says it in plain words', () => {
    assert.equal(planetTitle(alice), 'This world: Garden')
    assert.equal(planetTitle({ connection: 'connected' }), 'This world (connected)')
    assert.equal(planetTitle({ connection: 'error' }), 'This world (the connection failed)')
    assert.equal(planetTitle(guest), 'This world (not connected)')
  })
})

describe('the arc (R4, the sketch §11)', () => {
  test('the items fan from left (π) to up (1.5π), evenly', () => {
    const { angles } = arcLayout(3)
    assert.equal(angles.length, 3)
    assert.ok(Math.abs(angles[0] - Math.PI) < 1e-9)
    assert.ok(Math.abs(angles[2] - Math.PI * 1.5) < 1e-9)
    assert.ok(Math.abs(angles[1] - Math.PI * 1.25) < 1e-9)
  })
  test("the gear's arc starts above straight left, to clear the planet", () => {
    assert.ok(arcLayout(5, { fromGear: true }).angles[0] > Math.PI)
  })
  test('neighbouring items never overlap: the radius grows with the count', () => {
    for (const fromGear of [false, true]) {
      for (let n = 2; n <= 9; n++) {
        const size = 54
        const { radius, angles } = arcLayout(n, { fromGear, size })
        const chord = 2 * radius * Math.sin((angles[1] - angles[0]) / 2)
        assert.ok(chord >= size, `n=${n} fromGear=${fromGear}: ${chord.toFixed(1)} < ${size}`)
      }
    }
  })
  test('one item sits in the middle of the arc; none gives none', () => {
    assert.ok(Math.abs(arcLayout(1).angles[0] - Math.PI * 1.25) < 1e-9)
    assert.deepEqual(arcLayout(0).angles, [])
  })
})

// ── halos-2 (PREBRIEF-halos-2.md §4, R17, R20, R25, R27) ───────────────────
import { objectItems, itemLabel, itemHalo, ringLayout, groupItem, isGroupItem, flatItems, groupRingLayout, itemsKey } from '../src/halo-model.js'

import { panelState } from '../src/model-animation-panel.js'

describe('the object halo (§4)', () => {
  const owner = { mode: 'edit', name: 'crate', canDuplicate: true, canCopy: true, canDelete: true, canGroup: true, visible: true }
  test('an owner: Arrange (HG3), the verbs, Delete last; no Details (§33)', () => {
    assert.deepEqual(ids(objectItems(owner)), ['arrange', 'duplicate', 'copy', 'group', 'hide', 'delete'])
  })
  test('HG3: Arrange is a pure group holding Move, Rotate and Scale', () => {
    const arrange = objectItems(owner)[0]
    assert.equal(isGroupItem(arrange), true)
    assert.equal(arrange.kind, 'group')
    assert.deepEqual(ids(arrange.items), ['move', 'rotate', 'scale'])
    assert.ok(arrange.items.every((i) => i.kind === 'run' && !isGroupItem(i)), 'its items have actions of their own')
    assert.deepEqual(ids(flatItems(objectItems(owner))).slice(0, 4), ['arrange', 'move', 'rotate', 'scale'])
  })
  test('R7: what can\'t be done is left out; a group; hidden; an action; far', () => {
    const s = { mode: 'edit', name: 'g', isGroup: true, canUngroup: true, visible: false, hasAction: true, showGoNear: true }
    assert.deepEqual(ids(objectItems(s)), ['arrange', 'grouping', 'show', 'use', 'near'])
  })
  test('no Visible checkbox: neither Hide nor Show', () => {
    assert.ok(!ids(objectItems({ mode: 'edit', visible: null })).some((i) => i === 'hide' || i === 'show'))
  })
  test('a visitor: About…, Copy, Go in, Use, Go near; nothing that edits', () => {
    const s = { mode: 'inspect', canCopy: true, isGroup: true, hasAction: true, showGoNear: true, canDelete: true, canDuplicate: true }
    assert.deepEqual(ids(objectItems(s)), ['about', 'copy', 'go-in', 'use', 'near'])
  })
  test('OS1: Grouping holds what applies, in order', () => {
    const grouping = (s) => objectItems(s).find((i) => i.id === 'grouping')
    const all = grouping({ ...owner, canUngroup: true, isGroup: true, canGoOut: true })
    assert.equal(isGroupItem(all), true)
    assert.deepEqual(ids(all.items), ['group', 'ungroup', 'go-in', 'go-out'])
    assert.deepEqual(ids(grouping({ ...owner, canGoOut: true }).items), ['group', 'go-out'], 'a part that isn\'t a group')
    assert.deepEqual(ids(objectItems({ ...owner, canGoOut: true })), ['arrange', 'duplicate', 'copy', 'grouping', 'hide', 'delete'], 'where Group was')
  })
  test('OS-L2: one of them alone is on the ring itself; none, nothing', () => {
    const of = (s) => ids(objectItems(s)).filter((i) => ['grouping', 'group', 'ungroup', 'go-in', 'go-out'].includes(i))
    assert.deepEqual(of(owner), ['group'])
    assert.deepEqual(of({ ...owner, canGroup: false, canGoOut: true }), ['go-out'])
    assert.deepEqual(of({ ...owner, canGroup: false }), [])
  })
  test('OS-D6: Add to comes after Group, opens a list, and never reaches a visitor', () => {
    const g = objectItems({ ...owner, canAddTo: true }).find((i) => i.id === 'grouping')
    assert.deepEqual(ids(g.items), ['group', 'add-to'], 'two of them: a group, even on a plain object')
    const add = g.items[1]
    assert.equal(itemLabel(add), 'Add to…')
    assert.ok(add.choose && add.drawing === 'add-to')
    const all = objectItems({ ...owner, canAddTo: true, canUngroup: true, isGroup: true, canGoOut: true }).find((i) => i.id === 'grouping')
    assert.deepEqual(ids(all.items), ['group', 'add-to', 'ungroup', 'go-in', 'go-out'])
    assert.ok(!flatItems(objectItems({ mode: 'inspect', name: 'x', canAddTo: true, isGroup: true, canGoOut: true })).some((i) => i.id === 'add-to'))
  })
  test('OS2: a visitor\'s Go in and Go out are in Grouping too, and nothing that edits', () => {
    const s = { mode: 'inspect', canCopy: true, isGroup: true, canGoOut: true, canGroup: true, canUngroup: true }
    assert.deepEqual(ids(objectItems(s)), ['about', 'copy', 'grouping'])
    assert.deepEqual(ids(objectItems(s)[2].items), ['go-in', 'go-out'])
  })
  // the controls' `offered()` for each state, as model-animation-panel.js gives it
  const anim = (state, more = {}) => {
    const { clips = ['Survey', 'Walk', 'Run'], value = null, loop = false, waiting = false } = more
    return { ...panelState({ status: { state, clips }, value, loop }), waiting }
  }
  const animation = (a) => objectItems({ ...owner, animation: a }).find((i) => i.id === 'animation')
  test('OS-L4: a model with clips has Animation, after Hide; nothing else does', () => {
    assert.deepEqual(ids(objectItems({ ...owner, animation: anim('stopped') })), ['arrange', 'duplicate', 'copy', 'group', 'hide', 'animation', 'delete'])
    for (const none of [null, undefined, anim('loading', { clips: [] }), anim('no-clips', { clips: [] })]) {
      assert.deepEqual(ids(objectItems({ ...owner, animation: none })), ids(objectItems(owner)))
    }
    assert.ok(!flatItems(objectItems({ mode: 'inspect', canCopy: true, animation: anim('stopped') })).some((i) => i.id === 'play'), 'never a visitor\'s')
  })
  test('OS-L4, Duet\'s S-1: always the same four; what the panel would disable is dimmed', () => {
    const usable = { stopped: ['play', 'loop', 'choose-clip'], playing: ['stop', 'loop', 'choose-clip'], ended: ['play', 'stop', 'loop', 'choose-clip'], 'clip-missing': ['play', 'stop', 'loop', 'choose-clip'] }
    for (const [state, want] of Object.entries(usable)) {
      const { items } = animation(anim(state))
      assert.deepEqual(ids(items), ['play', 'stop', 'loop', 'choose-clip'], state)
      assert.deepEqual(ids(items.filter((i) => i.enabled)), want, state)
    }
  })
  test('OS-L4: one clip: nothing to choose; none, but saved as playing: Stop alone, on the ring', () => {
    assert.deepEqual(ids(animation(anim('stopped', { clips: ['Only'] })).items), ['play', 'stop', 'loop'])
    const s = objectItems({ ...owner, animation: anim('no-clips', { clips: [], value: { clip: 'Gone', playing: true } }) })
    assert.ok(ids(s).includes('stop') && !ids(s).includes('animation'))
  })
  test('OS-L4: Loop says whether it is on; while an answer is out all are there, none usable', () => {
    const loop = (a) => animation(a).items.find((i) => i.id === 'loop').pressed
    assert.equal(loop(anim('stopped')), false)
    assert.equal(loop(anim('stopped', { loop: true })), true)
    const out = animation(anim('stopped', { waiting: true }))
    assert.deepEqual(ids(out.items), ['play', 'stop', 'loop', 'choose-clip'])
    assert.ok(out.items.every((i) => i.enabled === false) && out.enabled, 'the group itself still opens')
  })
  test('OS-L4: a very long clip id is cut short in a title', () => {
    const play = animation(anim('stopped', { clips: ['x'.repeat(300), 'b'] })).items[0]
    assert.ok(play.title.length < 60)
  })
  test('itemsKey changes with what is drawn, inside groups too, and only then', () => {
    const key = (a) => itemsKey(objectItems({ ...owner, animation: a }))
    assert.equal(key(anim('stopped')), key(anim('stopped')))
    const all = [anim('stopped'), anim('playing'), anim('ended'), anim('stopped', { loop: true }), anim('stopped', { waiting: true }), null]
    assert.equal(new Set(all.map(key)).size, all.length)
  })
  // the form's `offered()`, as behavior-form.js gives it
  const beh = (more = {}) => ({ has: true, enabled: true, label: 'On select: show or hide', waiting: false, ...more })
  const none = { has: false, enabled: false, label: '', waiting: false }
  const behavior = (b) => objectItems({ ...owner, behavior: b }).find((i) => i.id === 'behavior')
  test('OS-L3: Behaviour is after Animation, in Edit only, and only where the form is open', () => {
    const s = { ...owner, animation: anim('stopped'), behavior: beh(), hasAction: true }
    assert.deepEqual(ids(objectItems(s)), ['arrange', 'duplicate', 'copy', 'group', 'hide', 'animation', 'behavior', 'use', 'delete'])
    assert.equal(behavior(null), undefined)
    assert.ok(!flatItems(objectItems({ ...s, mode: 'inspect' })).some((i) => i.id.startsWith('behavior')), 'never a visitor\'s')
  })
  test('OS-L3: with one: off or on, Settings…, Import…, Remove…; with none: Add…, Import…', () => {
    assert.deepEqual(behavior(beh()).items.map(itemLabel), ['Turn off', 'Settings…', 'Import…', 'Remove…'])
    assert.deepEqual(behavior(beh({ enabled: false })).items.map(itemLabel), ['Turn on', 'Settings…', 'Import…', 'Remove…'])
    assert.deepEqual(behavior(none).items.map(itemLabel), ['Add…', 'Import…'])
    assert.deepEqual(ids(behavior(beh()).items), ['behavior-off', 'behavior-settings', 'behavior-import', 'behavior-remove'])
    assert.ok(behavior(beh()).items.at(-1).choose, 'Remove asks first')
  })
  test('OS-L3: while an answer is out all are dimmed, and the group still opens; a change is drawn', () => {
    const out = behavior(beh({ waiting: true }))
    assert.ok(out.enabled && out.items.length === 4 && out.items.every((i) => i.enabled === false))
    const all = [beh(), beh({ enabled: false }), beh({ waiting: true }), beh({ label: 'Custom graph' }), none, null]
    assert.equal(new Set(all.map((b) => itemsKey(objectItems({ ...owner, behavior: b })))).size, all.length)
  })
  test('OS-L5: Destination is a plain item, on a teleporter only, in Edit only, dimmed while it can’t be changed', () => {
    const s = { ...owner, behavior: none, destination: { label: 'me / room', waiting: false } }
    assert.deepEqual(ids(objectItems(s)), ['arrange', 'duplicate', 'copy', 'group', 'hide', 'behavior', 'destination', 'delete'])
    const d = (more) => objectItems({ ...s, ...more }).find((i) => i.id === 'destination')
    assert.equal(itemLabel(d()), 'Goes to…')
    assert.match(d().title, /me \/ room/)
    assert.ok(!isGroupItem(d()) && d().enabled)
    assert.equal(d({ destination: { label: 'me / room', waiting: true } }).enabled, false)
    const shared = d({ destination: { label: 'me / room', waiting: false, problem: 'Another node has the same name' } })
    assert.deepEqual([shared.enabled, shared.title], [true, 'Another node has the same name'], 'N-7: there, and a tap says why not')
    assert.equal(d({ destination: null }), undefined)
    assert.equal(d({ mode: 'inspect' }), undefined, 'never a visitor\'s')
    assert.notEqual(itemsKey([d()]), itemsKey([d({ destination: { label: 'Commons', waiting: false } })]), 'another destination is drawn')
  })
  test('no mode: no items', () => {
    assert.deepEqual(objectItems({}), [])
  })
  test('R20: an item that opens something carries "…"', () => {
    const items = objectItems({ ...owner, destination: { label: 'The commons', waiting: false } })
    assert.equal(itemLabel(items.find((i) => i.id === 'destination')), 'Goes to…')
    assert.equal(itemLabel(flatItems(items).find((i) => i.id === 'move')), 'Move')
    assert.equal(itemLabel(items.find((i) => i.id === 'arrange')), 'Arrange', 'a group carries no "…": its mark says it holds more')
    assert.equal(itemLabel(youItems(alice)[0]), 'Account…')
  })
})

describe('the world halo while editing (§33)', () => {
  const editing = { ...alice, editAllowed: true, editOn: true, add: { blocked: false, library: true, groups: true }, sky: { now: 'None', enabled: true } }
  test('lights and cameras are a list, after the sky, named for what there is, where you can edit', () => {
    const items = worldItems({ ...editing, unseen: { label: 'Lights' } })
    assert.deepEqual(ids(items), ['here', 'edit', 'add-group', 'sky', 'unseen'])
    assert.equal(itemLabel(items.at(-1)), 'Lights…'); assert.equal(items.at(-1).choose, true)
    assert.ok(!ids(worldItems({ ...editing, unseen: null })).includes('unseen'), 'none: left out (R7)')
    assert.ok(ids(worldItems({ ...editing, editOn: false, unseen: { label: 'Lights' } })).includes('unseen'), 'halo-small A: before Edit is on')
    assert.ok(!ids(worldItems({ ...editing, editOn: false, editAllowed: false, unseen: { label: 'Lights' } })).includes('unseen'))
  })
  test('one list of ids: every editing item the halo has, and no other', () => {
    const all = flatItems(worldItems({ ...editing, unseen: { label: 'Lights' } })).map((i) => i.id)
    assert.deepEqual(all.filter((id) => !['here', 'edit', 'add-group'].includes(id)).sort(), [...WORLD_EDIT_IDS].sort())
  })
})

describe('item halos (R27)', () => {
  test('an item\'s halo: its name and its note', () => {
    const h = itemHalo({ label: 'Duplicate', title: 'Make a copy of it here', kind: 'run' })
    assert.deepEqual(h, { label: 'Duplicate', note: 'Make a copy of it here', items: [], about: [] })
  })
  test('a sheet item says it opens more', () => {
    assert.match(itemHalo({ label: 'Goes to', title: 'Its destination', kind: 'sheet' }).note, /opens more/)
  })
  test('HG1: a group\'s halo is its name, its note and its items', () => {
    const g = groupItem('arrange', '◈', 'Arrange', 'Everything that places it', [{ id: 'move', label: 'Move' }, { id: 'rotate', label: 'Rotate' }])
    const h = itemHalo(g)
    assert.equal(h.label, 'Arrange')
    assert.equal(h.note, 'Everything that places it')
    assert.deepEqual(ids(h.items), ['move', 'rotate'])
    h.items.push({ id: 'x' })
    assert.equal(g.items.length, 2, 'the halo holds a copy of the list')
  })
  test('an object\'s label: Rename… for someone who may edit, not for a visitor', () => {
    assert.deepEqual(ids(itemHalo({ label: 'crate' }, { isObjectLabel: true, canRename: true }).items), ['rename'])
    assert.deepEqual(itemHalo({ label: 'crate' }, { isObjectLabel: true }).items, [])
  })
  test('§33: an object\'s label says what is known of it; an item\'s halo never does', () => {
    const about = ['Made by Alice, it says']
    const h = itemHalo({ label: 'crate' }, { isObjectLabel: true, about })
    assert.deepEqual(h.about, about); assert.notEqual(h.about, about, 'a copy')
    assert.deepEqual(itemHalo({ label: 'Copy' }, { about }).about, [])
  })
})

describe('the ring (R17, R25, R26)', () => {
  const view = { w: 1280, h: 800 }
  const small = { minX: 600, minY: 380, maxX: 640, maxY: 420 }
  test('a small object: centred on it, at least the minimum, items apart', () => {
    const L = ringLayout({ n: 9, box: small, view })
    assert.equal(L.big, false)
    assert.ok(Math.abs(L.cx - 620) < 1e-9 && Math.abs(L.cy - 400) < 1e-9)
    const d = Math.hypot(L.points[0].x - L.points[1].x, L.points[0].y - L.points[1].y)
    assert.ok(d >= 62 - 1e-9, `neighbours ${d} apart`)
  })
  test('a tiny far object still gets the minimum (HL-L13)', () => {
    const L = ringLayout({ n: 9, box: { minX: 640, minY: 400, maxX: 641, maxY: 401 }, view })
    assert.ok(L.R >= (62 / (2 * Math.sin(Math.PI / 9))) - 1e-9)
  })
  test('a big object: the maximum, centred on the click (§11a note 3)', () => {
    const L = ringLayout({ n: 6, box: { minX: -500, minY: 300, maxX: 1800, maxY: 1200 }, view, click: { x: 300, y: 500 }, maxR: 150 })
    assert.equal(L.big, true)
    assert.equal(L.R, 150)
    assert.deepEqual([L.cx, L.cy], [300, 500])
    assert.deepEqual([L.hole.x, L.hole.y], [300, 500])
  })
  test('kept on screen at an edge, label included', () => {
    const L = ringLayout({ n: 9, box: { minX: 1270, minY: 0, maxX: 1290, maxY: 10 }, view })
    for (const p of L.points) assert.ok(p.x - 27 >= 0 && p.x + 27 <= 1280 && p.y - 27 >= 0 && p.y + 27 <= 800, JSON.stringify(p))
    assert.ok(L.label.y >= 12 && L.label.y <= 788)
  })
  test('the label goes below when there is no room above', () => {
    const L = ringLayout({ n: 4, box: { minX: 600, minY: 0, maxX: 620, maxY: 20 }, view: { w: 1280, h: 400 } })
    assert.ok(L.label.y > L.cy)
  })
  test('a phone held upright: on screen', () => {
    const L = ringLayout({ n: 10, box: { minX: 300, minY: 560, maxX: 360, maxY: 640 }, view: { w: 390, h: 844 } })
    for (const p of L.points) assert.ok(p.x - 27 >= 0 && p.x + 27 <= 390, JSON.stringify(p))
  })
})

describe('a group\'s small ring (HG2)', () => {
  const near = (a, b) => Math.abs(a - b) < 1e-6
  test('three items fan out away from the object, clear of the item and its mark', () => {
    const L = groupRingLayout({ n: 3, at: { x: 200, y: 100 }, from: { x: 200, y: 300 } })
    assert.equal(L.around, false)
    assert.equal(L.points.length, 3)
    assert.ok(L.r >= 54 + 12 - 4, `far enough out: ${L.r}`)
    for (const p of L.points) assert.ok(p.y < 100 + 1e-6, 'all on the side away from the object (above it)')
    assert.ok(near(L.points[1].x, 200) && near(L.points[1].y, 100 - L.r), 'the middle one straight out')
    assert.ok(L.label.y > 100, 'the label on the object\'s side')
  })
  test('items never overlap one another', () => {
    for (const n of [2, 3, 4, 5, 6, 8, 12]) {
      const { points } = groupRingLayout({ n, at: { x: 0, y: 0 }, from: { x: 0, y: 200 } })
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)
        assert.ok(d >= 54 + 8 - 1e-6, `${n} items: ${i} and ${j} are ${d.toFixed(1)} apart`)
      }
    }
  })
  test('more than fit in the fan go all the way round (the operator, ~20:12 PT)', () => {
    assert.equal(groupRingLayout({ n: 4, at: { x: 0, y: 0 }, from: { x: 0, y: 200 } }).around, false)
    const L = groupRingLayout({ n: 6, at: { x: 0, y: 0 }, from: { x: 0, y: 200 } })
    assert.equal(L.around, true)
    assert.ok(L.points.some((p) => p.y > 0) && L.points.some((p) => p.y < 0), 'on both sides of the item')
  })
  test('the fan faces away from the object whichever side the group sits on', () => {
    const L = groupRingLayout({ n: 3, at: { x: 300, y: 200 }, from: { x: 100, y: 200 } })
    for (const p of L.points) assert.ok(p.x > 300 - 1e-6, 'to the right, away from the object')
  })
  test('nothing to show: no points', () => {
    assert.deepEqual(groupRingLayout({ n: 0, at: { x: 0, y: 0 }, from: { x: 0, y: 1 } }).points, [])
  })
})

describe('the small ring stays on the view (the fresh check\'s M-1)', () => {
  const VIEW = { w: 1280, h: 800 }
  const on = (p, size = 54, edge = 10, v = VIEW) => p.x >= size / 2 + edge - 1e-6 && p.y >= size / 2 + edge - 1e-6 && p.x <= v.w - size / 2 - edge + 1e-6 && p.y <= v.h - size / 2 - edge + 1e-6
  test('the review\'s case: Arrange 37 px from the top fans down, every item on the view', () => {
    const L = groupRingLayout({ n: 3, at: { x: 640, y: 37 }, from: { x: 640, y: 129 }, view: VIEW })
    assert.ok(L.points.every((p) => on(p)), JSON.stringify(L.points))
    assert.ok(L.turned !== 0, 'turned from straight up')
    assert.ok(L.label.y >= 12 && L.label.y <= VIEW.h - 12)
  })
  test('the nearest turn that fits: near the top-left corner it turns no further than it must', () => {
    const L = groupRingLayout({ n: 3, at: { x: 120, y: 60 }, from: { x: 120, y: 200 }, view: VIEW })
    assert.ok(L.points.every((p) => on(p)), JSON.stringify(L.points))
    assert.ok(Math.abs(L.turned) < Math.PI, `turned ${L.turned}`)
  })
  test('with room, nothing turns (as before)', () => {
    const L = groupRingLayout({ n: 3, at: { x: 640, y: 300 }, from: { x: 640, y: 450 }, view: VIEW })
    assert.equal(L.turned, 0)
  })
  test('phone portrait, an object near the top: on the view', () => {
    const v = { w: 390, h: 844 }
    const L = groupRingLayout({ n: 3, at: { x: 195, y: 37 }, from: { x: 195, y: 170 }, view: v })
    assert.ok(L.points.every((p) => on(p, 54, 10, v)), JSON.stringify(L.points))
  })
  test('five (Grouping with Add to): on the view and apart, wherever the item is, on a phone and a laptop', () => {
    for (const v of [{ w: 390, h: 844 }, { w: 844, h: 390 }, VIEW]) {
      for (let x = 37; x <= v.w - 37; x += 10) for (let y = 37; y <= v.h - 37; y += 10) {
        const { points } = groupRingLayout({ n: 5, at: { x, y }, from: { x: v.w / 2, y: v.h / 2 }, view: v })
        assert.ok(points.every((p) => on(p, 54, 10, v)), `off the view at ${x}, ${y} of ${v.w} × ${v.h}`)
        for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
          const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)
          assert.ok(d >= 54, `${i} and ${j} are ${d.toFixed(1)} apart at ${x}, ${y} of ${v.w} × ${v.h}`)
        }
      }
    }
  })
  test('N-9: the group’s name never covers an item, nor leaves the view; it goes when there is no room', () => {
    const name = { w: 90, h: 26 }
    let shown = 0, all = 0
    for (const v of [{ w: 390, h: 844 }, { w: 844, h: 390 }, VIEW]) for (const n of [2, 3, 5, 8]) {
      for (let x = 37; x <= v.w - 37; x += 30) for (let y = 37; y <= v.h - 37; y += 30) {
        const at = { x, y }
        const { points, label } = groupRingLayout({ n, at, from: { x: v.w / 2, y: v.h / 2 }, view: v, name })
        all += 1
        if (!label) continue
        shown += 1
        assert.ok(label.x >= 45 && label.x <= v.w - 45 && label.y >= 13 && label.y <= v.h - 13, `off the view at ${x}, ${y}`)
        for (const p of [at, ...points]) {
          const dx = Math.max(0, Math.abs(p.x - label.x) - 45), dy = Math.max(0, Math.abs(p.y - label.y) - 13)
          assert.ok(Math.hypot(dx, dy) >= 25.9, `${n} items: over one at ${x}, ${y} of ${v.w} × ${v.h}`)
        }
      }
    }
    assert.ok(shown / all > 0.8, `shown ${shown} of ${all}`)
  })
  test('five in the open still go all the way round (the operator’s choice)', () => {
    assert.equal(groupRingLayout({ n: 5, at: { x: 640, y: 300 }, from: { x: 640, y: 450 }, view: VIEW }).around, true)
  })
  test('a lot of items near an edge: on the view', () => {
    const L = groupRingLayout({ n: 8, at: { x: 40, y: 40 }, from: { x: 300, y: 300 }, view: VIEW })
    assert.ok(L.points.every((p) => on(p)), JSON.stringify(L.points))
  })
})

test('S-3 (fresh check): an item with an action that also holds items shows them in its halo', () => {
  const h = itemHalo({ id: 'use', label: 'Use', title: 'Do it', kind: 'run', items: [{ id: 'a' }] })
  assert.deepEqual(h.items.map((i) => i.id), ['a'])
})

describe('object-sections §22 — Add and Sky, in the planet’s halo', () => {
  const all = { blocked: false, library: true, groups: true }
  const editing = { ...alice, editAllowed: true, editOn: true, inOwnWorld: true, add: all, sky: { now: 'Dusk', enabled: true } }
  test('wherever you can edit, Edit on or not (halo-small A), after Edit', () => {
    assert.deepEqual(ids(worldItems(editing)), ['here', 'edit', 'add-group', 'sky', 'visibility'])
    assert.deepEqual(ids(worldItems({ ...editing, editOn: false })), ['here', 'edit', 'add-group', 'sky', 'visibility'])
    assert.deepEqual(ids(worldItems({ ...editing, editOn: false, editAllowed: false, inspectAllowed: true })), ['here', 'edit', 'visibility'], 'whatever else the state says')
    assert.deepEqual(ids(worldItems({ ...editing, sky: null })), ['here', 'edit', 'add-group', 'visibility'], 'no skies to choose from')
  })
  test('Add is a group of six; the library and empty groups only where they can be used', () => {
    const [add] = addItems(all)
    assert.ok(isGroupItem(add) && add.live)
    assert.deepEqual(ids(add.items), ['add-shape', 'add-teleporter', 'add-model', 'add-note', 'add-library', 'add-empty'])
    assert.deepEqual(add.items.map(itemLabel), ['Shape…', 'Teleporter…', 'Upload…', 'Note…', 'Library…', 'Group…'])
    assert.deepEqual(add.items.filter((i) => i.choose).map((i) => i.id), ['add-shape', 'add-empty'], 'the two lists')
    assert.deepEqual(ids(addItems({ ...all, library: false, groups: false })[0].items), ['add-shape', 'add-teleporter', 'add-model', 'add-note'])
    assert.deepEqual(addItems(null), [])
  })
  test('while another change is out they are dimmed, and the halo is told', () => {
    const free = worldItems(editing), held = worldItems({ ...editing, add: { ...all, blocked: true } })
    const add = held.find((i) => i.id === 'add-group')
    assert.ok(add.enabled, 'the group still opens')
    assert.ok(add.items.every((i) => !i.enabled))
    assert.notEqual(itemsKey(free), itemsKey(held))
  })
  test('Sky says which, and waits for its answer', () => {
    const sky = worldItems({ ...editing, sky: { now: 'Dusk', enabled: false } }).find((i) => i.id === 'sky')
    assert.match(sky.title, /Now: Dusk/)
    assert.equal(sky.enabled, false)
    assert.equal(sky.choose, true)
  })
  test('an arc of five keeps its items apart', () => {
    const { radius, angles } = arcLayout(5)
    assert.ok(2 * radius * Math.sin((angles[1] - angles[0]) / 2) >= 58 - 1e-6)
  })
})

describe('halo-small — Commons, and the bubbles in an empty home', () => {
  const here = { ...alice, commons: true }
  const item = (s) => youItems(s).find((i) => i.id === 'commons')
  test('Commons: last, for a visitor without an account too; left out where the page has no server', () => {
    assert.equal(ids(youItems(here)).at(-1), 'commons'); assert.equal(ids(youItems({ ...guest, commons: true })).at(-1), 'commons')
    assert.equal(item(here).kind, 'run'); assert.equal(item(here).enabled, true)
    assert.equal(item(alice), undefined)
  })
  test('dimmed, with the reason, when already there or connecting', () => {
    assert.equal(commonsReason({ ...here, atCommons: true }), 'You are in the commons')
    assert.equal(item({ ...here, atCommons: true }).enabled, false)
    assert.equal(item({ ...here, connection: 'connecting' }).title, 'Connecting…')
  })
  const home = { ...here, atHome: true, homeEmpty: true, editAllowed: true }, none = { you: null, world: null }
  test('the bubbles: in an empty home, one for each icon', () => {
    assert.deepEqual(hintsFor(home), { you: 'Visit the commons from here', world: 'Add something from here' })
    assert.deepEqual(hintsFor({ ...home, commons: false }).you, null); assert.equal(hintsFor({ ...home, editAllowed: false }).world, null)
  })
  test('none once something is there, elsewhere, while editing, or beside the clipboard', () => {
    for (const s of [{ homeEmpty: false }, { atHome: false }, { editOn: true }, { clipboardName: 'crate' }]) assert.deepEqual(hintsFor({ ...home, ...s }), none)
  })
})

describe('edit-mode: Edit that came on by itself', () => {
  const edit = (s) => worldItems({ connection: 'connected', editAllowed: true, ...s }).find((i) => i.id === 'edit')
  test('EM4: the Edit item isn’t pressed, and says that a press keeps it', () => {
    assert.deepEqual([edit({ editOn: true, editAuto: true }).pressed, edit({ editOn: true, editAuto: true }).title], [false, 'Keep Edit on until Done'])
    assert.deepEqual([edit({ editOn: true, editAuto: true }).label, edit({ editOn: true }).label, edit({}).label], ['Keep editing', 'Edit', 'Edit'])
    assert.deepEqual([edit({ editOn: true }).pressed, edit({ editOn: true }).title], [true, 'Stop editing'])
  })
  test('EM8: no Done while Edit is on by itself; “Keep editing” brings it', () => {
    assert.deepEqual(chipsFor({ editOn: true, editAuto: true }), { undo: true, redo: true, done: null, clipboard: null })
    assert.equal(chipsFor({ editOn: true, editAuto: false }).done, 'edit')
  })
  test('EM5: Undo and Redo stay without Done; the bubbles make way', () => {
    assert.deepEqual(chipsFor({ undoable: true }), { undo: true, redo: true, done: null, clipboard: null })
    assert.deepEqual(hintsFor({ homeEmpty: true, atHome: true, commons: true, editAllowed: true, undoable: true }), { you: null, world: null })
  })
})
