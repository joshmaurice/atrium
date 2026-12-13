// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// halo-spotlight.test.js — halos-2 §13.2: the object's own shape is the
// spotlight. A fake THREE and a recording renderer: the passes, their order,
// and that every piece of renderer and scene state is put back.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHaloSpotlight } from '../src/halo-spotlight.js'

class Layers {
  constructor() { this.mask = 1 }
  set(n) { this.mask = 1 << n }
  enable(n) { this.mask |= 1 << n }
  disable(n) { this.mask &= ~(1 << n) }
  isEnabled(n) { return (this.mask & (1 << n)) !== 0 }
}
class Obj {
  constructor(kids = []) { this.layers = new Layers(); this.visible = true; this.children = kids }
  traverseVisible(fn) { if (!this.visible) return; fn(this); for (const c of this.children) c.traverseVisible(fn) }
}
class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g ?? {}; this.material = m } }
const THREE = {
  DoubleSide: 2, AlwaysStencilFunc: 'always', NotEqualStencilFunc: 'notequal',
  ReplaceStencilOp: 'replace', KeepStencilOp: 'keep',
  MeshBasicMaterial: class { constructor(o) { Object.assign(this, o) } },
  ShaderMaterial: class { constructor(o) { Object.assign(this, o) } },
  Mesh, PlaneGeometry: class {},
  Scene: class extends Obj { add(o) { this.children.push(o) } },
  OrthographicCamera: class extends Obj {},
}

function rig({ stencil = true } = {}) {
  const calls = []
  const renderer = {
    autoClear: true,
    shadowMap: { autoUpdate: true },
    getContext: () => ({ getContextAttributes: () => ({ stencil }) }),
    clearStencil: () => calls.push({ op: 'clearStencil' }),
    render(scene, camera) {
      calls.push({ op: 'render', scene, camera, override: scene.overrideMaterial, background: scene.background,
        autoClear: this.autoClear, shadowAuto: this.shadowMap.autoUpdate, cameraMask: camera.layers.mask })
      if (this.throwOn === calls.filter((c) => c.op === 'render').length) throw new Error('lost context')
    },
  }
  const scene = new THREE.Scene()
  scene.background = 'sky'
  const camera = new Obj()
  const spot = createHaloSpotlight({ THREE, renderer, scene })
  return { calls, renderer, scene, camera, spot }
}

test('§13.2: the mask, the dimming and the outline, in that order, with all state put back', () => {
  const { calls, renderer, scene, camera, spot } = rig()
  const part = new Mesh()
  const object = new Obj([part, new Mesh()])
  const outline = new Obj()
  assert.equal(spot.draw(camera, object, [outline]), true)
  const renders = calls.filter((c) => c.op === 'render')
  assert.equal(renders.length, 3)
  const [mask, dim, over] = renders
  assert.ok(mask.scene === scene && mask.override?.colorWrite === false && mask.override.depthTest === false,
    'the mask draws the scene through a colourless, depth-blind material: the whole shape')
  assert.equal(mask.override.stencilZPass, 'replace')
  assert.equal(mask.background, null, 'no sky drawn in the mask pass')
  assert.equal(mask.cameraMask, 1 << 31, 'only the object (its layer) is drawn in the mask pass')
  assert.equal(mask.autoClear, false); assert.equal(mask.shadowAuto, false, 'no second shadow pass')
  assert.equal(dim.scene.children[0].material.stencilFunc, 'notequal', 'the dimming skips the marked shape')
  assert.ok(over.scene === outline, 'the outline is drawn again, over the dimming')
  assert.ok(calls.findIndex((c) => c.op === 'clearStencil') < calls.indexOf(mask), 'the stencil starts clean')
  assert.equal(renderer.autoClear, true); assert.equal(renderer.shadowMap.autoUpdate, true)
  assert.equal(scene.background, 'sky'); assert.equal(scene.overrideMaterial, undefined)
  assert.equal(camera.layers.mask, 1)
  assert.equal(part.layers.isEnabled(31), false, 'the meshes leave the mask layer again')
})

test('§13.2: no stencil buffer, or nothing drawn in the object: false (the circle), nothing rendered', () => {
  const a = rig({ stencil: false })
  assert.equal(a.spot.draw(a.camera, new Obj([new Mesh()])), false)
  assert.equal(a.calls.length, 0)
  const b = rig()
  assert.equal(b.spot.draw(b.camera, new Obj()), false, 'an empty group')
  const thick = new Mesh(); thick.isLineSegments2 = true
  assert.equal(b.spot.draw(b.camera, new Obj([thick])), false, 'thick lines are not the object')
  assert.equal(b.spot.draw(b.camera, null), false)
  assert.equal(b.calls.length, 0)
})

test('§13.2: a render that throws still puts the renderer, the scene and the camera back', () => {
  const { renderer, scene, camera, spot } = rig()
  renderer.throwOn = 1
  assert.throws(() => spot.draw(camera, new Obj([new Mesh()])))
  assert.equal(renderer.autoClear, true); assert.equal(renderer.shadowMap.autoUpdate, true)
  assert.equal(scene.background, 'sky'); assert.equal(scene.overrideMaterial, undefined); assert.equal(camera.layers.mask, 1)
})

test('§13.2: the page asks for a stencil buffer and draws the spotlight after each frame', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8')
  assert.match(app, /stencil:\s+true/)
  assert.match(app, /tickEditMode\(\)\n\s+\/\/ halos-2 §13\.2[^\n]*\n\s+objectHalo\?\.afterRender\(\)/)
})
