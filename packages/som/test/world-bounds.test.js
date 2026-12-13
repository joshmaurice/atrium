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
