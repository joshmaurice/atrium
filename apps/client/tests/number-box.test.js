// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// object-sections step 2 (OS-D5, OS-L7, OS-L8) — where the number box goes, the
// proportions, and app.js's commit from the box, lifted and run.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { numberBoxSpot, NUMBER_BOX_MODES, plainNumber } from '../src/number-box.js'
import { wholeScale, proportionalScale, axisScale, dragFactor, DOUBLE_PX, createWholeScaleHandle } from '../src/whole-scale.js'
import { MIN_SCALE, TRANSFORM_FIELDS, sanitizeTransform, scaleFloor, createEditTracker } from '../src/edit-gesture.js'
import { checkTransformValues } from '../../../packages/server/src/send-policy.js'
import { quatToEulerDeg, eulerDegToQuat } from '../src/rotation-degrees.js'

const code = readFileSync(new URL('../src/app.js', import.meta.url), 'utf-8')
  .split('\n').filter((line) => !line.trim().startsWith('//')).join('\n')
function functionText(name) {
  const at = code.search(new RegExp(`function ${name}\\s*\\(`))
  assert.ok(at >= 0, `app.js has a function ${name}()`)
  const open = code.indexOf('{', code.indexOf(')', at))
  let depth = 0
  for (let i = open; i < code.length; i++) {
    if (code[i] === '{') depth++
    else if (code[i] === '}' && --depth === 0) return code.slice(at, i + 1)
  }
  throw new Error(`unbalanced ${name}`)
}
const near = (a, b, eps = 1e-9) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < eps)
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

describe('OS-L7: where the box goes', () => {
  const box = { w: 270, h: 110 }
  test('the top right corner when nothing is there', () => {
    assert.deepEqual(numberBoxSpot({ view: { w: 1280, h: 800 }, box }), { x: 1000, y: 10 })
  })
  test('clear of the object, of the stick and of the corner, on a laptop and a phone', () => {
    const cases = [
      [{ w: 1280, h: 800 }, [{ x: 12, y: 10, w: 180, h: 60 }, { x: 1150, y: 730, w: 120, h: 60 }]],
      [{ w: 390, h: 844 }, [{ x: 12, y: 10, w: 250, h: 70 }, { x: 32, y: 688, w: 96, h: 96 }, { x: 260, y: 770, w: 120, h: 60 }]],
    ]
    for (const [view, fixed] of cases) {
      for (const object of [{ x: view.w - 200, y: 0, w: 200, h: 120 }, { x: view.w / 2 - 80, y: view.h / 2 - 80, w: 160, h: 160 }]) {
        const s = { ...numberBoxSpot({ view, box, fixed, object }), ...box }
        for (const r of [...fixed, object]) assert.ok(apart(s, r), `${JSON.stringify(s)} over ${JSON.stringify(r)}`)
        assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= view.w && s.y + s.h <= view.h, 'on the view')
      }
    }
  })
  test('it stays where it is while that is clear, and moves when it is not', () => {
    const view = { w: 1280, h: 800 }
    assert.deepEqual(numberBoxSpot({ view, box, current: { x: 10, y: 10 } }), { x: 10, y: 10 })
    assert.notDeepEqual(numberBoxSpot({ view, box, current: { x: 10, y: 10 }, object: { x: 0, y: 0, w: 300, h: 300 } }), { x: 10, y: 10 })
  })
  test('a phone’s keyboard opens over it: it moves into what is left to see', () => {
    const s = numberBoxSpot({ view: { w: 390, h: 380 }, box, current: { x: 10, y: 500 }, object: { x: 100, y: 200, w: 100, h: 100 } })
    assert.ok(s.y + box.h <= 380)
  })
  test('where nothing is clearer it stays put: no hop when the object fills the view', () => {
    const at = { x: 60, y: 200 }
    assert.deepEqual(numberBoxSpot({ view: { w: 390, h: 844 }, box, current: at, object: { x: 0, y: 0, w: 390, h: 844 } }), at)
  })
  test('an object that fills the view: still clear of the page’s controls, on the view', () => {
    const fixed = [{ x: 12, y: 10, w: 250, h: 70 }]
    const s = { ...numberBoxSpot({ view: { w: 390, h: 844 }, box, fixed, object: { x: 0, y: 0, w: 390, h: 844 } }), ...box }
    assert.ok(apart(s, fixed[0]))
  })
  test('a view smaller than the box: never a negative place', () => {
    const s = numberBoxSpot({ view: { w: 200, h: 90 }, box })
    assert.ok(s.x >= 0 && s.y >= 0, JSON.stringify(s))
  })
  test('each mode names a field the tracker knows', () => {
    for (const m of Object.values(NUMBER_BOX_MODES)) assert.ok(TRANSFORM_FIELDS.includes(m.field))
  })
})

describe('OS-L7: Keep proportions', () => {
  test('one number typed scales all three by its ratio, and is exactly what was typed', () => {
    assert.ok(near(proportionalScale([1, 2, 4], 1, 3), [1.5, 3, 6]))
    assert.equal(proportionalScale([0.3, 0.7, 1.1], 1, 1.3)[1], 1.3)
  })
  test('zero or a tiny number stops at the smallest size that keeps the proportions', () => {
    for (const typed of [0, 0.0001]) {
      assert.ok(near(proportionalScale([1, 2, 4], 0, typed), [MIN_SCALE, 2 * MIN_SCALE, 4 * MIN_SCALE]), String(typed))
    }
  })
  test('a zero or negative axis has no ratio: only the typed axis changes', () => {
    assert.deepEqual(proportionalScale([1, 0, 1], 1, 2), [1, 2, 1])
  })
  test('a mirrored object keeps its mirror and its proportions; typed the other way round, that axis alone', () => {
    assert.ok(near(proportionalScale([-1, 1, 2], 1, 2), [-2, 2, 4]))
    assert.deepEqual(proportionalScale([-1, 1, 1], 0, 1), [1, 1, 1])
    assert.deepEqual(proportionalScale([1, 1, 1], 0, -2), [-2, 1, 1], 'either way round (Duet’s C)')
  })
  test('S-1: a small model takes the number typed, smaller or larger', () => {
    assert.ok(near(proportionalScale([0.001, 0.001, 0.001], 0, 0.002), [0.002, 0.002, 0.002]))
    assert.ok(near(proportionalScale([0.001, 0.001, 0.001], 0, 0.0005), [0.0005, 0.0005, 0.0005]))
  })
  test('N-2: too large a number isn’t finite, for the caller to refuse', () => {
    assert.ok(!proportionalScale([1, 2, 4], 0, 1e308).every(Number.isFinite))
  })
})

describe('OS-L8: the all-three handle', () => {
  test('snapped, the largest axis lands on a step and the others follow', () => {
    assert.ok(near(wholeScale([1, 2, 3], 1.12, 0.1), [3.4 / 3, 6.8 / 3, 3.4]))
    assert.equal(wholeScale([0.2, 0.2, 0.2], 1.5, 0.1)[0], 0.3, 'no 0.30000000000000004')
  })
  test('snapped small: at least one step, proportions kept', () => {
    assert.ok(near(wholeScale([1, 1, 2], 0.0001, 0.1), [0.05, 0.05, 0.1]))
  })
  test('S-1: the first touch of a small or uneven object is a small change, snapped or not', () => {
    for (const start of [[0.001, 0.001, 0.001], [0.0001, 0.0001, 0.0001], [2, 0.005, 1], [-0.002, 0.002, 0.002]]) {
      for (const f of [1.06, 0.94]) assert.ok(near(wholeScale(start, f), start.map((v) => v * f)), `${start} by ${f}`)
    }
    assert.ok(near(wholeScale([0.001, 0.001, 0.001], 1.06, 0.1), [0.00106, 0.00106, 0.00106]), 'under a step: not snapped up to one')
    assert.equal(wholeScale([0.05, 0.05, 0.05], 2.3, 0.1)[0], 0.1, 'grown to a step: snapped')
  })
  test('unsnapped, however far down it is dragged: proportions kept, nothing under the minimum', () => {
    const s = wholeScale([1, 2, 4], 1e-9)
    assert.ok(near(s, [MIN_SCALE, 2 * MIN_SCALE, 4 * MIN_SCALE]))
  })
  test('right and up grow, left and down shrink', () => {
    assert.equal(dragFactor(0, 0), 1)
    assert.equal(dragFactor(DOUBLE_PX, 0), 2)
    assert.equal(dragFactor(0, -DOUBLE_PX), 2)
    assert.equal(dragFactor(0, DOUBLE_PX), 0.5)
  })

  /** A stand-in control: three's events, and what it writes at an objectChange. */
  function rig({ mode = 'scale', axis = 'XYZ', step = null, scale = [1, 2, 3], begun = () => true } = {}) {
    const bus = () => { const l = {}; return { on: l, addEventListener: (t, f) => (l[t] ??= []).push(f), fire: (t, e) => (l[t] ?? []).forEach((f) => f(e)) } }
    const surface = bus(), control = Object.assign(bus(), { mode, axis, dragging: false })
    control.object = { scale: { v: scale, toArray() { return [...this.v] }, fromArray(a) { this.v = [...a] } } }
    createWholeScaleHandle({ THREE: null, control, surface, pageScale: () => 1, step: () => step, begun })
    surface.fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 })
    control.dragging = true
    control.fire('dragging-changed', { value: true })
    return { surface, control, change: (x, raw) => { surface.fire('pointermove', { pointerId: 1, clientX: x, clientY: 100 }); control.object.scale.v = raw; control.fire('objectChange') } }
  }
  test('run: three’s own factor (infinite from a press at the centre) is replaced', () => {
    const r = rig()
    r.change(100 + DOUBLE_PX, [Infinity, NaN, 9])
    assert.ok(near(r.control.object.scale.v, [2, 4, 6]))
    r.change(100 - DOUBLE_PX, [9, 9, 9])
    assert.ok(near(r.control.object.scale.v, [0.5, 1, 1.5]), 'from the start each time, and it can shrink')
  })
  test('run: one axis, Move, and after the release are three’s own', () => {
    for (const opts of [{ axis: 'X' }, { mode: 'translate' }]) {
      const r = rig(opts)
      r.change(220, [7, 2, 3])
      assert.deepEqual(r.control.object.scale.v, [7, 2, 3], JSON.stringify(opts))
    }
    const plane = rig({ axis: 'XY', step: 0.1, scale: [0.001, 1, 0.7777] })
    plane.change(220, [0.0012, 1.234, 0.7777])
    assert.deepEqual(plane.control.object.scale.v, [0.0012, 1.2, 0.7777], 'a plane: its two axes, each by the rule; the third untouched')
    const r = rig()
    r.control.fire('dragging-changed', { value: false })
    r.change(220, [7, 7, 7])
    assert.deepEqual(r.control.object.scale.v, [7, 7, 7])
  })
  test('N-5, run: within the slop nothing changes, and the drag is measured from where it begins', () => {
    let begun = false
    const r = rig({ begun: () => begun })
    r.change(112, [9, 9, 9])
    assert.deepEqual(r.control.object.scale.v, [1, 2, 3], 'the slop: unchanged')
    begun = true
    r.change(112 + DOUBLE_PX, [9, 9, 9])
    assert.ok(near(r.control.object.scale.v, [2, 4, 6]), 'from 112, not from the press at 100')
  })
  test('N-3, run: a mode changed in the middle of a drag is three’s own again', () => {
    const r = rig()
    r.control.mode = 'translate'
    r.change(220, [7, 7, 7])
    assert.deepEqual(r.control.object.scale.v, [7, 7, 7])
  })
  test('run: another finger doesn’t steer it', () => {
    const r = rig()
    r.surface.fire('pointerdown', { pointerId: 2, clientX: 10, clientY: 10 })
    r.surface.fire('pointermove', { pointerId: 2, clientX: 900, clientY: 10 })
    r.control.fire('objectChange')
    assert.ok(near(r.control.object.scale.v, [1, 2, 3]))
  })
})

describe('OS6: a number from the box goes through the panel’s commit', () => {
  function page({ selected, blocked = false } = {}) {
    const sent = [], said = []
    const env = {
      plainNumber, sanitizeTransform, fmtField: (field, v) => String(v),
      showEditError: (text) => said.push(text), clearEditError: () => { said.length = 0 },
      selected, sent, epVectorInputs: [], proportionalScale, quatToEulerDeg, eulerDegToQuat,
      editDispatchBlocked: () => blocked, editNoteSeq: null,
      editTracker: { commit: (node, field, value) => sent.push([node.name, field, value]) /* the new length: a seq */ },
      refreshEditVectors: () => {}, refreshSpawnNote: () => {},
    }
    const commit = new Function('env', `with (env) { ${functionText('commitVectorField')}\n return commitVectorField }`)(env)
    return { env, sent, said, commit }
  }
  const boxOf = (shown, typed, keepProportions) => ({ keepProportions, inputs: shown.map((s, i) => ({ value: typed[i], dataset: { shown: s } })) })

  test('Scale, proportions kept: the ratio uses the full number, not the one shown', () => {
    const p = page({ selected: { name: 'crate', scale: [1 / 3, 1, 2] } })
    p.commit('scale', boxOf(['0.333', '1', '2'], ['0.333', '2', '2'], true))
    assert.ok(near(p.sent[0][2], [2 / 3, 2, 4]))
  })
  test('Scale, proportions off; and Move whatever the switch says: that axis alone', () => {
    const p = page({ selected: { name: 'crate', scale: [1, 1, 2], translation: [1, 1, 2] } })
    p.commit('scale', boxOf(['1', '1', '2'], ['1', '2', '2'], false))
    p.commit('translation', boxOf(['1', '1', '2'], ['1', '2', '2'], true))
    assert.deepEqual(p.sent.map((s) => s[2]), [[1, 2, 2], [1, 2, 2]])
  })
  test('not a number, or a block: nothing sent, and the field shows what it did', () => {
    for (const [typed, blocked] of [['abc', false], ['', false], ['5', true]]) {
      const p = page({ selected: { name: 'crate', scale: [1, 1, 1] }, blocked })
      const b = boxOf(['1', '1', '1'], ['1', typed, '1'], true)
      p.commit('scale', b)
      assert.equal(p.sent.length, 0)
      assert.equal(b.inputs[1].value, '1')
      assert.equal(p.said.length, 1, 'and it says why (N-7, N-13)')
    }
  })
  test('C: a negative size on an ordinary axis is refused, whatever Keep proportions says; a mirrored one takes it', () => {
    for (const keep of [true, false]) {
      const p = page({ selected: { name: 'crate', scale: [1, 1, 1] } })
      p.commit('scale', boxOf(['1', '1', '1'], ['-2', '1', '1'], keep))
      assert.equal(p.sent.length, 0)
      assert.match(p.said[0], /negative/)
      const m = page({ selected: { name: 'crate', scale: [-1, 1, 1] } })
      m.commit('scale', boxOf(['-1', '1', '1'], ['-2', '1', '1'], keep))
      assert.deepEqual(m.sent[0][2], keep ? [-2, 2, 2] : [-2, 1, 1])
      m.commit('scale', boxOf(['-1', '1', '1'], ['1', '1', '1'], keep))
      assert.deepEqual(m.sent[1][2], [1, 1, 1], 'typed positive: turned back')
    }
  })
  test('S-1: too small a number goes as far as it can, and says so; too large a one is refused (N-2)', () => {
    const p = page({ selected: { name: 'crate', scale: [1, 1, 1] } })
    p.commit('scale', boxOf(['1', '1', '1'], ['0', '1', '1'], true))
    assert.ok(near(p.sent[0][2], [MIN_SCALE, MIN_SCALE, MIN_SCALE]))
    assert.match(p.said[0], /smallest .* 0\.01/)
    assert.equal(p.env.editNoteSeq, 1, 'that edit’s own answer leaves the message there')
    p.commit('scale', boxOf(['1', '1', '1'], ['2', '1', '1'], true))
    assert.deepEqual(p.said, [], 'a good number clears it')
    const q = page({ selected: { name: 'crate', scale: [1, 2, 4] } })
    q.commit('scale', boxOf(['1', '2', '4'], ['1e308', '2', '4'], true))
    assert.equal(q.sent.length, 0)
    assert.match(q.said[0], /too large/)
  })
  test('N-13: a comma is a decimal one wherever it can’t be a thousand', () => {
    for (const [text, want] of [['1,5', 1.5], ['-0,25', -0.25], [' ,5 ', 0.5], ['1,2345', 1.2345], ['3.5', 3.5]]) assert.equal(Number(plainNumber(text)), want, text)
    for (const text of ['1,000', '1,2,3', '1,5.2']) assert.ok(Number.isNaN(Number(plainNumber(text))), text)
  })
  test('a half-typed number is settled BEFORE the selection changes', () => {
    const body = functionText('selectForEdit')
    assert.ok(body.indexOf('leaveNumberBox()') > 0 && body.indexOf('leaveNumberBox()') < body.indexOf('selected = node'))
  })
})

describe('S-1: the edit path’s own floor (edit-gesture.js)', () => {
  function tracked(scale) {
    const node = { scale }
    let seq = 0
    const t = createEditTracker({
      read: (n, f) => n[f], writeLocal: (n, f, v) => { n[f] = v }, writeSend: (n, f, v) => { n[f] = v; return ++seq },
    })
    return { node, t }
  }
  test('0.01 for an ordinary axis; a hundredth of what it is for one that small already', () => {
    assert.equal(scaleFloor(1), MIN_SCALE)
    assert.equal(scaleFloor(0.02), MIN_SCALE)
    assert.ok(near([scaleFloor(0.001)], [0.00001]))
    assert.equal(scaleFloor(1e-6), 1e-6, 'the server’s limit')
  })
  test('an edit to one axis leaves the others as they are, small or mirrored', () => {
    for (const start of [[0.001, 0.001, 0.001], [-1, 1, 1]]) {
      const { node, t } = tracked(start)
      const want = [start[0], start[1] * 2, start[2]]
      t.commit(node, 'scale', want)
      assert.deepEqual(node.scale, want)
    }
  })
  test('a drag on a small object isn’t enlarged to 0.01', () => {
    const { node, t } = tracked([0.001, 0.001, 0.001])
    const g = t.begin(node)
    g.update({ scale: [0.0011, 0.0011, 0.0011] })
    g.end()
    assert.deepEqual(node.scale, [0.0011, 0.0011, 0.0011])
  })
  test('an Undo puts back exactly what was there', () => {
    for (const was of [[0.001, 0.001, 0.001], [-1, 1, 1]]) {
      const { node, t } = tracked([3, 3, 3])
      t.commit(node, 'scale', was, { record: false })
      assert.deepEqual(node.scale, was)
    }
  })
})

describe('Duet’s second check: one handle, one axis', () => {
  test('A: snapped, a small axis isn’t pulled up to a step, up or down', () => {
    assert.equal(axisScale(0.001, 0.00101, 0.1), 0.00101)
    assert.equal(axisScale(0.03, 0.0294, 0.1), 0.0294)
    assert.equal(axisScale(0.05, 0.12, 0.1), 0.1, 'grown to a step: snapped')
    assert.equal(axisScale(1, 1.234, 0.1), 1.2)
    assert.equal(axisScale(1, 0.01, 0.1), 0.1, 'an ordinary one stops at a step')
  })
  test('B: an axis stays on its side of zero, however far past the centre, snapped or not', () => {
    for (const start of [1, -1, 0.001, -0.001]) for (const step of [null, 0.1]) {
      for (const f of [0.5, 0.05, 0.04, 0.01, 0, -0.01, -0.4, -3]) {
        const v = axisScale(start, start * f, step)
        assert.equal(Math.sign(v), Math.sign(start), `${start} × ${f}, step ${step}: ${v}`)
      }
    }
    assert.equal(axisScale(-1, 0.4), -MIN_SCALE)
    assert.equal(axisScale(1, NaN), 1)
  })
  test('a zero axis in a world’s file: an edit to another axis, and an Undo, send what the server takes', () => {
    assert.deepEqual(sanitizeTransform('scale', [2, 0, 1], [1, 0, 1]), [2, 1e-6, 1])
    const node = { scale: [2, 1, 1] }
    const t = createEditTracker({ read: (n, f) => n[f], writeLocal: (n, f, v) => { n[f] = v }, writeSend: (n, f, v) => { n[f] = v; return 1 } })
    t.commit(node, 'scale', [1, 0, 1], { record: false })
    assert.deepEqual(node.scale, [1, 1e-6, 1])
  })
  test('20,000 edits: the server takes every one, no axis changes side, no other axis changes', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const size = () => 10 ** (rnd() * 8 - 5.9) * (rnd() < 0.2 ? -1 : 1)   // about 1e-6 to 1e2
    for (let n = 0; n < 20000; n++) {
      const start = [size(), size(), size()], i = n % 3, f = rnd() * 4 - 1, step = rnd() < 0.5 ? 0.1 : null
      const one = start.map((v, k) => (k === i ? axisScale(v, v * f, step) : v))
      const all = wholeScale(start, Math.abs(f) + 1e-4, step)
      const typed = proportionalScale(start, i, start[i] * Math.abs(f))
      for (const [what, value] of [['one axis', one], ['the cube', all], ['typed', typed]]) {
        const v = sanitizeTransform('scale', value, start)
        const say = `${what}: ${start} → ${v}`
        assert.equal(checkTransformValues({ scale: v }).ok, true, say)
        assert.ok(v.every((x, k) => Math.sign(x) === Math.sign(start[k])), say)
        if (what === 'one axis') assert.ok(v.every((x, k) => k === i || x === start[k]), say)
        else assert.ok(v.every((x, k) => Math.abs(x / start[k] / (v[0] / start[0]) - 1) < 1e-6), say)
      }
    }
  })
})
