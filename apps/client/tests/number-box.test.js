// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// object-sections step 2 (OS-D5, OS-L7, OS-L8) — where the number box goes, the
// proportions, and app.js's commit from the box, lifted and run.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { numberBoxSpot, NUMBER_BOX_MODES } from '../src/number-box.js'
import { wholeScale, proportionalScale, dragFactor, DOUBLE_PX, createWholeScaleHandle } from '../src/whole-scale.js'
import { MIN_SCALE, TRANSFORM_FIELDS } from '../src/edit-gesture.js'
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
  test('zero, a negative or a tiny number stops at the smallest size that keeps the proportions', () => {
    for (const typed of [0, -2, 0.0001]) {
      assert.ok(near(proportionalScale([1, 2, 4], 0, typed), [MIN_SCALE, 2 * MIN_SCALE, 4 * MIN_SCALE]), String(typed))
    }
  })
  test('a zero or negative axis has no ratio: only the typed axis changes', () => {
    assert.deepEqual(proportionalScale([1, 0, 1], 1, 2), [1, 2, 1])
    assert.deepEqual(proportionalScale([-1, 1, 1], 1, 2), [-1, 2, 1])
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
  function rig({ mode = 'scale', axis = 'XYZ', step = null, scale = [1, 2, 3] } = {}) {
    const bus = () => { const l = {}; return { on: l, addEventListener: (t, f) => (l[t] ??= []).push(f), fire: (t, e) => (l[t] ?? []).forEach((f) => f(e)) } }
    const surface = bus(), control = Object.assign(bus(), { mode, axis, dragging: false })
    control.object = { scale: { v: scale, toArray() { return [...this.v] }, fromArray(a) { this.v = [...a] } } }
    createWholeScaleHandle({ THREE: null, control, surface, pageScale: () => 1, step: () => step })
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
    const r = rig()
    r.control.fire('dragging-changed', { value: false })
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
    const sent = []
    const env = {
      selected, sent, epVectorInputs: [], proportionalScale, quatToEulerDeg, eulerDegToQuat,
      editDispatchBlocked: () => blocked,
      editTracker: { commit: (node, field, value) => sent.push([node.name, field, value]) },
      refreshEditVectors: () => {}, refreshSpawnNote: () => {},
    }
    const commit = new Function('env', `with (env) { ${functionText('commitVectorField')}\n return commitVectorField }`)(env)
    return { env, sent, commit }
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
    }
  })
  test('a half-typed number is settled BEFORE the selection changes', () => {
    const body = functionText('selectForEdit')
    assert.ok(body.indexOf('leaveNumberBox()') > 0 && body.indexOf('leaveNumberBox()') < body.indexOf('selected = node'))
  })
})
