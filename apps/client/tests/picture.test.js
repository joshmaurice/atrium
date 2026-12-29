// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// picture.test.js — pictures-notes part 1: what a picture is, its file, its halo, Undo,
// Duplicate and Paste. The browser's part is checks/pictures-notes/pn1.py.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pictureProblem, isPicture, pictureOpens, hangPicture, largestImage } from '../src/picture.js'
import { sniffPicture, fitted, makePictureGlb, readPictureFile, readUploadFile, saysPicture, MAX_PIXELS } from '../src/picture-file.js'
import { readGlb, glbImages, imageHeader, preflightProblem, estimateTextureBytes } from '../../../packages/renderer-three/src/model-parse.js'
import { glbLayoutOk } from '../../../packages/server/src/model-files.js'
import { modelExtrasProblem } from '@atrium/client/model-spec'
import { pictureItems, objectItems, isGroupItem } from '../src/halo-model.js'
import { createEditUndo } from '../src/edit-undo.js'
import { atriumProblem } from '../src/edit-duplicate.js'
import { ATRIUM_KEYS } from '../src/copy-paste.js'
import { buildModelDescriptor, checkSummary, checkResult } from '../src/model-form.js'

const core = await import('../../../packages/som/node_modules/@gltf-transform/core/dist/index.modern.js')
const extensions = await import('../../../packages/server/node_modules/@gltf-transform/extensions/dist/index.modern.js')

const { vectors } = JSON.parse(readFileSync(new URL('../../../tests/fixtures/picture-vectors.json', import.meta.url), 'utf8'))
const SHA = 'a'.repeat(64)
const model = { url: `/api/models/${SHA}.glb`, sha256: SHA, bounds: [1.5, 1, 0.001] }
const node = (picture, more = {}) => ({ name: 'P', extras: { atrium: { model, ...(picture === undefined ? {} : { picture }), ...more } } })

/** A real PNG header of a size; `imageHeader` reads no further. */
function png(width, height, pad = 0) {
  const b = Buffer.alloc(33 + pad)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b)
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20); b[24] = 8; b[25] = 2
  return new Uint8Array(b)
}
function drawing(width, height, log = []) {
  return {
    open: async () => ({ width, height, close: () => log.push('closed') }),
    draw: async (_, size) => { log.push([size.width, size.height]); return { bytes: png(size.width, size.height), mimeType: 'image/png' } },
  }
}
const loadGltf = async () => ({ core, extensions })
const jpegFile = (name = 'IMG_1.jpg') => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(20).fill(0)])], name, { type: 'image/jpeg' })

describe('the rule', () => {
  for (const v of vectors) test(v.name, () => assert.equal(pictureProblem(v.value, v.onModel), v.problem))
  test('which objects are pictures, and whether they open', () => {
    assert.deepEqual([pictureOpens(node({ opens: true })), pictureOpens(node({ opens: false })), pictureOpens(node(undefined)), pictureOpens(null), pictureOpens({ duplicateName: 'x' })], [true, false, null, null, null])
    assert.equal(isPicture({ extras: { atrium: { picture: { opens: true } } } }), false, 'not without its model')
  })
  test('Duplicate and Undo refuse a malformed one; Paste keeps the key', () => {
    assert.equal(atriumProblem(node({ opens: true }).extras), null)
    assert.match(atriumProblem(node({ opens: 1 }).extras), /picture/)
    assert.ok(ATRIUM_KEYS.includes('picture'))
  })
})

describe('the file', () => {
  test('kinds, by their bytes', () => {
    const s = (...parts) => sniffPicture(new Uint8Array(Buffer.concat([...parts.map((p) => Buffer.from(p, 'latin1')), Buffer.alloc(8)])))
    assert.deepEqual([s('\xff\xd8\xff\xe1'), s('\x89PNG\r\n'), s('GIF89a'), s('RIFF\0\0\0\0WEBP'), s('BM'), s('\0\0\0\x18ftypheic'), s('\0\0\0\x18ftypavif')],
      ['jpeg', 'png', 'gif', 'webp', 'bmp', 'heic', 'avif'])
    assert.deepEqual([s('glTF'), s('PK\x03\x04'), s('RIFF\0\0\0\0WAVE'), s('\0\0\0\x18ftypisom'), sniffPicture(new Uint8Array(0))], [null, null, null, null, null], 'a model, a zip, a sound, a film, nothing')
  })
  test('fitted never enlarges, and never reaches nothing', () => {
    assert.deepEqual(fitted(4000, 3000, 1024), { width: 1024, height: 768 })
    assert.deepEqual(fitted(800, 600, 1024), { width: 800, height: 600 })
    assert.deepEqual(fitted(40000, 10, 1024), { width: 1024, height: 1 })
  })
  test('two sizes in one .glb; only the one in the world takes texture memory', async () => {
    const log = []
    const got = await readPictureFile(jpegFile(), 'jpeg', { loadGltf, drawing: drawing(4000, 3000, log) })
    assert.ok(got.ok); assert.deepEqual(got.picture, { width: 4000, height: 3000 }); assert.equal(got.name, 'IMG_1.jpg')
    assert.deepEqual(log, [[1024, 768], [2048, 1536], 'closed'])
    assert.ok(glbLayoutOk(Buffer.from(got.bytes)), 'the server takes it')
    const { json, bin } = readGlb(got.bytes)
    assert.ok(saysPicture(json.asset))
    const images = glbImages(json, bin)
    assert.equal(images.length, 2)
    const pre = preflightProblem(json, images)
    assert.equal(pre.reason, null); assert.equal(pre.textureBytes, estimateTextureBytes(1024, 768))
    const large = largestImage(images, imageHeader)
    assert.deepEqual([large.width, large.height, large.mimeType], [2048, 1536, 'image/png'])
    assert.ok(json.materials[0].extensions.KHR_materials_unlit)
  })
  test('a small one is stored once', async () => {
    const got = await readPictureFile(jpegFile(), 'jpeg', { loadGltf, drawing: drawing(300, 900) })
    const { json, bin } = readGlb(got.bytes)
    assert.equal(json.images.length, 1)
    assert.equal(largestImage(glbImages(json, bin), imageHeader).height, 900)
  })
  test('upright, 1.5 m on its long side, about its middle', async () => {
    const world = { bytes: png(10, 20), mimeType: 'image/jpeg' }
    const { json } = readGlb(await makePictureGlb({ world, large: null, width: 10, height: 20, gltf: { core, extensions } }))
    const at = json.accessors[json.meshes[0].primitives[0].attributes.POSITION]
    assert.deepEqual([at.min, at.max], [[-0.375, -0.75, 0], [0.375, 0.75, 0]])
    assert.equal(json.materials[0].alphaMode ?? 'OPAQUE', 'OPAQUE')
  })
  test('refused in words', async () => {
    const bad = { open: async () => { throw new Error('no') } }
    assert.match((await readPictureFile(jpegFile(), 'heic', { drawing: bad })).message, /heic.*JPEG/)
    assert.match((await readPictureFile(jpegFile(), 'jpeg', { drawing: bad })).message, /can’t open this picture/)
    const log = []
    const huge = await readPictureFile(jpegFile(), 'jpeg', { loadGltf, drawing: drawing(MAX_PIXELS, 2, log) })
    assert.match(huge.message, /too large/); assert.deepEqual(log, ['closed'])
    assert.match((await readPictureFile(jpegFile(), 'jpeg', { sourceLimits: { fileBytes: 3 }, drawing: bad })).message, /The most Atrium can open/)
  })
  test('stops when the card has moved on', async () => {
    const stop = new AbortController(), log = []
    const d = drawing(4000, 3000, log)
    const got = await readPictureFile(jpegFile(), 'jpeg', { loadGltf, signal: stop.signal, drawing: { ...d, draw: async (...a) => { stop.abort(); return d.draw(...a) } } })
    assert.equal(got.aborted, true); assert.deepEqual(log, [[1024, 768], 'closed'], 'one drawn, then let go')
  })
  test('the Upload card: the file says which it is, whatever its name', async () => {
    const got = await readUploadFile(jpegFile('photo.glb'), { loadGltf, drawing: drawing(20, 10) })
    assert.ok(got.picture)
    const other = await readUploadFile(new File(['hello there, words'], 'x.png'), { loadGltf })
    assert.equal(other.ok, false); assert.match(other.message, /JPEG or PNG/)
  })
})

describe('adding it', () => {
  test('marked as a picture, and hung above the floor', () => {
    assert.deepEqual(hangPicture([2, 0, 3], [1.5, 1, 0.001]), [2, 0.9, 3])
    const d = buildModelDescriptor({ name: 'P', position: [2, 0, 3], rotation: [0, 0, 0, 1], ...model, picture: true })
    assert.deepEqual(d.extras.atrium.picture, { opens: true }); assert.deepEqual(d.translation, [2, 0.9, 3])
    assert.equal(modelExtrasProblem(d.extras), null)
    const m = buildModelDescriptor({ name: 'M', position: [2, 0, 3], rotation: [0, 0, 0, 1], ...model })
    assert.deepEqual([Object.hasOwn(m.extras.atrium, 'picture'), m.translation], [false, [2, 0, 3]], 'a model is as before')
  })
  test('the card says its own size, not its vertices', () => {
    assert.equal(checkSummary(checkResult({ picture: true, bytes: 1048576, vertices: 4 }), null, { width: 4000, height: 3000 }), 'Picture, 4000 × 3000. It takes 1.0 MB here')
    assert.match(checkSummary(checkResult({ picture: true, bytes: 1048576 })), /^Picture\. /)
    assert.match(checkSummary(checkResult({ bytes: 1048576, vertices: 4 })), /^Loaded: 4 vertices/)
  })
})

describe('its halo (PN2)', () => {
  test('the owner has View and Opens large; anyone else has View', () => {
    const [group] = pictureItems({ opens: true }, true)
    assert.ok(isGroupItem(group) && group.live)
    assert.deepEqual(group.items.map((i) => [i.id, i.pressed]), [['view-large', undefined], ['opens-large', true]])
    assert.deepEqual(pictureItems({ opens: false }, false).map((i) => i.id), ['view-large'], 'scenery can still be viewed')
    assert.equal(pictureItems({ opens: false, waiting: true }, true)[0].items[1].enabled, false)
    assert.deepEqual(pictureItems(null, true), [])
  })
  test('on the ring', () => {
    assert.ok(objectItems({ mode: 'edit', picture: { opens: true } }).some((i) => i.id === 'picture'))
    assert.equal(objectItems({ mode: 'inspect', picture: { opens: true } })[0].id, 'view-large')
    assert.ok(!objectItems({ mode: 'edit', picture: null }).some((i) => i.id === 'picture'))
  })
})

describe('Undo of Opens large', () => {
  function app() {
    let seq = 0
    const sent = new Map(), messages = []
    const p = { ...node({ opens: true }), children: [], parent: null }
    const undo = createEditUndo({
      getNodeByName: (n) => (n === 'P' ? p : null), checkNewName: () => ({ ok: true }), prepareRestore: () => ({ ok: false, reason: 'x' }),
      sendTransform: () => null, rename: () => null, structural: () => null, select: () => {}, message: (t) => messages.push(t),
      sendOpens: (_, value) => { sent.set(++seq, value); return seq },
    })
    return {
      undo, p, messages,
      change(to) { sent.set(++seq, to); undo.registerOpens(seq, { node: p, to }); return seq },
      accept(s = seq) { p.extras.atrium.picture = { opens: sent.get(s) }; undo.onAccepted(s) },
    }
  }
  test('there and back, off being a value like any other', () => {
    const a = app()
    a.change(false); assert.ok(a.undo.destinationPending()); a.accept()
    assert.equal(a.undo.label('undo'), 'Undo Opens large for “P”')
    assert.ok(a.undo.run('undo')); a.accept(); assert.equal(pictureOpens(a.p), true)
    assert.ok(a.undo.run('redo')); a.accept(); assert.equal(pictureOpens(a.p), false)
    assert.ok(a.undo.run('undo')); a.accept(); assert.equal(pictureOpens(a.p), true, 'back from false too')
  })
  test('a refused change records nothing; one changed elsewhere isn’t undone', () => {
    const a = app()
    a.undo.onRejected(a.change(false), { message: 'no' }); assert.equal(a.undo.undoCount, 0)
    a.change(false); a.accept(); a.p.extras.atrium.picture = { opens: true }
    a.undo.run('undo'); assert.match(a.messages.at(-1), /changed elsewhere/)
  })
})

test('S-6: an image larger than the page would draw isn’t opened large; a smaller one in the same file is', () => {
  const images = [{ bytes: [9000, 10] }, { bytes: [2048, 1365] }, { bytes: [1024, 683] }], header = ([width, height]) => ({ format: 'png', width, height })
  assert.equal(largestImage(images, header).width, 2048); assert.equal(largestImage(images.slice(0, 1), header), null)
})
test('S-3: a photo too large to open is refused by what it says of itself, before it is opened', async () => {
  let opened = 0
  const drawing = { open: async () => { opened += 1; return { width: 10, height: 10, close() {} } }, draw: async () => { throw new Error('stop') } }
  const file = new File([new Uint8Array(100)], 'big.jpg')
  const no = await readPictureFile(file, 'jpeg', { drawing, headerOf: () => ({ width: 12000, height: 9000 }) })
  assert.deepEqual([no.ok, opened], [false, 0]); assert.match(no.message, /12000 × 9000, too large/)
  for (const headerOf of [() => null, () => { throw new Error('odd') }, () => ({ width: 10, height: 10 })]) await readPictureFile(file, 'jpeg', { drawing, headerOf })
  assert.equal(opened, 3, 'one that says nothing, or a size that fits, is opened')
})
