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

class Obj {
  constructor(kids = []) { this.visible = true; this.children = []; this.parent = null; for (const k of kids) this.add(k) }
  add(k) { k.parent = this; this.children.push(k); return this }
  traverseVisible(fn) { if (!this.visible) return; fn(this); for (const c of this.children) c.traverseVisible(fn) }
}
class Mat { constructor(o = {}) { this.side = 0; this.alphaTest = 0; this.transparent = false; this.map = null; this.alphaMap = null; Object.assign(this, o) } }
class Mesh extends Obj { constructor(...a) { super(); this.isMesh = true; this.geometry = {}; this.material = a.length > 1 ? a[1] : (a[0] ?? new Mat()) } }
const THREE = {
  DoubleSide: 2, AlwaysStencilFunc: 'always', NotEqualStencilFunc: 'notequal',
  ReplaceStencilOp: 'replace', KeepStencilOp: 'keep',
  MeshBasicMaterial: class extends Mat { clone() { return new THREE.MeshBasicMaterial(this) } },
  ShaderMaterial: class extends Mat {},
  Mesh, PlaneGeometry: class {},
  Scene: class extends Obj { constructor() { super(); this.isScene = true } },
  OrthographicCamera: class extends Obj { constructor() { super() } },
}

function rig({ stencil = true } = {}) {
  const calls = []
  const renderer = {
    autoClear: true,
    shadowMap: { autoUpdate: true },
    getContext: () => ({ getContextAttributes: () => ({ stencil }) }),
    clearStencil: () => calls.push({ op: 'clearStencil' }),
    render(root, camera) {
      const seen = []
      root.traverseVisible?.((o) => { if (o.isMesh) seen.push({ o, material: o.material }) })
      calls.push({ op: 'render', root, camera, seen, autoClear: this.autoClear, shadowAuto: this.shadowMap.autoUpdate })
      if (this.throwOn === calls.filter((c) => c.op === 'render').length) throw new Error('lost context')
    },
  }
  const scene = new THREE.Scene()
  const camera = new Obj()
  const spot = createHaloSpotlight({ THREE, renderer })
  return { calls, renderer, scene, camera, spot }
}

test('§13.2: the mask (the object alone), the dimming and the outline, in that order, with all state put back', () => {
  const { calls, renderer, scene, camera, spot } = rig()
  const mat = new Mat()
  const part = new Mesh(mat)
  const line = new Obj(); line.isLine = true
  const object = new Obj([part, new Mesh(), line])
  scene.add(object)
  const outline = new Obj()
  assert.equal(spot.draw(camera, object, [outline]), true)
  const renders = calls.filter((c) => c.op === 'render')
  assert.equal(renders.length, 3)
  const [mask, dim, over] = renders
  assert.ok(mask.root === object, 'S-2 (fresh check): the object is the render root, so the scene\'s lights and render state are untouched')
  assert.equal(mask.seen.length, 2, 'both meshes, and not the line (hidden for the mask pass)')
  for (const { material } of mask.seen) {
    assert.ok(material.colorWrite === false && material.depthTest === false, 'no colour and no depth test: the whole shape')
    assert.equal(material.stencilZPass, 'replace')
  }
  assert.equal(mask.autoClear, false); assert.equal(mask.shadowAuto, false, 'no second shadow pass')
  assert.equal(dim.root.children[0].material.stencilFunc, 'notequal', 'the dimming skips the marked shape')
  assert.ok(over.root === outline, 'the outline is drawn again, over the dimming')
  assert.ok(calls.findIndex((c) => c.op === 'clearStencil') < calls.indexOf(mask), 'the stencil starts clean')
  assert.equal(renderer.autoClear, true); assert.equal(renderer.shadowMap.autoUpdate, true)
  assert.ok(part.material === mat, 'the meshes get their own materials back')
  assert.equal(line.visible, true, 'and the line is shown again')
})

test('S-3 (fresh check): a cut-out texture marks its own shape, not a rectangle', () => {
  const { calls, camera, spot } = rig()
  const leaf = { id: 'leaf.png' }
  const leaves = new Mesh(new Mat({ map: leaf, alphaTest: 0.3, side: 0 }))
  const glassy = new Mesh(new Mat({ map: leaf, transparent: true, side: 1 }))
  const plain = new Mesh(new Mat())
  const multi = new Mesh([new Mat({ alphaMap: leaf, alphaTest: 0.7 }), new Mat()])
  spot.draw(camera, new Obj([leaves, glassy, plain, multi]))
  const seen = calls.find((c) => c.op === 'render').seen
  const by = (mesh) => seen.find((x) => x.o === mesh).material
  assert.ok(by(leaves).map === leaf && by(leaves).alphaTest === 0.3 && by(leaves).side === 0, 'the cut-out and its side are kept')
  assert.ok(by(glassy).map === leaf && by(glassy).alphaTest === 0.5, 'a blended texture is cut at half')
  assert.ok(by(plain).map === null && by(plain).alphaTest === 0, 'a plain material masks whole')
  assert.ok(Array.isArray(by(multi)) && by(multi)[0].alphaTest === 0.7 && by(multi)[0].alphaMap === leaf, 'a multi-material mesh is masked per material')
  assert.ok(by(leaves).colorWrite === false && by(leaves).stencilZPass === 'replace', 'each copy is still a mask')
})

test('§13.2: no stencil buffer, nothing drawn, or a hidden ancestor (N-4): false (the circle), nothing rendered', () => {
  const a = rig({ stencil: false })
  assert.equal(a.spot.draw(a.camera, new Obj([new Mesh()])), false)
  assert.equal(a.calls.length, 0)
  const b = rig()
  assert.equal(b.spot.draw(b.camera, new Obj()), false, 'an empty group')
  const thick = new Mesh(); thick.isLineSegments2 = true
  assert.equal(b.spot.draw(b.camera, new Obj([thick])), false, 'thick lines are not the object')
  assert.equal(b.spot.draw(b.camera, null), false)
  const hidden = new Obj([new Obj([new Mesh()])]); hidden.visible = false
  assert.equal(b.spot.draw(b.camera, hidden.children[0]), false, 'a hidden ancestor: nothing is drawn, so nothing is lit')
  assert.equal(b.calls.length, 0)
})

test('§13.2: a render that throws still puts the renderer and the meshes back', () => {
  const { renderer, camera, spot } = rig()
  renderer.throwOn = 1
  const mat = new Mat()
  const mesh = new Mesh(mat)
  assert.throws(() => spot.draw(camera, new Obj([mesh])))
  assert.equal(renderer.autoClear, true); assert.equal(renderer.shadowMap.autoUpdate, true)
  assert.ok(mesh.material === mat)
})

test('§13.2: the page asks for a stencil buffer and draws the spotlight after each frame', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8')
  assert.match(app, /stencil:\s+true/)
  assert.match(app, /tickEditMode\(\)\n\s+\/\/ halos-2 §13\.2[^\n]*\n\s+objectHalo\?\.afterRender\(\)/)
})
