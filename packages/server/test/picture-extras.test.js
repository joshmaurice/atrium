// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// picture-extras.test.js — pictures-notes: the server's rule for `extras.atrium.picture`,
// on `add` and on `send`, and that it is kept. The shared cases are also read by
// apps/client/tests/picture.test.js.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createWorld } from '../src/world.js'
import { checkAtriumExtras, authorizeSend, pictureProblem, PICTURE_OPENS_LEAF } from '../src/send-policy.js'

const at = (path) => fileURLToPath(new URL(`../../../tests/fixtures/${path}`, import.meta.url))
const { vectors } = JSON.parse(readFileSync(at('picture-vectors.json'), 'utf8'))
const model = { url: `/api/models/${'a'.repeat(64)}.glb`, sha256: 'a'.repeat(64), bounds: [1.5, 1, 0.001] }

for (const v of vectors) {
  test(`add: ${v.name}`, () => {
    assert.equal(pictureProblem(v.value, v.onModel), v.problem)
    const got = checkAtriumExtras({ atrium: { ...(v.onModel ? { model } : {}), picture: v.value } })
    assert.equal(got.ok, v.problem === null)
    if (v.problem) assert.equal(got.code, 'INVALID_VALUE')
  })
}

test('send: Opens large, on a picture only, and only true or false; saved with the world', async () => {
  const world = await createWorld(at('space.gltf'))
  const add = (name, atrium) => assert.equal(world.addNode({ name, translation: [0, 1, 0], extras: { atrium } }).ok, true)
  add('Photo', { model, picture: { opens: true } })
  add('Chair', { model })
  const node = (name) => world.som.getNodeByName(name)
  const send = (name, field, value) => authorizeSend({ target: node(name), nodeName: name, field, value })
  assert.equal(send('Photo', PICTURE_OPENS_LEAF, false).ok, true)
  for (const bad of [null, 'false', 0, { opens: false }]) assert.equal(send('Photo', PICTURE_OPENS_LEAF, bad).code, 'INVALID_VALUE')
  assert.equal(send('Chair', PICTURE_OPENS_LEAF, false).ok, false, 'a model can’t be made a picture')
  assert.equal(send('Photo', 'extras.atrium.picture', { opens: false }).code, 'PERMISSION_DENIED', 'the leaf alone can be written')
  assert.equal(world.setField('Photo', PICTURE_OPENS_LEAF, false).ok, true)
  assert.deepEqual(node('Photo').extras.atrium.picture, { opens: false })
  const saved = await world.serialize()
  assert.ok(JSON.stringify(saved).includes('"picture":{"opens":false}'))
})
