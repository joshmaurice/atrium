// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// halo-model.test.js — halos-1 R1, R7, R9–R11 (PREBRIEF-halos.md §4, §5):
// what the main halo and the world halo hold in each state, what stays on
// screen without opening anything, the planet's state, and the arc.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  youItems, worldItems, chipsFor, connectionOf, planetTitle, homeReason, arcLayout,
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
