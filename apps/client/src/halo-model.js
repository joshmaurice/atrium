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
 * @property {boolean} [editAuto]      it came on by itself, and ends by itself
 * @property {boolean} [undoable]      there is something to undo or redo
 * @property {boolean} inspectOn       Inspect mode is on
 * @property {boolean} inOwnWorld      the tab is in one of the user's saved worlds (small-fixes R13)
 * @property {boolean} [inOwnWorldPublic] that world is public
 * @property {boolean} atHome          the tab is in the user's home world
 * @property {boolean} [commons]       this page's server has a commons to go to
 * @property {boolean} [atCommons]     the tab is in it
 * @property {boolean} [homeEmpty]     the user's home world, with nothing in it yet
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
  // halo-small C — the way back to the commons, for a visitor without an account too
  if (bool(s?.commons)) {
    const reason = commonsReason(s)
    items.push({ id: 'commons', icon: '⛲', kind: 'run', enabled: !reason, label: 'Commons', title: reason ?? 'Go to the commons, the world everyone shares' })
  }
  return items
}

/** Why Commons can't run now, or null. */
export function commonsReason(s) {
  if (bool(s?.atCommons)) return 'You are in the commons'
  if (bool(s?.connecting) || s?.connection === 'connecting') return 'Connecting…'
  return null
}

/**
 * halo-small D — in your own empty home world, what the two icons are for: a
 * bubble over each. They go once something is in the world, and make way for
 * Edit's chips and the clipboard's.
 * @param {HaloState} s
 * @returns {{ you: string|null, world: string|null }}
 */
export function hintsFor(s) {
  const on = bool(s?.homeEmpty) && bool(s?.atHome) && !bool(s?.editOn) && !bool(s?.undoable) && !s?.clipboardName
  return {
    you: on && bool(s?.commons) ? 'Visit the commons from here' : null,
    world: on && bool(s?.editAllowed) ? 'Add something from here' : null,
  }
}

/** Why Home can't run now, or null. */
export function homeReason(s) {
  if (!bool(s?.signedIn)) return 'Sign in to have a home world'
  if (bool(s?.atHome)) return 'You are in your home world'
  if (bool(s?.connecting) || s?.connection === 'connecting') return 'Connecting…'
  return null
}

/**
 * The ids of the world halo's items for editing: Add's, the sky, and what can't be
 * tapped. One list, for the app (§29): what they do, and what those that are lists hold.
 */
export const WORLD_EDIT_IDS = new Set(['add-shape', 'add-teleporter', 'add-model', 'add-note', 'add-library', 'add-empty', 'sky', 'unseen'])

/**
 * object-sections §22 — Add: what you can put in the world you're editing. A
 * group in the world's halo, with Shape… and Group… (lists), Teleporter…, Model…
 * and Library… (a card each). All are dimmed while another add, a delete or an
 * Undo is out, as the panel's own buttons are. It follows that (`live`).
 * "Group…" makes an empty group or finds one: nothing is drawn for it, so it
 * can't be tapped in the view.
 * @param {{ blocked: boolean, library: boolean, groups: boolean }|null} a  null: you can't edit here
 * @returns {object[]}  no item, or the group
 */
export function addItems(a) {
  if (!a) return []
  const item = (id, drawing, icon, label, title, more = {}) => ({ id, icon, label, title, kind: 'sheet', enabled: !bool(a.blocked), drawing, ...more })
  return [{
    ...groupItem('add-group', '➕', 'Add', 'Put something new in this world, in front of you', [
      item('add-shape', 'shape', '◆', 'Shape', 'A cube, a sphere, and so on', { choose: true, heading: 'Add a shape' }),
      item('add-teleporter', 'destination', '⚑', 'Teleporter', 'A pad that takes people to another world'),
      item('add-model', 'upload', '⇧', 'Upload', 'A picture, a 3D model or a text from your device, or a model by its address'),
      item('add-note', 'note', '▤', 'Note', 'A card with your words on it'),
      ...(bool(a.library) ? [item('add-library', 'library', '▦', 'Library', 'A ready-made model from Atrium’s library')] : []),
      ...(bool(a.groups) ? [item('add-empty', 'grouping', '❖', 'Group', 'Make an empty group, or find one that is already here', { choose: true, heading: 'Empty groups' })] : []),
    ]),
    live: true,
  }]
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
    const on = bool(s?.editOn) && !bool(s?.editAuto)   // on by itself: a press makes it stay
    items.push({ id: 'edit', icon: '✏️', kind: 'run', enabled: true, pressed: on, label: bool(s?.editOn) && !on ? 'Keep editing' : 'Edit', title: on ? 'Stop editing' : bool(s?.editOn) ? 'Keep Edit on until Done' : 'Edit this world' })
  } else if (bool(s?.inspectAllowed)) {
    const on = bool(s?.inspectOn)
    items.push({ id: 'edit', icon: '🔍', kind: 'run', enabled: true, pressed: on, label: 'Inspect', title: on ? 'Stop inspecting' : 'Look at and copy what is in this world' })
  }
  // object-sections §22 — what you can add, and the sky. halo-small A: wherever you
  // may edit, not only once Edit is on; using one turns Edit on (`addRun`), as
  // holding an object does
  if (bool(s?.editAllowed) || bool(s?.editOn)) {
    items.push(...addItems(s.add ?? null))
    if (s.sky) items.push({ id: 'sky', icon: '🌅', kind: 'sheet', choose: true, enabled: bool(s.sky.enabled), label: 'Sky', heading: 'Sky', title: `The sky every visitor sees. Now: ${s.sky.now}` })
    // §33 — lights and cameras: nothing is drawn for them, so a tap can't select one
    if (s.unseen) items.push({ id: 'unseen', icon: '💡', kind: 'sheet', choose: true, enabled: true, label: s.unseen.label, heading: 'Not shown in the view', title: 'Select a light, a camera, or something else you can’t tap in the view' })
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
    undo: editOn || bool(s?.undoable),
    redo: editOn || bool(s?.undoable),
    // edit-mode EM8 — Edit that came on by itself ends by itself: no Done, until “Keep editing”
    done: editOn ? (bool(s?.editAuto) ? null : 'edit') : inspectOn ? 'inspect' : null,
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

// ───────────────────────────────────────────────────────────────────────────────
// halos-2 — the object halo, item halos and the ring (PREBRIEF-halos-2.md §4,
// R13, R17, R20, R25, R27)
// ───────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {object} ObjectHaloState
 * @property {'edit'|'inspect'} mode   whose rules opened it (R16)
 * @property {string}  name            the object's name, for the label (R25)
 * @property {boolean} [isGroup]       it has parts (Go in)
 * @property {boolean} [canGoOut]      it is in a group that can be selected (Go out)
 * @property {boolean} [canDuplicate]  the panel's buttons are enabled
 * @property {boolean} [canCopy]
 * @property {boolean} [canDelete]
 * @property {boolean} [canGroup]
 * @property {boolean} [canUngroup]
 * @property {boolean} [canAddTo]      a group (or the top level) can take it (Add to)
 * @property {boolean|null} [visible]  the Visible checkbox, or null when it has none
 * @property {object|null} [animation] a model's clip controls, as `offered()` gives them
 *                                     (`model-animation-panel.js`), or null
 * @property {object|null} [behavior]  its saved behaviour, as `offered()` gives it
 *                                     (`behavior-form.js`), or null where it can't have one
 * @property {{ label: string, waiting: boolean, problem?: string|null }|null} [destination]
 *                                     a teleporter's: where it goes, in words; whether it can't be
 *                                     changed just now; why it can't be at all (a tap says it)
 * @property {{ kind?: 'picture'|'note', opens: boolean, waiting?: boolean }|null} [picture]  it is a picture, or a note
 * @property {boolean} [hasAction]     the object answers a tap (Use)
 * @property {boolean} [showGoNear]    out of reach, or looks small (R19, R24)
 */

/**
 * halo-groups HG1, HG5 — a pure group: an item with no action of its own that
 * holds items. A tap and a right-click both open its halo, the ring of its
 * items (`kind: 'group'`).
 * @param {string} id
 * @param {string} icon
 * @param {string} label
 * @param {string} title
 * @param {object[]} items
 */
export function groupItem(id, icon, label, title, items) {
  return { id, icon, label, title, kind: 'group', enabled: true, items }
}

/**
 * object-sections OS1 — Grouping: what has to do with object groups (Group,
 * Add to, Ungroup, Go in, Go out), in one group on the ring. With only one of them to
 * offer, that item takes its place, with no group around it (OS-L2): one
 * action is an item, several are a group. None: nothing (R7).
 * @param {object[]} items  the ones that apply
 * @returns {object[]}      no item, the one item, or the group
 */
export function groupingItems(items) {
  if (items.length < 2) return [...items]
  return [{ ...groupItem('grouping', '❖', 'Grouping', 'Group it, take it apart, or select inside and outside its group', items), drawing: 'grouping' }]
}

/** A clip's id as a title shows it: an id can be hundreds of characters. */
const shortClip = (id) => { const t = String(id ?? ''); return t.length > 40 ? `${t.slice(0, 39)}…` : t }

/**
 * object-sections OS-L4 — Animation: Play, Stop, Loop and Choose clip…, always
 * in the same places (Duet's S-1: with Play and Stop coming and going, every
 * item moved when a clip ended, and a tap landed on its neighbour). One is
 * dimmed where the panel's own control would be disabled (OS4), all of them
 * while an answer is out. A model with one clip has nothing to choose.
 * Only on a model with clips; the one exception is a lone Stop, for a model with
 * none and a saved value that says it plays (F-L12), on the ring itself (OS-L2).
 * @param {object|null} a  the controls' `offered()`
 * @returns {object[]}     no item, the one item, or the group
 */
export function animationItems(a) {
  if (!a) return []
  const item = (id, on, icon, label, title, more = {}) => ({ id, icon, label, title, kind: 'run', enabled: bool(on) && !bool(a.waiting), drawing: id, stay: true, ...more })
  const stop = item('stop', a.stopEnabled, '□', 'Stop', 'Stop its animation: back to how it rests')
  if (!a.clips?.length) return bool(a.stopEnabled) ? [stop] : []
  const clip = shortClip(a.clip)
  const items = [
    item('play', a.playEnabled, '▷', 'Play', a.state === 'playing' ? `Playing ${clip}` : `Play ${clip}${a.state === 'ended' ? ' again' : ''}`),
    stop,
    item('loop', a.loopEnabled, '↻', 'Loop', bool(a.loop) ? 'On: it plays over and over' : 'Off: it plays once', { pressed: bool(a.loop) }),
    ...(a.clips.length > 1 ? [item('choose-clip', a.clipEnabled, '≡', 'Clip', `Choose what it plays. Now: ${clip}`, { kind: 'sheet', choose: true, heading: 'Choose clip' })] : []),
  ]
  return [{ ...groupItem('animation', '▤', 'Animation', 'Play it, stop it, or choose what it plays', items), drawing: 'animation', live: true }]
}

/**
 * object-sections OS-L3 — Behaviour. With one saved: Turn off or Turn on (one item
 * that switches, named for what a tap does, like Hide / Show), Settings…, Import…
 * and Remove…; with none: Add… and Import…. Settings, Add and Import open its own
 * card (§30); Remove asks first, because Undo doesn't bring a behaviour back. All are
 * dimmed while an answer is out.
 * @param {object|null} b  the form's `offered()`
 * @returns {object[]}     no item, or the group
 */
export function behaviorItems(b) {
  if (!b) return []
  const item = (id, drawing, icon, label, title, more = {}) => ({ id, icon, label, title, kind: 'run', enabled: !bool(b.waiting), drawing, stay: true, ...more })
  const panel = { kind: 'sheet', stay: false }
  const on = bool(b.enabled)
  const items = bool(b.has)
    ? [
        on ? item('behavior-off', 'power', '⏻', 'Turn off', 'It is on. Turn it off, and keep it for later')
          : item('behavior-on', 'power', '⏻', 'Turn on', 'It is off. Turn it on'),
        item('behavior-settings', 'settings', '☰', 'Settings', 'Change what it does, or read its log', panel),
        item('behavior-import', 'import', '⇩', 'Import', 'Import a graph from a file, in place of what it does now', panel),
        item('behavior-remove', 'remove', '✕', 'Remove', 'Remove its behaviour. It asks first', { kind: 'sheet', choose: true, heading: 'Remove its behaviour?' }),
      ]
    : [
        item('behavior-add', 'add', '+', 'Add', 'Choose something for it to do', panel),
        item('behavior-import', 'import', '⇩', 'Import', 'Import a graph from a file', panel),
      ]
  const now = bool(b.has) ? `${b.label || 'It has a behaviour'} (${on ? 'on' : 'off'})` : 'Make it do something, by itself or when tapped'
  return [{ ...groupItem('behavior', '⚡', 'Behaviour', now, items), drawing: 'behavior', live: true }]
}

/**
 * object-sections OS-L5 — Destination…, a plain item, on a teleporter only. It
 * opens the card with the world list and the address box (`destination-card.js`).
 * It is called "Goes to…" on the ring: "Destination…" is cut off at the ring's size.
 * @param {{ label: string, waiting: boolean, problem?: string|null }|null} d
 * @returns {object[]}  no item, or the one
 */
export function destinationItems(d) {
  if (!d) return []
  return [{ id: 'destination', icon: '⚑', label: 'Goes to', title: d.problem || `Its destination: ${d.label}. Change it`, kind: 'sheet', enabled: !bool(d.waiting), drawing: 'destination' }]
}

/**
 * pictures-notes PN2, P5 — a picture or a note: View, whether a tap on it does the same,
 * and a note's words. For someone who can't change it, View alone (OS-L2).
 * @param {{ kind?: 'picture'|'note', opens: boolean, waiting?: boolean }|null} p
 * @param {boolean} canChange
 * @returns {object[]}  no item, the one item, or the group
 */
export function pictureItems(p, canChange) {
  if (!p) return []
  const note = p.kind === 'note'
  const view = { id: 'view-large', icon: '⛶', label: 'View', title: note ? 'Read all of it' : 'See it large', kind: 'run', enabled: true, drawing: 'view-large' }
  if (!canChange) return [view]
  const on = bool(p.opens)
  return [{
    ...groupItem(note ? 'note' : 'picture', note ? '▤' : '▣', note ? 'Note' : 'Picture', note ? 'Read all of it, change its words, or choose if a tap on it opens it' : 'See it large, or choose if a tap on it does', [
      view,
      ...(note ? [{ id: 'edit-note', icon: '✎', label: 'Edit note', title: 'Change its words, or the size of its letters', kind: 'sheet', enabled: !bool(p.waiting), drawing: 'edit-note' }] : []),
      { id: 'opens-large', icon: '☝', label: 'Opens large', title: on ? 'On: a tap on it shows it large' : 'Off: a tap on it does nothing', kind: 'run', enabled: !bool(p.waiting), pressed: on, drawing: 'opens-large', stay: true },
    ]),
    drawing: note ? 'note' : 'picture', live: true,
  }]
}

/** What a halo draws of its items, as one string: a change means drawing them again. */
export function itemsKey(items) {
  return JSON.stringify(flatItems(items).map((i) => [i.id, i.title, i.enabled !== false, bool(i.pressed)]))
}

/** HG1 — is this a pure group? */
export function isGroupItem(item) {
  return item?.kind === 'group' && Array.isArray(item.items)
}

/**
 * The object halo's items (§4), in ring order, as a tree (halo-groups HG5:
 * a group holds its items; the ring and the card draw whatever they're given).
 * R7: an item with nothing to offer is left out. Delete is last, so it sits
 * beside Arrange at the top.
 * @param {ObjectHaloState} s
 */
export function objectItems(s) {
  const items = []
  const item = (id, icon, label, title, kind = 'run') => ({ id, icon, label, title, kind, enabled: true })
  const add = (...a) => items.push(item(...a))
  // OS2 — selecting one level in or out. `drawing` names one of the fixed
  // drawings the ring has (OS3); `icon` is the character to fall back on.
  const goInOut = (inNote) => [
    ...(bool(s.isGroup) ? [{ ...item('go-in', '⤵', 'Go in', inNote), drawing: 'go-in' }] : []),
    ...(bool(s.canGoOut) ? [{ ...item('go-out', '⤴', 'Go out', 'Select the group it is in'), drawing: 'go-out' }] : []),
  ]
  if (s?.mode === 'edit') {
    // HG3 — Arrange: Move, Rotate and Scale, where Move was
    items.push(groupItem('arrange', '◈', 'Arrange', 'Move, Rotate and Scale: everything that places it', [
      item('move', '✥', 'Move', 'Move it with the handles'),
      item('rotate', '⟳', 'Rotate', 'Turn it with the handles'),
      item('scale', '⤢', 'Scale', 'Resize it with the handles'),
    ]))
    if (bool(s.canDuplicate)) add('duplicate', '⧉', 'Duplicate', 'Make a copy of it here')
    if (bool(s.canCopy)) add('copy', '⎘', 'Copy', 'Copy it, to paste here or in another world')
    items.push(...groupingItems([
      ...(bool(s.canGroup) ? [item('group', '▣', 'Group', 'Put it in a new group')] : []),
      // OS-D6 — `choose`: a tap opens a list to choose from, not a panel
      ...(bool(s.canAddTo) ? [{ ...item('add-to', '⇥', 'Add to', 'Put it in a group that is already there, or take it out of its group', 'sheet'), drawing: 'add-to', choose: true }] : []),
      ...(bool(s.canUngroup) ? [item('ungroup', '▢', 'Ungroup', 'Take this group apart')] : []),
      ...goInOut('Select one of its parts (as a double-click does)'),
    ]))
    if (s.visible === true) add('hide', '◌', 'Hide', 'Hide it from everyone')
    if (s.visible === false) add('show', '●', 'Show', 'Show it again')
    items.push(...pictureItems(s.picture, true))
    items.push(...animationItems(s.animation))
    items.push(...behaviorItems(s.behavior))
    items.push(...destinationItems(s.destination))
    if (bool(s.hasAction)) add('use', '☝', 'Use', 'Do what it does when tapped')
    if (bool(s.showGoNear)) add('near', '➜', 'Go near', 'Move yourself close to it')
    if (bool(s.canDelete)) add('delete', '✕', 'Delete', 'Delete it from this world')
  } else if (s?.mode === 'inspect') {
    items.push(...pictureItems(s.picture, false))
    add('about', 'ⓘ', 'About', 'What it is, who made it, what it does', 'sheet')
    if (bool(s.canCopy)) add('copy', '⎘', 'Copy', 'Copy it, to paste in a world of yours')
    items.push(...groupingItems(goInOut('Look at one of its parts')))
    if (bool(s.hasAction)) add('use', '☝', 'Use', 'Do what it does when tapped')
    if (bool(s.showGoNear)) add('near', '➜', 'Go near', 'Move yourself close to it')
  }
  return items
}

/** Every item in the tree, groups' items included, in order (for a search by id). */
export function flatItems(items) {
  const out = []
  for (const it of items ?? []) { out.push(it); if (isGroupItem(it)) out.push(...flatItems(it.items)) }
  return out
}

/** R20 — the label as shown: "…" after an item that opens something. */
export function itemLabel(item) {
  return item?.kind === 'sheet' ? `${item.label}…` : String(item?.label ?? '')
}

/**
 * R27 — the small default halo of any halo item, or of a ring's label: the
 * name as the label, the item's note, and (for an object's label, to someone
 * who may edit) Rename… and what is known of it (`about`, §33: the app's lines).
 * Same shape as every halo, so a later round can give
 * an item a full ring of its own.
 * @param {{ label?: string, title?: string, kind?: string }} item
 * @param {{ isObjectLabel?: boolean, canRename?: boolean, about?: string[] }} [ctx]
 */
export function itemHalo(item, { isObjectLabel = false, canRename = false, about = [] } = {}) {
  const label = String(item?.label ?? '')
  const note = isObjectLabel
    ? (canRename ? 'This object\'s name. You can rename it.' : 'This object\'s name.')
    : (item?.title ? String(item.title) : '') + (item?.kind === 'sheet' ? ' (opens more)' : '')
  // HG1 — an item's halo holds its items: a group's always; any item's that has some
  const items = Array.isArray(item?.items) ? [...item.items] : []
  if (isObjectLabel && canRename) items.push({ id: 'rename', icon: '✎', label: 'Rename', title: 'Give it a new name', kind: 'sheet', enabled: true })
  return { label, note, items, about: isObjectLabel ? [...about] : [] }
}

/**
 * HG2 — where a group's items go: a small ring around the group's item.
 * They fan out away from the object while they fit in an arc of `maxArc`;
 * beyond that, they go all the way round (the object's ring is dimmed then,
 * so covering it doesn't matter: the operator, ~20:12 PT). All in CSS px.
 *
 * The fresh check's M-1: given the `view`, every item and the label stay on
 * it. A fan that would cross an edge turns toward the inside of the view,
 * the nearest turn first (at the top edge: down, over the dimmed ring); an
 * all-around ring that would cross one becomes a wider fan turned the same way;
 * what fits no way is pulled inside the edges.
 *
 * @param {object} p
 * @param {number} p.n                       the group's items
 * @param {{x:number,y:number}} p.at         the group's item, on screen
 * @param {{x:number,y:number}} p.from       the centre to fan away from (the object's ring, or a parent group)
 * @param {{w:number,h:number}} [p.view]     the view, to stay on (none: no limit)
 * @param {number} [p.edge]   margin to the view's edge
 * @param {number} [p.size]   item size (54 × the zoom factor)
 * @param {number} [p.gap]    space between items
 * @param {number} [p.mark]   how far the group's mark reaches past its rim
 * @param {number} [p.maxArc] the widest fan, in radians, before going all around
 * @returns {{ r:number, around:boolean, turned:number, points:{x:number,y:number}[], label:{x:number,y:number} }}
 */
export function groupRingLayout({ n, at, from, view = null, edge = 10, size = 54, gap = 8, mark = 12, maxArc = (200 * Math.PI) / 180, name = { w: 90, h: 26 } }) {
  // far enough out to clear the item and its mark (a slight overlap is fine)
  let r = size / 2 + mark + size / 2 - 4
  const dx = at.x - from.x, dy = at.y - from.y
  const out = Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : -Math.PI / 2
  const count = Math.max(0, n | 0)
  const half = size / 2 + edge
  const inside = (p) => !view || (p.x >= half && p.y >= half && p.x <= view.w - half && p.y <= view.h - half)
  const clamp = (p) => (view ? { x: Math.min(Math.max(p.x, half), Math.max(half, view.w - half)), y: Math.min(Math.max(p.y, half), Math.max(half, view.h - half)) } : p)
  // The group's name: beside its item, or under an all-around ring. Duet's N-9:
  // never over an item, nor past the view's edge. With no clear place there is none
  // (null): the lit item says the same word.
  const labelAt = (dir, around, points = []) => {
    const lr = size / 2 + mark + 12
    const past = (around ? r : 0) + size / 2 + (around ? 14 : lr - size / 2)
    const aside = (around ? r + size / 2 : size / 2 + mark) + 4 + name.w / 2
    const beside = { x: at.x + lr * Math.cos(dir + Math.PI), y: at.y + lr * Math.sin(dir + Math.PI) }
    const tries = [...(around ? [] : [beside]), { x: at.x, y: at.y + past }, { x: at.x, y: at.y - past },
      { x: at.x - aside, y: at.y }, { x: at.x + aside, y: at.y }]
    const held = (v, half, length) => (view ? Math.min(Math.max(v, edge / 2 + half), Math.max(edge / 2 + half, length - edge / 2 - half)) : v)
    const clear = (p) => [at, ...points].every((c) => {
      const nx = Math.max(p.x - name.w / 2, Math.min(c.x, p.x + name.w / 2))
      const ny = Math.max(p.y - name.h / 2, Math.min(c.y, p.y + name.h / 2))
      return Math.hypot(c.x - nx, c.y - ny) >= size / 2 - 1
    })
    for (const t of tries) {
      const p = { x: held(t.x, name.w / 2, view?.w), y: held(t.y, name.h / 2, view?.h) }
      if (clear(p)) return p
    }
    return null
  }
  if (count === 0) return { r, around: false, turned: 0, points: [], label: labelAt(out, false) }
  // the angle one item needs at this radius, and so the fan's width
  const step = 2 * Math.asin(Math.min(1, (size + gap) / (2 * r)))
  const fan = (count - 1) * step
  const around = fan > maxArc
  if (around) {
    // all around: grow the radius until they fit; then keep them on the view
    r = Math.max(r, (size + gap) / (2 * Math.sin(Math.PI / count)))
    const points = []
    for (let i = 0; i < count; i++) {
      const a = out + (i * 2 * Math.PI) / count
      points.push({ x: at.x + r * Math.cos(a), y: at.y + r * Math.sin(a) })
    }
    if (!points.every(inside)) {
      // object-sections (Add to made Grouping five): pulled inside an edge,
      // neighbours land on each other. A fan further out, turned inward, keeps
      // them apart: the widest that fits (a corner has room for a quarter turn).
      // Where none does (a lot of items, a tiny view), they are pulled in.
      for (let arc = maxArc; arc > Math.PI / 3; arc -= Math.PI / 18) {
        const wide = turnedFan((size + gap) / (2 * Math.sin(arc / (count - 1) / 2)), arc)
        if (wide) return wide
      }
    }
    const held = points.map(clamp)
    return { r, around, turned: 0, points: held, label: labelAt(out, true, held) }
  }
  const fitted = turnedFan(r, fan)
  if (fitted) return fitted
  // no way fits (a tiny view): away from the object, pulled inside the edges
  const pulled = fanAt(out, r, fan).map(clamp)
  return { r, around, turned: 0, points: pulled, label: labelAt(out, false, pulled) }

  function fanAt(dir, radius, arc) {
    const pts = []
    for (let i = 0; i < count; i++) {
      const a = dir + (count === 1 ? 0 : -arc / 2 + (i * arc) / (count - 1))
      pts.push({ x: at.x + radius * Math.cos(a), y: at.y + radius * Math.sin(a) })
    }
    return pts
  }
  /** M-1 — the fan faces away from the object if it fits; else the nearest turn that fits; else null. */
  function turnedFan(radius, arc) {
    const STEP = Math.PI / 36   // 5°
    for (let k = 0; k <= 36; k++) {
      for (const sign of k === 0 ? [1] : [1, -1]) {
        const turned = sign * k * STEP
        const pts = fanAt(out + turned, radius, arc)
        if (pts.every(inside)) return { r: radius, around: false, turned, points: pts, label: labelAt(out + turned, false, pts) }
      }
    }
    return null
  }
}

/**
 * R17, R25 — where the object ring goes. All in CSS px of the view.
 * @param {object} p
 * @param {number} p.n                       items in the ring
 * @param {{minX:number,minY:number,maxX:number,maxY:number}} p.box  the object's on-screen box
 * @param {{w:number,h:number}} p.view
 * @param {{x:number,y:number}} [p.click]    where it was opened (the big-object centre)
 * @param {number} [p.size]  item size (54 × the zoom factor)
 * @param {number} [p.gap]
 * @param {number} [p.edge]  margin to the view's edge
 * @param {number} [p.maxR]  the comfortable maximum radius (§11a note 3)
 * @returns {{ cx:number, cy:number, R:number, big:boolean, points:{x:number,y:number}[], label:{x:number,y:number}, hole:{x:number,y:number,r:number} }}
 */
export function ringLayout({ n, box, view, click = null, size = 54, gap = 8, edge = 10, maxR = 150 }) {
  const count = Math.max(0, Math.floor(Number(n) || 0))
  const step = (2 * Math.PI) / Math.max(count, 1)
  // the chord rule (H1's N3): neighbours' centres size + gap apart
  const minR = count > 1 ? (size + gap) / (2 * Math.sin(step / 2)) : size
  const vis = {
    minX: Math.max(box.minX, 0), minY: Math.max(box.minY, 0),
    maxX: Math.min(box.maxX, view.w), maxY: Math.min(box.maxY, view.h),
  }
  const halfDiag = Math.hypot(Math.max(0, vis.maxX - vis.minX), Math.max(0, vis.maxY - vis.minY)) / 2
  const wanted = halfDiag + size / 2 + gap
  const cap = Math.max(minR, maxR)
  const big = wanted > cap
  let R = big ? cap : Math.max(minR, wanted)
  // never larger than fits the view (but never under the minimum)
  R = Math.max(minR, Math.min(R, Math.min(view.w, view.h) / 2 - size / 2 - edge))
  let cx = big && click ? click.x : (vis.minX + vis.maxX) / 2
  let cy = big && click ? click.y : (vis.minY + vis.maxY) / 2
  const m = R + size / 2 + edge
  cx = view.w >= 2 * m ? Math.min(Math.max(cx, m), view.w - m) : view.w / 2
  cy = view.h >= 2 * m ? Math.min(Math.max(cy, m), view.h - m) : view.h / 2
  const points = []
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + i * step
    points.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) })
  }
  // R25 — above the ring, kept on screen
  const labelH = 24
  let ly = cy - R - size / 2 - labelH / 2 - 4
  if (ly < labelH / 2 + 4) ly = cy + R + size / 2 + labelH / 2 + 4   // no room above: below
  ly = Math.min(Math.max(ly, labelH / 2 + 4), view.h - labelH / 2 - 4)
  const lx = Math.min(Math.max(cx, 60), view.w - 60)
  // R26 — the spotlight: the object's visible box, or (a big object) inside
  // the ring, which is centred on the click as far as the screen allows
  const hole = big
    ? { x: cx, y: cy, r: Math.max(40, R - size / 2 - gap) }
    : { x: (vis.minX + vis.maxX) / 2, y: (vis.minY + vis.maxY) / 2, r: Math.max(30, halfDiag + 8) }
  return { cx, cy, R, big, points, label: { x: lx, y: ly }, hole }
}
