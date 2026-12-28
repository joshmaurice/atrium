// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// panel-wiring.test.js — object-sections §35 (Duet's S-2): app.js's own side of what
// took the Edit panel's place: Behaviour's card, Rename…, Lights…, the panel itself. Its
// functions, taken from the file and run with stand-ins for the page, as
// destination-wiring.test.js does.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SETTINGS, IMPORT } from '../src/behavior-card.js'
import { RENAME_NO_ANSWER } from '../src/rename-card.js'

const code = readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf-8')
/** From `start` to the brace that closes its body (past parameters whose defaults hold braces). */
function block(start) {
  const at = code.indexOf(start)
  assert.ok(at >= 0, `app.js has ${start}`)
  let depth = 0, i = code.indexOf('(', at)
  do { if (code[i] === '(') depth++; else if (code[i] === ')') depth--; i++ } while (depth)
  for (i = code.indexOf('{', i); i < code.length; i++) {
    if (code[i] === '{') depth++
    else if (code[i] === '}' && --depth === 0) return code.slice(at, i + 1)
  }
  throw new Error(`unbalanced ${start}`)
}
const run = (names, env) => new Function('env', `with (env) { ${names.map((n) => block(`function ${n}(`)).join('\n')}\n return { ${names.join(', ')} } }`)(env)

const node = (name, more = {}) => ({ name, extras: { atrium: {} }, ...more })

describe('Behaviour’s card, opened', () => {
  function app({ open = false, importing = false, parsed = null, waiting = false } = {}) {
    const selected = node('crate'), log = []
    const importPanel = { openState: importing, state: { parsed }, open({ fresh } = {}) { log.push(`importer ${fresh ? 'fresh' : 'as it was'}`); this.openState = true; if (fresh) this.state.parsed = null } }
    const env = {
      selected, SETTINGS, IMPORT, importPanel, ringWanted: 'x', numberBoxWanted: true,
      haloBehavior: () => ({ waiting }), behaviorCard: { isOpen: () => open, show: (n, view) => log.push(`show ${n.name} ${view}`) },
      behaviorForm: { open: (n) => log.push(`reread ${n.name}`) }, epImportFile: { click: () => log.push('chooser') },
      clearEditError() {}, destinationCard: { close: () => log.push('others close') }, noteCard: null, modelGate: { closeCurrent() {} }, addCard: null, hideHaloPanels() {}, syncNumberBox() {},
    }
    return { env, log, ...run(['openBehaviorCard'], env) }
  }
  const did = (how, view) => { const a = app(how); a.openBehaviorCard(view); return a.log.filter((l) => l !== 'others close') }
  test('Settings… starts from what is saved, unless a write is out or the card is open already', () => {
    assert.deepEqual(did({}, undefined), ['reread crate', 'show crate settings'])
    assert.deepEqual(did({ waiting: true }, SETTINGS), ['show crate settings'])
    assert.deepEqual(did({ open: true }, SETTINGS), ['show crate settings'])
  })
  test('Import… asks for a file at once, without the last one (N-7); not over a graph being mapped', () => {
    assert.deepEqual(did({ parsed: {} }, IMPORT), ['importer fresh', 'show crate import', 'chooser'])
    assert.deepEqual(did({ importing: true, parsed: {} }, IMPORT), ['show crate import'])
    assert.deepEqual(did({ importing: true }, IMPORT), ['show crate import', 'chooser'], 'cancelled before')
  })
  test('the others make way, and no number box or ring comes after it', () => {
    const a = app(); a.openBehaviorCard(); assert.equal(a.log[0], 'others close'); assert.deepEqual([a.env.ringWanted, a.env.numberBoxWanted], [null, false])
  })
})

describe('the status', () => {
  const status = (selected) => run(['runnerStatus'], { selected, client: { scriptHost: null, canEdit: true } }).runnerStatus()
  test('nothing is said to run where nothing is saved', () => {
    assert.deepEqual(status(node('crate')), { state: 'none' }); assert.deepEqual(status(null), { state: 'none' })
    assert.notEqual(status({ extras: { atrium: { behavior: {} } } }).state, 'none')
  })
})

describe('a new name', () => {
  function app({ said = false, pending = null, blocked = false } = {}) {
    const crate = node('crate'), log = { sent: [], errors: [], undo: [], card: [] }
    const env = {
      pendingRename: pending, selected: crate, modes: { edit: true }, RENAME_NO_ANSWER,
      editDispatchBlocked: () => blocked, client: { som: { checkNewName: (v) => (v === 'bad' ? { ok: false, message: 'not that' } : { ok: true }) }, renameNode: (...a) => { log.sent.push(a); return 5 } },
      undo: { registerRename: (seq, r) => log.undo.push([seq, r.from, r.to]) }, clearEditError() {}, refreshNameField() {}, refreshEditActions() {},
      showEditError: (t) => log.errors.push(t), renameCard: { onAnswer: (...a) => { log.card.push(a); return said } },
    }
    return { env, log, crate, ...run(['sendRename', 'renameAnswered'], env) }
  }
  test('goes out once, with its Undo step', () => {
    const a = app(); assert.deepEqual(a.sendRename(a.crate, 'box'), { seq: 5 })
    assert.deepEqual(a.log.sent, [['crate', 'box']]); assert.deepEqual(a.log.undo, [[5, 'crate', 'box']]); assert.equal(a.env.pendingRename.node, a.crate)
    assert.deepEqual(a.sendRename(a.crate, 'chest'), {}, 'not while one is out'); assert.equal(a.log.sent.length, 1)
  })
  test('not while something else is out, nor a name the rules refuse', () => {
    const a = app({ blocked: true }); assert.deepEqual(a.sendRename(a.crate, 'box'), {})
    const b = app(); assert.deepEqual(b.sendRename(b.crate, 'bad'), { error: 'not that' }); assert.deepEqual([...a.log.sent, ...b.log.sent], [])
  })
  test('its answer is said once: in the card, or over the view when that is closed (N-1)', () => {
    for (const [status, text] of [['rejected', 'Couldn’t rename: taken'], ['unknown', RENAME_NO_ANSWER]]) {
      const there = app({ said: true, pending: { seq: 5 } }); there.renameAnswered(5, status, 'taken')
      assert.deepEqual([there.log.card, there.log.errors, there.env.pendingRename], [[[5, status, 'taken']], [], null])
      const gone = app({ pending: { seq: 5 } }); gone.renameAnswered(5, status, 'taken'); assert.deepEqual(gone.log.errors, [text])
      const undone = app({ pending: { seq: 5, direction: 'undo' } }); undone.renameAnswered(5, status, 'taken'); assert.deepEqual(undone.log.errors, [], 'an Undo says its own')
    }
    const a = app({ pending: { seq: 5 } }); a.renameAnswered(4, 'rejected', 'x'); assert.ok(a.env.pendingRename, 'another write’s')
    a.renameAnswered(5, 'accepted'); assert.deepEqual([a.log.errors, a.env.pendingRename], [[], null])
  })
  test('the card sends for the selection only, and waits for any rename (N-2)', () => {
    assert.match(code, /send: \(node, name\) => \(modes\.edit && node === selected \? sendRename\(node, name\) : \{\}\)/)
    assert.match(code, /renameCard\?\.sync\(modes\.edit \? selected : null, \{ blocked: editDispatchBlocked\(\) \|\| !!pendingRename \}\)/)
  })
})

describe('the Edit panel', () => {
  function app(HALOS_ON) {
    const editPanel = { style: {} }, inspectPanel = { style: {} }
    const env = { HALOS_ON, editPanel, inspectPanel, haloHiddenPanels: new Set(), syncNumberBox() {} }
    return { env, editPanel, inspectPanel, ...run(['hideHaloPanels', 'haloShowPanels'], env) }
  }
  test('never comes back in sight with the halos; Inspect’s does', () => {
    const a = app(true); a.hideHaloPanels(); a.haloShowPanels(); a.haloShowPanels()
    assert.equal(a.editPanel.style.visibility, 'hidden'); assert.equal(a.inspectPanel.style.visibility, ''); assert.deepEqual([...a.env.haloHiddenPanels], [a.editPanel])
    const c = app(false); c.hideHaloPanels(); c.haloShowPanels(); assert.equal(c.editPanel.style.visibility, '')
  })
  test('every card makes way for a ring, and for a corner’s halo (N-3)', () => {
    const shut = [], card = (n) => ({ close: () => shut.push(n) })
    const env = { destinationCard: card('destination'), noteCard: card('note'), behaviorCard: card('behaviour'), renameCard: card('rename'), modelGate: { closeCurrent: () => shut.push('model') }, addCard: { sync: () => shut.push('add') }, hideHaloPanels() {}, haloShowPanels() {} }
    const { haloOpenChange } = run(['haloOpenChange', 'closeViewCards'], env)
    haloOpenChange(false); assert.deepEqual(shut, []); haloOpenChange(true)
    assert.deepEqual(shut, ['destination', 'note', 'behaviour', 'rename', 'model', 'add'])
    assert.match(code, /onOpen: \(\) => closeViewCards\(\)/)
  })
})

describe('Lights…', () => {
  const sun = node('Sun', { light: {} }), cam = node('Cam', { camera: {} }), group = node('g')
  function app(all = [sun, cam, group]) {
    const som = { getNodeByName: (n) => all.find((x) => x.name === n) ?? null }, log = { errors: [], picked: [], rings: [], scans: 0 }
    const env = {
      modes: { edit: true }, canEditNow: () => false, setEditMode: () => { log.turnedOn = true; env.modes.edit = env.canEditNow() }, client: { som }, unseenItem: null, groupRules: () => ({}), bareNodes: () => { log.scans++; return all.map((n) => ({ node: n })) }, isEmptyGroup: (n) => n === group, isBareNode: (n) => !n.mesh,
      showEditError: (t) => log.errors.push(t), selectForEdit: (n) => log.picked.push(n.name), ringWhenThere: (n) => log.rings.push(n), NEW_EMPTY_GROUP: Symbol('new'),
    }
    return { env, log, all, ...run(['canAddHere', 'unseenNodes', 'haloUnseen', 'addRun'], env) }
  }
  test('named for what there is; none where you can’t edit; looked for once until the world changes', () => {
    const a = app(); assert.deepEqual([a.haloUnseen(), a.haloUnseen(), a.log.scans], [{ label: 'Lights' }, { label: 'Lights' }, 1])
    a.env.client = { som: { ...a.env.client.som } }; a.haloUnseen(); assert.equal(a.log.scans, 2, 'another world')
    assert.deepEqual(app([cam]).haloUnseen(), { label: 'Cameras' }); assert.equal(app([group]).haloUnseen(), null, 'empty groups are in Add')
    a.env.modes.edit = false; assert.equal(a.haloUnseen(), null)
    a.env.canEditNow = () => true; assert.deepEqual(a.haloUnseen(), { label: 'Lights' }, 'halo-small A: before Edit is on')
  })
  test('halo-small A: using one turns Edit on first; where it can’t be turned on, nothing happens', () => {
    const a = app(); a.env.modes.edit = false; a.env.canEditNow = () => true
    a.addRun('unseen', sun); assert.deepEqual([a.env.modes.edit, a.log.turnedOn, a.log.picked], [true, true, ['Sun']])
    const b = app(); b.env.modes.edit = false; b.addRun('unseen', sun); assert.deepEqual([b.env.modes.edit, b.log.picked, b.log.errors], [false, [], []])
  })
  test('halo-small D: a home is empty with only its ground and whoever is here', () => {
    const me = node('User-1'), empty = (nodes) => run(['worldEmpty', 'underOrIs'], { client: { som: nodes && { nodes } }, isEditExcluded: (n) => n === me, isEmptyGroup: (n) => !n.mesh }).worldEmpty()
    assert.equal(empty([node('Ground'), me, node('head', { parent: me })]), true)
    assert.equal(empty([node('Ground'), me, node('crate')]), false); assert.equal(empty(null), false)
    assert.equal(empty([node('Ground', { mesh: {} })]), false, 'something renamed Ground (Duet’s N-4)')
  })
  test('halo-small S-1: a visitor is looked at again once known to be one', () => {
    for (const ev of ['avatar:peer-added', 'avatar:peer-removed']) { const at = code.slice(code.indexOf(`avatar.on('${ev}'`)); assert.match(at.slice(0, at.indexOf('\n})')), /refreshHalos\(\)/) }
  })
  test('halo-small S-2: Sky waits for its own write alone, Edit on or off', () => {
    const epSky = { value: 'a', options: [1, 2], selectedOptions: [{ textContent: 'A' }], disabled: true }
    const env = { modes: { edit: false }, canEditNow: () => true, epSky, SKY_CUSTOM: 'custom', skyPicker: { waiting: null } }
    const { haloSky } = run(['canAddHere', 'haloSky'], env)
    assert.deepEqual(haloSky(), { now: 'A', enabled: true }); env.skyPicker.waiting = 4; assert.equal(haloSky().enabled, false)
    env.modes.edit = true; assert.equal(haloSky().enabled, false); env.modes.edit = false; env.canEditNow = () => false; assert.equal(haloSky(), null)
  })
  test('looked for again when something is added, removed, renamed, moved to another group or given a mesh', () => {
    assert.match(code, /for \(const ev of \['som:add', 'som:remove', 'som:rename'\]\) client\.on\(ev, \(e\) => \{[^}]*unseenItem = null/)
    assert.match(code, /path === 'mesh'\)\) \{ emptyKey = unseenItem = null/)
    const moved = code.slice(code.indexOf("client.on('som:reparent'")); assert.match(moved.slice(0, moved.indexOf('\n})')), /unseenItem = null/)
  })
  test('a choice is checked again before it is used', () => {
    const a = app(); a.addRun('unseen', sun); assert.deepEqual([a.log.picked, a.log.rings, a.log.errors], [['Sun'], ['Sun'], []])
    a.addRun('unseen', node('Sun')); assert.equal(a.log.picked.length, 1, 'another node with its name'); assert.equal(a.log.errors.length, 1)
    cam.mesh = {}; a.addRun('unseen', cam); delete cam.mesh; assert.equal(a.log.picked.length, 1, 'it can be tapped now'); assert.equal(a.log.errors.length, 2)
  })
})

test('Escape outside them closes Behaviour’s or Rename’s card, before it touches the selection (S-1)', () => {
  const keys = code.slice(code.indexOf('// Escape key closes the destination form'))
  const [behavior, rename, edit] = ['if (behaviorCard?.isOpen()) { behaviorCard.close(); return }', 'if (renameCard?.isOpen()) { renameCard.close(); return }', 'if (modes.edit && !e.target.closest'].map((t) => keys.indexOf(t))
  assert.ok(behavior > 0 && rename > 0 && behavior < edit && rename < edit)
})

describe('edit-mode: Edit that came on by itself ends by itself', () => {
  function app(over = {}) {
    const log = { off: [], picked: [], said: [] }, shut = () => ({ isOpen: () => false })
    const env = {
      modes: { edit: true }, editAuto: true, selected: null, selectRetry: false, pendingRename: null,
      destinationCard: shut(), addCard: shut(), noteCard: shut(), behaviorCard: shut(), renameCard: shut(), modelForm: shut(), libraryGrid: shut(), teleporterForm: shut(),
      haloBehavior: () => null, editDispatchBlocked: () => false, importPanel: { state: { saving: false } }, spentTap: null,
      haloMessage: { show: (t) => log.said.push(t) },
      selectForEdit: (n) => { log.picked.push(n); env.selected = n }, setEditMode: (on, o) => log.off.push([on, o]), ...over,
    }
    return { env, log, ...run(['editCardOpen', 'tapAwayHeld', 'tapAway', 'isSpentTap', 'tickAutoEdit'], env) }
  }
  const open = { isOpen: () => true }
  test('EM1: with nothing selected, open or awaited, and what was said stays', () => {
    const a = app(); a.tickAutoEdit(); assert.deepEqual(a.log.off, [[false, { keepMessage: true }]])
  })
  test('EM1: not when asked for, nor while anything holds it', () => {
    for (const held of [{ editAuto: false }, { modes: { edit: false } }, { selected: {} }, { selectRetry: true }, { pendingRename: {} }, { editDispatchBlocked: () => true }, { importPanel: { state: { saving: true } } },
      { haloBehavior: () => ({ waiting: true }) }, ...['destinationCard', 'addCard', 'noteCard', 'behaviorCard', 'renameCard', 'modelForm', 'libraryGrid', 'teleporterForm'].map((k) => ({ [k]: open }))]) {
      const a = app(held); a.tickAutoEdit(); assert.deepEqual(a.log.off, [], Object.keys(held)[0])
    }
  })
  test('EM3: a tap away lets go, but never of an open card or a Save', () => {
    const a = app({ selected: {} }); a.tapAway(); a.tickAutoEdit(); assert.deepEqual([a.log.picked, a.log.off.length], [[null], 1])
    for (const held of [{ behaviorCard: open }, { renameCard: open }, { haloBehavior: () => ({ waiting: true }) }]) {
      const b = app({ selected: {}, ...held }); b.tapAway(); assert.deepEqual(b.log.picked, [])
    }
  })
  test('EM3: an ignored tap says so when only a wait explains it (Duet’s N-5)', () => {
    const a = app({ selected: {}, haloBehavior: () => ({ waiting: true }) }); a.tapAway(); assert.equal(a.log.said.length, 1)
    const b = app({ selected: {}, behaviorCard: open }); b.tapAway(); assert.equal(b.log.said.length, 0)
    const c = app({ selected: {} }); c.tapAway(); assert.equal(c.log.said.length, 0)
  })
  test('EM2: the second click of a double-click is part of the tap that ended Edit (Duet’s S-2)', () => {
    const at = (t, detail = 1, x = 10) => ({ timeStamp: t, detail, clientX: x, clientY: 10 })
    for (const [second, spent] of [[at(1400, 2), true], [at(1200), true], [at(1400), false], [at(1700, 2), false], [at(1200, 2, 90), false]]) {
      const a = app({ selected: {} }); a.tapAway(at(1000)); assert.equal(a.isSpentTap(second), spent, JSON.stringify(second)); assert.equal(a.isSpentTap(second), false, 'once')
    }
  })
  test('EM5: outside Edit, only where you may edit, with something to do; the classic page as before', () => {
    const env = { modes: { edit: false }, HALOS_ON: true, canEditNow: () => true, undo: { undoCount: 1, redoCount: 0, inFlight: () => false } }
    const { undoShown } = run(['changeAllowed', 'undoShown'], env)
    assert.equal(undoShown(), true); env.canEditNow = () => false; assert.equal(undoShown(), false)
    env.canEditNow = () => true; env.HALOS_ON = false; assert.equal(undoShown(), false)
    env.HALOS_ON = true; env.undo.undoCount = 0; assert.equal(undoShown(), false); env.undo.redoCount = 1; assert.equal(undoShown(), true)
  })
  test('EM5: a rename’s answer frees Undo and Redo, after its wait is cleared', () => {
    const seen = []
    const env = { pendingRename: { seq: 4, direction: 'undo' }, renameCard: null, RENAME_NO_ANSWER: '', showEditError() {}, refreshNameField() {}, refreshEditActions: () => seen.push(env.pendingRename) }
    run(['renameAnswered'], env).renameAnswered(4, 'accepted'); assert.deepEqual(seen, [null])
  })
  test('EM6: a sky is chosen without Edit', () => {
    const log = []
    const env = { modes: { edit: false }, canEditNow: () => true, setEditMode: () => log.push('edit'), skyAsked: null, skyTexture: () => log.includes('dusk') ? 'dusk.jpg' : '', SKY_AGAIN: Symbol('again'), epSky: { disabled: false }, skyPicker: { refresh() {}, change: (v) => log.push(v) }, showEditError: (t) => log.push(t) }
    run(['canAddHere', 'addRun'], env).addRun('sky', 'dusk'); assert.deepEqual([log, env.skyAsked], [['dusk'], 'dusk.jpg'])
  })
})
