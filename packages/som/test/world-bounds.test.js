// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// world-bounds.test.js — halos-2 R24: the stored geometry's world bounds, the
// same on the page and the server (the fresh check's M-2 and S-1).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Document, getBounds } from '@gltf-transform/core'
import { SOMDocument } from '../src/SOMDocument.js'
import { worldBounds } from '../src/world-bounds.js'

function boardMesh(doc, half) {
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array([
    -half, -half, 0, half, -half, 0, -half, half, 0, half, half, 0,
  ]))
  return doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos))
}

test('a node with a mesh, moved and scaled: the same box as getBounds', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const n = doc.createNode('Board').setMesh(boardMesh(doc, 1)).setTranslation([10, 2, 0]).setScale([3, 3, 3])
  scene.addChild(n)
  const som = new SOMDocument(doc)
  const b = worldBounds(som.getNodeByName('Board'))
  const ref = getBounds(n)
  assert.deepEqual(b.min, Array.from(ref.min))
  assert.deepEqual(b.max, Array.from(ref.max))
})

test('a group: its parts are included', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const g = doc.createNode('Group').setTranslation([0, 0, 5])
  g.addChild(doc.createNode('A').setMesh(boardMesh(doc, 1)).setTranslation([-4, 0, 0]))
  g.addChild(doc.createNode('B').setMesh(boardMesh(doc, 1)).setTranslation([4, 0, 0]))
  scene.addChild(g)
  const som = new SOMDocument(doc)
  assert.deepEqual(worldBounds(som.getNodeByName('Group')), { min: [-5, -1, 5], max: [5, 1, 5] })
})

test('no geometry: null', () => {
  const doc = new Document()
  doc.createScene('Scene').addChild(doc.createNode('Empty'))
  assert.equal(worldBounds(new SOMDocument(doc).getNodeByName('Empty')), null)
  assert.equal(worldBounds(null), null)
})

test('M-2: an ingested external model is skipped when isExternal says so, as the server never has it', () => {
  const doc = new Document()
  doc.createScene('Scene').addChild(doc.createNode('Container'))
  const ext = new Document()
  ext.createScene('Ext').addChild(ext.createNode('Big').setMesh(boardMesh(ext, 5)))
  const som = new SOMDocument(doc)
  som.ingestExternalScene('Container', ext)
  const container = som.getNodeByName('Container')
  assert.ok(worldBounds(container), 'without the predicate the page would count the model')
  assert.equal(worldBounds(container, { isExternal: (n) => som.isExternalNode(n) }), null,
    'with it, the page measures what the server does: nothing')
})

// ── halos-2 §13.3 (Duet's S-1, S-3, N-5) ───────────────────────────────────

const close = (a, b, msg) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${msg}: ${a} vs ${b}`))

test('S-3: a rotated child in a moved, scaled, rotated group (the matrix carried down the walk)', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const s = Math.SQRT1_2
  // the group turns 90° about Y and doubles; the child turns 90° about Z
  const g = doc.createNode('Group').setTranslation([10, 0, 0]).setRotation([0, s, 0, s]).setScale([2, 2, 2])
  const c = doc.createNode('Part').setMesh(boardMesh(doc, 1)).setTranslation([0, 0, 3]).setRotation([0, 0, s, s])
  g.addChild(c)
  scene.addChild(g)
  const som = new SOMDocument(doc)
  const b = worldBounds(som.getNodeByName('Group'))
  // the same eight corners through glTF-Transform's own world matrix
  const m = c.getWorldMatrix()
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const w = [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[12 + i])
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], w[i]); max[i] = Math.max(max[i], w[i]) }
  }
  close(b.min, min, 'min'); close(b.max, max, 'max')
  close(b.min, [16, -2, -2], 'by hand min'); close(b.max, [16, 2, 2], 'by hand max')
})

test('S-3: a deep chain measures what getWorldMatrix gives at its tip', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  let parent = doc.createNode('Root').setTranslation([1, 2, 3])
  scene.addChild(parent)
  let tip = parent
  for (let i = 0; i < 20; i++) {
    const n = doc.createNode(`L${i}`).setTranslation([0.5, 0, 0]).setRotation([0, 0, Math.sin(0.05), Math.cos(0.05)])
    tip.addChild(n); tip = n
  }
  tip.setMesh(boardMesh(doc, 1))
  const som = new SOMDocument(doc)
  const b = worldBounds(som.getNodeByName('Root'))
  const ref = getBounds(tip)
  close(b.min, Array.from(ref.min), 'min'); close(b.max, Array.from(ref.max), 'max')
})

test('S-3: a mixed subtree counts only its stored parts', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const g = doc.createNode('Kiosk')
  g.addChild(doc.createNode('Panel').setMesh(boardMesh(doc, 1)))
  g.addChild(doc.createNode('Holder').setTranslation([0, 0, 2]))
  scene.addChild(g)
  const ext = new Document()
  ext.createScene('Ext').addChild(ext.createNode('Huge').setMesh(boardMesh(ext, 50)))
  const som = new SOMDocument(doc)
  som.ingestExternalScene('Holder', ext)
  const b = worldBounds(som.getNodeByName('Kiosk'), { isExternal: (n) => som.isExternalNode(n) })
  assert.deepEqual(b, { min: [-1, -1, 0], max: [1, 1, 0] })
})

test('S-3: an accessor whose array is replaced is measured again', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const mesh = boardMesh(doc, 1)
  scene.addChild(doc.createNode('Board').setMesh(mesh))
  const som = new SOMDocument(doc)
  const node = som.getNodeByName('Board')
  assert.deepEqual(worldBounds(node).max, [1, 1, 0])
  mesh.listPrimitives()[0].getAttribute('POSITION').setArray(new Float32Array([-3, -3, 0, 3, 3, 0]))
  assert.deepEqual(worldBounds(node).max, [3, 3, 0])
})

test('S-1: past the node budget the measure gives up (null, the plain 10 m)', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const g = doc.createNode('Many')
  for (let i = 0; i < 20; i++) g.addChild(doc.createNode(`P${i}`).setMesh(boardMesh(doc, 1)).setTranslation([i, 0, 0]))
  scene.addChild(g)
  const som = new SOMDocument(doc)
  const many = som.getNodeByName('Many')
  assert.ok(worldBounds(many, { budget: 21 }), '21 nodes fit a budget of 21')
  assert.equal(worldBounds(many, { budget: 20 }), null, 'one past the budget: null')
})

test('N-5: a node that throws while measured gives null, never a throw', () => {
  const bad = { _node: { getWorldMatrix() { throw new Error('broken') } }, children: [] }
  assert.equal(worldBounds(bad), null)
})

test('S-1 (the fresh check of §13): a wide group is refused within the budget, before its children\'s matrices are built', () => {
  const doc = new Document()
  const scene = doc.createScene('Scene')
  const g = doc.createNode('Wide')
  for (let i = 0; i < 200; i++) g.addChild(doc.createNode(`W${i}`).setMesh(boardMesh(doc, 1)))
  scene.addChild(g)
  const som = new SOMDocument(doc)
  const wide = som.getNodeByName('Wide')
  let reads = 0
  for (const c of wide.children) {
    const own = c._node.getMatrix.bind(c._node)
    c._node.getMatrix = () => { reads++; return own() }
  }
  assert.equal(worldBounds(wide, { budget: 50 }), null, 'past the budget: null')
  assert.ok(reads <= 50, `no more than the budget's matrices were built (${reads})`)
  reads = 0
  assert.ok(worldBounds(wide, { budget: 201 }), 'the whole group fits a budget of 201')
  assert.equal(reads, 200)
})
