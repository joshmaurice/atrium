// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * halo-model.js — what each halo holds, from plain state
 * (devtasks/PREBRIEF-halos.md, halos-1 R1 and R7). Pure: no DOM, no three.js,
 * so it is testable in Node.
 *
 * A halo's CONTENT is decided here; its LAYOUT (an arc from the corner, a
 * sheet, later a ring or a VR layout) is `halo-view.js`'s. The same items can
 * be laid out any way.
 *
 * Levels (§1): `you` (the main halo, opened by the gear) and `world` (the
 * world's halo, opened by the ringed planet). The object halo is H2.
 *
 * An item is `{ id, icon, label, title, kind, enabled }`:
 *   - `kind: 'sheet'` opens the item's sheet (a section of moved controls);
 *   - `kind: 'run'` is a verb that runs at once (Home; Edit or Inspect, which
 *     also carry `pressed`, whether their mode is on).
 * R7 — an item with nothing to offer in this state is LEFT OUT, not greyed:
 * a guest has no saved worlds and no home; a world that isn't one of your saved
 * worlds has no Public or Delete for you. An item that can't run right now but
 * belongs here (Home while you are home) is shown with `enabled: false` and a
 * title saying why.
 */

/** The connection states the planet shows (HL-L4 (a)), from `#statusDot`'s classes. */
export const CONNECTION_STATES = Object.freeze(['off', 'connecting', 'connected', 'error'])

/**
 * @typedef {object} HaloState
 * @property {boolean} signedIn        a user is signed in on this page
 * @property {string}  [userLabel]     their display name or username
 * @property {string}  connection      one of CONNECTION_STATES
 * @property {boolean} editAllowed     Edit is offered in this world (`canEditNow()`)
 * @property {boolean} inspectAllowed  Inspect is offered (`canInspectNow()`)
 * @property {boolean} editOn          Edit mode is on
 * @property {boolean} inspectOn       Inspect mode is on
 * @property {boolean} inOwnWorld      the tab is in one of the user's saved worlds (small-fixes R13)
 * @property {boolean} [inOwnWorldPublic] that world is public
 * @property {boolean} atHome          the tab is in the user's home world
 * @property {boolean} [connecting]    a connect is under way (Home waits)
 * @property {string|null} clipboardName  the copied object's name, or null
 * @property {string}  [worldName]     the world's name, as the HUD shows it
 */

/** @param {any} v */
const bool = (v) => v === true

/**
 * The main halo's items (§4, "about you").
 * @param {HaloState} s
 */
export function youItems(s) {
  const signedIn = bool(s?.signedIn)
  const items = [
    {
      id: 'account', icon: '👤', kind: 'sheet', enabled: true,
      label: signedIn ? 'Account' : 'Sign in',
      title: signedIn ? `Signed in as ${s.userLabel || 'you'}` : 'Sign in or register',
    },
  ]
  if (signedIn) {
    items.push({ id: 'worlds', icon: '🗂️', kind: 'sheet', enabled: true, label: 'My worlds', title: 'Open or create one of your worlds' })
  }
  items.push({ id: 'goto', icon: '🧭', kind: 'sheet', enabled: true, label: 'Go to', title: 'Go to a world or open a file by its address' })
  items.push({ id: 'view', icon: '👁️', kind: 'sheet', enabled: true, label: 'View', title: 'How you look around' })
  if (signedIn) {
    const reason = homeReason(s)
    items.push({ id: 'home', icon: '🏠', kind: 'run', enabled: !reason, label: 'Home', title: reason ?? 'Go to your home world' })
  }
  return items
}

/** Why Home can't run now, or null. */
export function homeReason(s) {
  if (!bool(s?.signedIn)) return 'Sign in to have a home world'
  if (bool(s?.atHome)) return 'You are in your home world'
  if (bool(s?.connecting) || s?.connection === 'connecting') return 'Connecting…'
  return null
}

/**
 * The world halo's items (§4, "about the world you're in").
 * @param {HaloState} s
 */
export function worldItems(s) {
  const connected = s?.connection === 'connected'
  const items = [
    { id: 'here', icon: '📍', kind: 'sheet', enabled: true, label: 'This world', title: connected ? (s.worldName || 'This world') : 'Not in a world' },
  ]
  // Edit or Inspect is a verb: one tap turns the mode on, the same item (or
  // Done) turns it off (the operator at DEV, 2026-12-11). `pressed` shows it.
  if (bool(s?.editAllowed)) {
    const on = bool(s?.editOn)
    items.push({ id: 'edit', icon: '✏️', kind: 'run', enabled: true, pressed: on, label: 'Edit', title: on ? 'Stop editing' : 'Edit this world' })
  } else if (bool(s?.inspectAllowed)) {
    const on = bool(s?.inspectOn)
    items.push({ id: 'edit', icon: '🔍', kind: 'run', enabled: true, pressed: on, label: 'Inspect', title: on ? 'Stop inspecting' : 'Look at and copy what is in this world' })
  }
  if (bool(s?.signedIn) && bool(s?.inOwnWorld)) {
    items.push({
      id: 'visibility', icon: bool(s?.inOwnWorldPublic) ? '🔓' : '🔒', kind: 'sheet', enabled: true,
      label: bool(s?.inOwnWorldPublic) ? 'Public' : 'Private',
      title: 'Who can see this world, or delete it',
    })
  }
  return items
}

/**
 * What stays on screen without opening anything (R9–R11, and the DEV finding:
 * a way out of Edit and Inspect on a phone).
 * @param {HaloState} s
 */
export function chipsFor(s) {
  const editOn = bool(s?.editOn)
  const inspectOn = bool(s?.inspectOn)
  const name = typeof s?.clipboardName === 'string' && s.clipboardName !== '' ? s.clipboardName : null
  return {
    undo: editOn,
    redo: editOn,
    done: editOn || inspectOn ? (editOn ? 'edit' : 'inspect') : null,
    clipboard: name,
  }
}

/** The planet's state (HL-L4 (a)): an unknown value reads as 'off'. */
export function connectionOf(s) {
  return CONNECTION_STATES.includes(s?.connection) ? s.connection : 'off'
}

/**
 * The planet's title, in plain words.
 * @param {HaloState} s
 */
export function planetTitle(s) {
  const c = connectionOf(s)
  if (c === 'connected') return s?.worldName ? `This world: ${s.worldName}` : 'This world (connected)'
  if (c === 'connecting') return 'This world (connecting…)'
  if (c === 'error') return 'This world (the connection failed)'
  return 'This world (not connected)'
}

/**
 * The arc's geometry (R4): the items' angles and the radius, for `n` items of
 * `size` px fanning up and to the left of a corner button. `fromGear` starts a
 * little above straight left so the first item clears the planet beside it
 * (the sketch, §11). Angles are in radians in screen space (y down): π is
 * straight left, 1.5π straight up.
 *
 * @param {number} n
 * @param {{ fromGear?: boolean, size?: number, gap?: number }} [opts]
 * @returns {{ radius: number, angles: number[] }}
 */
export function arcLayout(n, { fromGear = false, size = 54, gap = 4 } = {}) {
  const count = Math.max(0, Math.floor(Number(n) || 0))
  const start = fromGear ? Math.PI * 1.07 : Math.PI
  const end = Math.PI * 1.5
  const span = end - start
  const minRadius = fromGear ? 150 : 104
  // the outside review's N3: neighbours' centres are a CHORD apart, so the
  // radius that keeps them size + gap apart is (size + gap) / (2 sin(step / 2))
  const step = count > 1 ? span / (count - 1) : 0
  const radius = count > 1 ? Math.max(minRadius, (size + gap) / (2 * Math.sin(step / 2))) : minRadius
  const angles = []
  for (let i = 0; i < count; i++) angles.push(count === 1 ? start + span / 2 : start + span * (i / (count - 1)))
  return { radius, angles }
}
