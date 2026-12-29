// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// note.test.js — pictures-notes part 2: what a note is, its card, its words laid out, a text
// file, its halo, Undo, Duplicate and Paste. The browser's part is checks/pictures-notes/nt1.py.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { noteProblem, noteOf, noteFrom, noteWords, sameWords, opensLarge, opensField, cleanText, buildNoteDescriptor, NOTE_SIZE, NOTE_TEXT_MAX, NOTE_LETTERS } from '../src/note.js'
import { layOut, fromRight, drawingPlan, drawWords, wordsBytes, cardFace, createNoteWords, LETTERS_M, WORDS_MAX_POINTS } from '../src/note-words.js'
import { isTextFile, readTextFile, TEXT_FILE_BYTES } from '../src/note-file.js'
import { createNoteCard, roomLeft, DRAFT_BACK, DRAFT_MAYBE } from '../src/note-card.js'
import { indexShown } from '../src/shown-objects.js'
import { isNodeObject, findNodeObject } from '../src/edit-selection.js'
import { createModelForm } from '../src/model-form.js'
import { readUploadFile } from '../src/picture-file.js'
import { pictureItems, objectItems, isGroupItem } from '../src/halo-model.js'
import { createEditUndo } from '../src/edit-undo.js'
import { atriumProblem } from '../src/edit-duplicate.js'
import { ATRIUM_KEYS } from '../src/copy-paste.js'
import { checkAddNode } from '@atrium/client/add-spec'
import { createWorld } from '../../../packages/server/src/world.js'
import { checkAddNode as serverCheck, checkAtriumExtras } from '../../../packages/server/src/send-policy.js'

const { vectors } = JSON.parse(readFileSync(new URL('../../../tests/fixtures/note-vectors.json', import.meta.url), 'utf8'))
const valueOf = (v) => (v.repeat ? { ...v.value, text: v.value.text.repeat(v.repeat) } : v.value)
const note = (text = 'Milk', more = {}) => ({ text, letters: 'normal', opens: true, ...more })
const node = (value, more = {}) => ({ name: 'N', extras: { atrium: { ...(value === undefined ? {} : { note: value }), ...more } } })

describe('the rule', () => {
  for (const v of vectors) test(v.name, () => assert.equal(noteProblem(valueOf(v), v.onModel === true), v.problem))
  test('which objects are notes, and what opens', () => {
    assert.deepEqual([opensLarge(node(note())), opensLarge(node(note('a', { opens: false }))), opensLarge(node(undefined)), opensLarge(null), opensLarge(node({ text: 5 }))], [true, false, null, null, null])
    const picture = node(undefined, { picture: { opens: true }, model: { url: '/a.glb' } })
    assert.deepEqual([opensLarge(picture), opensField(picture), opensField(node(note()))], [true, 'extras.atrium.picture.opens', 'extras.atrium.note.opens'])
  })
  test('what is read is a copy: a later change of the object doesn’t reach an Undo step', () => {
    const n = node(note()), was = noteWords(n)
    n.extras.atrium.note.text = 'Eggs'
    assert.deepEqual(was, { text: 'Milk', letters: 'normal' }); assert.equal(noteOf(n).text, 'Eggs')
    assert.ok(sameWords(was, { ...was })); assert.equal(sameWords(was, null), false); assert.ok(sameWords(null, null))
  })
  test('Duplicate and Undo refuse a malformed one; Paste keeps the key', () => {
    assert.equal(atriumProblem(node(note()).extras), null)
    assert.match(atriumProblem(node(note('')).extras), /note/)
    assert.ok(ATRIUM_KEYS.includes('note'))
  })
  test('an open note says whose it is, or only where, when the server gave no name', () => {
    assert.deepEqual([noteFrom('josh'), noteFrom(undefined), noteFrom('')], ['A note from josh', 'A note in this world', 'A note in this world'])
  })
  test('line ends are one kind, and what a note can’t hold is left out', () => assert.equal(cleanText('a\r\nb\rc\u0000\u001b\td'), 'a\nb\nc\td'))
})

describe('the card in the world', () => {
  const d = buildNoteDescriptor({ name: 'Note', position: [2, 0, 3], rotation: [0, 0, 0, 1], text: 'Hi', letters: 'large' })
  test('its words go with it; it opens large at first; it stands above the floor', () => {
    assert.deepEqual(d.extras.atrium.note, { text: 'Hi', letters: 'large', opens: true })
    assert.ok(Math.abs(d.translation[1] - 1.2) < 1e-9)
  })
  test('client and server both take it, and a world keeps it', async () => {
    assert.equal(checkAddNode(d), null); assert.equal(serverCheck(d), null); assert.ok(checkAtriumExtras(d.extras).ok)
    const world = await createWorld(new URL('../../../tests/fixtures/space.gltf', import.meta.url).pathname)
    assert.ok(world.addNode(d).ok); assert.deepEqual(noteOf(world.som.getNodeByName('Note')), note('Hi', { letters: 'large' }))
  })
  test('every side is turned outward, and is as large as it should be', () => {
    const { attributes: { POSITION: p, NORMAL: n }, indices } = d.mesh.primitives[0]
    const at = (i) => [0, 1, 2].map((k) => p[i * 3 + k]), normal = (i) => [0, 1, 2].map((k) => n[i * 3 + k])
    assert.equal(indices.length, 36)
    let front = 0
    for (let t = 0; t < 36; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(indices[t + k])), u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i])
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = normal(indices[t])
      assert.ok(cross.reduce((s, w, i) => s + w * m[i], 0) > 0, `triangle ${t / 3}`)
      if (m[2] === 1) front += Math.hypot(...cross) / 2
    }
    assert.ok(Math.abs(front - NOTE_SIZE[0] * NOTE_SIZE[1]) < 1e-9)
  })
})

describe('the words on it', () => {
  const measure = (s) => [...s].length   // every character is one wide
  const lay = (text, width, lines) => { const r = layOut(text, { width, lines, measure }); return [r.lines.map((l) => l.text), r.whole] }
  test('broken between words; every line fits', () => {
    assert.deepEqual(lay('the quick brown fox', 10, 5), [['the quick', 'brown fox'], true])
    assert.deepEqual(lay('a\n\nb', 10, 5), [['a', '', 'b'], true], 'an empty line is kept')
    assert.deepEqual(lay('  a\n    b', 10, 5), [['  a', '    b'], true], 'and so is the space before a line')
  })
  test('what doesn’t fit ends in “…”, which fits too', () => {
    assert.deepEqual(lay('one two three four', 9, 1), [['one two…'], false])
    assert.deepEqual(lay('abcdefghij klm', 10, 1), [['abcdefghi…'], false])
    assert.deepEqual(lay('a\nb\nc', 9, 2), [['a', 'b…'], false])
    assert.deepEqual(lay('a\nb\n\nc', 9, 3), [['a', 'b…'], false], 'after words, not on an empty line')
  })
  test('exactly as many lines as there are: nothing was left out', () => {
    assert.deepEqual(lay('a\nb', 9, 2), [['a', 'b'], true])
    assert.deepEqual(lay('one two', 7, 1), [['one two'], true])
    assert.deepEqual(lay('one two   \n\n', 7, 1), [['one two'], true], 'space at the end is not words')
    assert.deepEqual(lay('\n \nHello', 7, 1), [['Hello'], true], 'nor is an empty beginning')
  })
  test('a word longer than a line, and text without spaces, are broken where they must be', () => {
    assert.deepEqual(lay('see https://x.example/abcdef', 10, 9), [['see https:', '//x.exampl', 'e/abcdef'], true])
    assert.deepEqual(lay('你好世界你好世界', 3, 9), [['你好世', '界你好', '世界'], true])
    const joined = layOut('👩‍🚀👩‍🚀👩‍🚀', { width: 6, lines: 9, measure })
    assert.deepEqual(joined.lines.map((l) => l.text), ['👩‍🚀👩‍🚀', '👩‍🚀'], 'an emoji is never cut in two')
  })
  test('a line narrower than one letter still ends', () => assert.equal(lay('abc', 0.5, 99)[0].length, 3))
  test('the longest note, on a small and a huge card, is laid out quickly', () => {
    const t = performance.now()
    for (const text of ['word '.repeat(2000), 'x'.repeat(NOTE_TEXT_MAX), '\n'.repeat(5000) + 'x', '語'.repeat(NOTE_TEXT_MAX)]) { lay(text, 30, 9); lay(text, 400, 4000) }
    assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`)
  })
  test('Hebrew and Arabic run from the right, each paragraph for itself', () => {
    assert.deepEqual([fromRight('שלום world'), fromRight('123 مرحبا'), fromRight('Hello שלום'), fromRight('123'), fromRight('')], [true, true, false, false, false])
    assert.deepEqual(layOut('Hi\nשלום', { width: 9, lines: 9, measure }).lines.map((l) => l.rtl), [false, true])
  })
  test('PN7: a bigger card has more words, not bigger letters', () => {
    const small = drawingPlan(1.5, 1, 'normal'), big = drawingPlan(1.5, 2, 'normal'), sign = drawingPlan(1.5, 1, 'large')
    assert.ok(big.lines > small.lines * 1.9); assert.ok(sign.lines <= small.lines / 2 + 0.5)
    for (const [p, w] of [[small, 1.5], [big, 1.5]]) assert.ok(Math.abs(p.em / p.width * w - LETTERS_M.normal) < 1e-3)
  })
  test('a huge card takes no more memory than its limit, and one with no size has no drawing', () => {
    for (const [w, h] of [[1000, 1000], [30, 0.4], [0.4, 30]]) { const p = drawingPlan(w, h, 'normal'); assert.ok(p.width * p.height <= WORDS_MAX_POINTS * 1.02 && Math.max(p.width, p.height) <= 4096, `${w} × ${h}`) }
    assert.equal(drawingPlan(0, 1, 'normal'), null); assert.equal(drawingPlan(NaN, 1, 'normal'), null)
  })
})

describe('letters too big for the card', () => {
  /** What is drawn, with every character half as wide as it is high, “…” a whole one. */
  function drawn(text, [w, h], letters) {
    const out = [], plan = drawingPlan(w, h, letters)
    const g = { font: '', fillRect() {}, measureText: (s) => ({ width: parseFloat(g.font) * [...s].reduce((n, c) => n + (c === '…' ? 1 : 0.5), 0) }), fillText(s, x, y) { out.push({ text: s, x, y, em: parseFloat(g.font), wide: g.measureText(s).width, align: g.textAlign }) } }
    return { plan, whole: drawWords(g, text, plan), out }
  }
  const NEW = [NOTE_SIZE[0], NOTE_SIZE[1]]
  test('every size has a height, each about twice the one before, and the client and the drawing name the same ones', () => {
    assert.deepEqual(Object.keys(LETTERS_M), [...NOTE_LETTERS])
    NOTE_LETTERS.reduce((a, b) => { assert.ok(Math.abs(LETTERS_M[b] / LETTERS_M[a] - 2) < 0.01); return b })
  })
  test('on a new card: seven lines, three, one, and one', () => assert.deepEqual(NOTE_LETTERS.map((l) => drawingPlan(...NEW, l).lines), [7, 3, 1, 1]))
  test('the letters are never made smaller to fit', () => {
    for (const l of NOTE_LETTERS) for (const size of [NEW, [0.3, 0.2], [6, 4]]) { const p = drawingPlan(...size, l); assert.ok(Math.abs(p.em / p.width * size[0] - LETTERS_M[l]) < 2e-3, `${l} on ${size}`) }
  })
  test('something always shows, and all of it is on the card; words left out leave “…”', () => {
    for (const l of NOTE_LETTERS) {
      for (const size of [NEW, [0.05, 0.03], [0.3, 0.2], [0.2, 3], [3, 0.2], [6, 4], [15, 10]]) {
        for (const text of ['Hi', 'Welcome to the garden', 'word '.repeat(500), '語'.repeat(50), 'שלום עולם']) {
          const { plan, whole, out } = drawn(text, size, l), at = `${l} on ${size}: ${text.slice(0, 12)}`
          assert.ok(out.some((o) => o.text), at)
          assert.equal(whole, !out.at(-1).text.endsWith('…'), at)
          for (const o of out) {
            const left = o.align === 'center' ? o.x - o.wide / 2 : o.align === 'right' ? o.x - o.wide : o.x
            assert.ok(left >= -1 && left + o.wide <= plan.width + 1, `${at}: wide`)
            if (o.align !== 'center') assert.ok(o.y - o.em / 2 >= -1 && o.y + o.em / 2 <= plan.height + 1, `${at}: high`)
          }
        }
      }
    }
  })
  test('too small for one line: “…” alone, in the middle; made bigger, the words come', () => {
    const small = drawn('Hi', [0.75, 0.5], 'giant'); assert.deepEqual([small.plan.lines, small.whole, small.out.map((o) => [o.text, o.x, o.align])], [0, false, [['…', small.plan.width / 2, 'center']]])
    const big = drawn('Hi', NEW, 'giant'); assert.deepEqual([big.whole, big.out.map((o) => o.text)], [true, ['Hi']])
    assert.deepEqual(drawn('W', [0.2, 3], 'giant').out.map((o) => o.text), ['…'], 'too narrow for its one letter')
  })
})

describe('the sheet the words are on', () => {
  class V { constructor() { this.set(1, 1, 1) } set(x, y, z) { Object.assign(this, { x, y, z }) } }
  class Obj { constructor() { this.children = []; this.userData = {}; this.scale = new V(); this.position = new V(); this.parent = null } add(c) { c.removeFromParent(); c.parent = this; this.children.push(c) } removeFromParent() { if (this.parent) { this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null } } getWorldScale(v) { v.set(this.scale.x, this.scale.y, this.scale.z) } }
  const disposed = []
  const THREE = {
    Vector3: V, PlaneGeometry: class {}, DataTexture: class { constructor(data, w, h) { Object.assign(this, { data, w, h }) } dispose() { disposed.push(this) } },
    MeshBasicMaterial: class { constructor() { this.color = { copy: (c) => { this.tint = c } }; this.map = null; this.transparent = false } dispose() {} },
    Mesh: class extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true } },
  }
  function card() {
    const o = new Obj(), group = new Obj(), mesh = new Obj()
    Object.assign(mesh, { isMesh: true, material: { color: 'paper', opacity: 1, transparent: false }, geometry: { boundingBox: { min: { x: -0.5, y: -0.35, z: -0.01 }, max: { x: 0.5, y: 0.35, z: 0.01 } } } })
    o.isNode = true; group.add(mesh); o.add(group)
    return o
  }
  function app({ bytes = 1e9 } = {}) {
    const objects = new Map(), notes = [], budget = { left: bytes, fits: (n) => n <= budget.left, reserve(n) { if (n > this.left) return false; this.left -= n; return true }, release(n) { this.left += n } }
    let texts = []
    const createElement = () => ({ getContext: () => ({ fillRect() {}, measureText: (s) => ({ width: s.length * 14 }), fillText: (s) => texts.push(s), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }) })
    const words = createNoteWords({ THREE, list: () => notes, objectFor: (n) => objects.get(n) ?? null, isNodeObject: (o) => o.isNode === true, budget: () => budget, createElement })
    return { words, objects, notes, budget, put(text, letters = 'normal') { const n = {}, o = card(); objects.set(n, o); notes.push({ node: n, text, letters }); return { n, o, note: notes.at(-1), sheet: () => o.children.find((c) => c.userData.noteWords) } }, look: () => { texts = []; for (let i = 0; i < 15; i++) words.update(); return texts } }
  }
  test('drawn once; again when the words or the size of the letters change', () => {
    const a = app(), n = a.put('Milk')
    assert.deepEqual(a.look(), ['Milk']); assert.deepEqual(a.look(), [])
    n.note.text = 'Eggs'; assert.deepEqual(a.look(), ['Eggs']); n.note.letters = 'large'; assert.deepEqual(a.look(), ['Eggs'])
    assert.equal(n.sheet().visible, true); assert.equal(n.sheet().material.tint, 'paper'); assert.equal(a.words.count, 1)
  })
  test('while it is being resized what is there stretches; when that stops it is drawn once more', () => {
    const a = app(), n = a.put('Milk'); a.look()
    n.o.scale.x = 1.5; assert.deepEqual(a.look(), []); n.o.scale.x = 2; assert.deepEqual(a.look(), []); assert.deepEqual(a.look(), []); assert.deepEqual(a.look(), ['Milk']); assert.deepEqual(a.look(), [])
  })
  test('its memory is counted once, and given back', () => {
    const a = app({ bytes: 1e8 }), n = a.put('Milk'); a.look()
    const p = drawingPlan(1, 0.7, 'normal'); assert.equal(1e8 - a.budget.left, wordsBytes(p.width, p.height))
    n.note.text = 'Eggs'; a.look(); assert.equal(1e8 - a.budget.left, wordsBytes(p.width, p.height))
    a.notes.length = 0; a.look(); assert.equal(a.budget.left, 1e8); assert.equal(n.sheet(), undefined)
    a.put('x'); a.look(); a.words.clear(); assert.equal(a.budget.left, 1e8)
  })
  test('with little memory it is drawn coarser, with none the card is bare, and it comes when there is some', () => {
    const whole = wordsBytes(480, 336), a = app({ bytes: whole / 2 }), n = a.put('Milk'); a.look()
    assert.ok(a.words.bytesFor(n.n) > 0 && a.words.bytesFor(n.n) < whole / 2)
    const b = app({ bytes: 100 }), m = b.put('Milk'); b.look(); assert.equal(m.sheet().visible, false)
    b.budget.left = 1e8; b.look(); assert.equal(m.sheet().visible, true)
  })
  test('a card that grows and shrinks for ever isn’t drawn again at each turn', () => {
    const a = app(), n = a.put('Milk'); a.look()
    for (const x of [1.2, 1.4, 1.4, 1.2, 1, 1, 1.2, 1.4, 1.4, 1.2]) { n.o.scale.x = x; assert.deepEqual(a.look(), [], `at ${x}`) }
  })
  test('S-1: cards there is no memory for don’t hold up those behind them', () => {
    const a = app({ bytes: 1.5 * 2 ** 20 }), big = [0, 1, 2].map(() => { const n = a.put('Big'); n.o.scale.x = 4.5; n.o.scale.y = 4.3; return n })
    const small = [0, 1, 2, 3, 4].map(() => { const n = a.put('x'); n.o.scale.x = 0.2; n.o.scale.y = 0.2; return n })
    for (let i = 0; i < 3; i++) a.look()
    assert.deepEqual([big.map((n) => n.sheet().visible), small.map((n) => n.sheet().visible)], [[false, false, false], [true, true, true, true, true]])
  })
  test('many at once are drawn over several looks', () => {
    const a = app(); for (let i = 0; i < 7; i++) a.put(`n${i}`)
    assert.deepEqual([a.look().length, a.look().length, a.look().length, a.look().length], [3, 3, 1, 0])
  })
  test('the view made again: the same drawing goes to the new object', () => {
    const a = app(), n = a.put('Milk'); a.look(); const sheet = n.sheet(), again = card(); a.objects.set(n.n, again)
    assert.deepEqual(a.look(), []); assert.ok(sheet.parent === again)
  })
  test('a part of a note isn’t taken for its card, and nothing can pick the sheet', () => {
    const o = card(), part = card(); o.children.unshift(part); assert.deepEqual(cardFace(o, (x) => x.isNode === true).size, [1, 0.7])
    assert.equal(cardFace(new Obj(), () => false), null); assert.equal(cardFace(null, () => false), null)
    const a = app(), n = a.put('x'); a.look(); const hits = []; n.sheet().raycast({}, hits); assert.deepEqual(hits, [])
  })
  test('turned over by its scale, the words aren’t in mirror writing', () => {
    const a = app(), n = a.put('Milk'); n.o.scale.x = -1; a.look(); assert.equal(n.sheet().scale.x, -1); assert.equal(n.sheet().scale.y, 0.7)
    // by a group it is in: its own Scale says nothing, its scale in the world does
    const b = app(), m = b.put('Milk'); m.o.getWorldScale = (v) => v.set(-1, 1, 1); b.look(); assert.equal(m.sheet().scale.x, -1)
    const c = app(), k = c.put('Milk'); k.o.scale.y = -1; c.look(); assert.deepEqual([k.sheet().scale.x, k.sheet().scale.y], [1, -0.7])
  })
})

describe('a text file', () => {
  const file = (content, name = 'list.txt', type = '') => new File([content], name, { type })
  const read = async (...a) => readTextFile(file(...a))
  test('which files are one', () => {
    assert.deepEqual(['a.txt', 'A.TXT', 'b.md', 'c.markdown', 'd.glb', 'e.jpg', 'f.html', 'notes'].map((n) => isTextFile({ name: n, type: '' })), [true, true, true, true, false, false, false, false])
    assert.ok(isTextFile({ name: 'notes', type: 'text/plain' })); assert.equal(isTextFile({ name: 'a.csv', type: 'text/plain' }), false)
  })
  test('Windows line ends, accents and other scripts, and a .md as it was typed', async () => {
    assert.deepEqual(await read('Ça va?\r\n你好\r\n'), { ok: true, name: 'list.txt', note: { text: 'Ça va?\n你好' } })
    assert.equal((await read('# Title\n\n- *one*', 'a.md')).note.text, '# Title\n\n- *one*')
    assert.equal((await read('<script>alert(1)</script>')).note.text, '<script>alert(1)</script>')
  })
  test('how it was saved: UTF-8 with a mark, UTF-16, an older Windows file', async () => {
    assert.equal((await read(new Uint8Array([0xef, 0xbb, 0xbf, 0x48, 0x69]))).note.text, 'Hi')
    assert.equal((await read(new Uint8Array([0xff, 0xfe, 0x48, 0, 0x69, 0]))).note.text, 'Hi')
    assert.equal((await read(new Uint8Array([0xfe, 0xff, 0, 0x48, 0, 0x69]))).note.text, 'Hi')
    assert.equal((await read(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).note.text, 'café')
  })
  test('N-11: a file of something else named .txt isn’t taken for an old Windows one', async () => {
    const junk = Uint8Array.from({ length: 400 }, (_, i) => 128 + (i * 37) % 128); assert.match((await read(junk)).message, /isn’t plain text/)
    assert.match((await read(new Uint8Array([0x61, 0xe9, 0x0b, 0x62]))).message, /isn’t plain text/)
  })
  test('empty, too long, or not really text: refused in words, nothing cut off', async () => {
    for (const empty of ['', ' \r\n ']) assert.match((await read(empty)).message, /no words/)
    const long = await read('a'.repeat(NOTE_TEXT_MAX + 1)); assert.equal(long.ok, false); assert.match(long.message, /10,001 characters.*holds 10,000/)
    assert.ok((await read('a'.repeat(NOTE_TEXT_MAX) + '\r\n')).ok, 'a last line end doesn’t count')
    assert.match((await read(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).message, /isn’t plain text/)
    assert.match((await readTextFile({ name: 'a.txt', size: TEXT_FILE_BYTES + 1 })).message, /far too long/)
  })
  test('the Upload card hands its words to the Note card, and closes; a picture named .txt is a picture', async () => {
    const opened = [], form = createModelForm({ elements: {}, deps: { readFile: readUploadFile, openNote: (r) => opened.push(r), uploadFile: () => assert.fail('nothing is sent') } })
    form.open(); assert.equal(await form.chooseFile(file('Milk')), true)
    assert.deepEqual([opened, form.isOpen()], [[{ ok: true, name: 'list.txt', note: { text: 'Milk' } }], false])
    form.open(); await form.chooseFile(file('')); assert.ok(form.isOpen()); assert.match(form.state.error, /no words/); assert.equal(opened.length, 1)
    const png = await readUploadFile(file(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))); assert.equal(png.note, undefined)
  })
})

describe('the Note card', () => {
  function page() {
    const doc = { activeElement: null }, sent = [], said = [], made = {}
    const element = (id) => {
      const listeners = {}
      return made[id] = { id, value: '', textContent: '', disabled: false, readOnly: false, hidden: true, ownerDocument: doc, attributes: {}, classList: { on: new Set(), toggle(c, v) { v ? this.on.add(c) : this.on.delete(c) } },
        setAttribute(k, v) { this.attributes[k] = v }, addEventListener: (t, fn) => { listeners[t] = fn }, fire: (t, e = {}) => listeners[t]?.({ preventDefault() {}, stopPropagation() {}, ...e }),
        focus() { doc.activeElement = this }, blur() { doc.activeElement = null }, contains: (x) => Object.values(made).includes(x) }
    }
    const elements = Object.fromEntries(['card', 'title', 'close', 'says', 'text', 'room', 'error', 'save', 'cancel'].map((k) => [k, element(k)]))
    elements.sizes = Object.fromEntries(NOTE_LETTERS.map((k) => [k, element(k)]))
    const card = createNoteCard({ elements, deps: { showError: (t) => said.push(t) } })
    let seq = 0
    const send = (words, hint) => { sent.push([words, hint]); return ++seq }
    return { card, els: elements, sent, said, fresh: (more = {}) => card.show({ key: 'new', title: 'New note', send, ...more }), edit: (value, more = {}) => card.show({ key: 'id1', title: 'Edit note', node: {}, value, send, ...more }), type(t) { elements.text.value = t; elements.text.fire('input') }, press: (k) => (elements[k] ?? elements.sizes[k]).fire('click') }
  }
  const words = (text, letters = 'normal') => ({ text, letters })

  test('typed, a size chosen, sent once; Add waits for words and says how much room is left', () => {
    const p = page(), done = []; p.fresh({ done: (s) => done.push(s) })
    assert.deepEqual([p.els.card.hidden, p.els.save.disabled, p.els.room.textContent], [false, true, '10,000 characters left'])
    p.type('  \n'); assert.equal(p.els.save.disabled, true)
    p.type('Milk\r\nEggs\n'); p.press('large'); assert.deepEqual(Object.values(p.els.sizes).map((b) => b.attributes['aria-pressed']), ['false', 'true', 'false', 'false']); assert.equal(p.els.save.disabled, false)
    p.els.card.fire('submit'); assert.deepEqual(p.sent, [[words('Milk\nEggs', 'large'), null]])
    p.els.card.fire('submit'); assert.equal(p.sent.length, 1); assert.equal(p.els.text.readOnly, true)
    assert.equal(p.card.onAnswer(1, 'accepted'), true); assert.deepEqual([p.card.isOpen(), done], [false, [1]])
    p.fresh(); assert.equal(p.els.text.value, '', 'the next one starts empty')
  })
  test('too long: said by how much, nothing cut, Add waits', () => {
    const p = page(); p.fresh(); p.type('a'.repeat(NOTE_TEXT_MAX + 1))
    assert.deepEqual([p.els.room.textContent, p.els.save.disabled, p.els.text.value.length], ['1 character too many', true, NOTE_TEXT_MAX + 1]); assert.ok(p.els.room.classList.on.has('nc-over'))
    assert.deepEqual([roomLeft(NOTE_TEXT_MAX), roomLeft(NOTE_TEXT_MAX - 1)], ['0 characters left', '1 character left'])
  })
  test('closed any way but Cancel, the words are there again; Cancel lets them go', () => {
    const p = page()
    for (const shut of [() => p.press('close'), () => p.card.close(), () => p.card.reset(), () => p.els.card.fire('keydown', { key: 'Escape' })]) {
      p.fresh(); p.type('Milk'); shut(); assert.equal(p.card.isOpen(), false)
      p.fresh(); assert.deepEqual([p.els.text.value, p.els.says.textContent], ['Milk', DRAFT_BACK])
    }
    p.press('cancel'); p.fresh(); assert.deepEqual([p.els.text.value, p.els.says.textContent], ['', ''])
  })
  test('refused, or no answer: said on the card, or over the view once it has closed; the words are kept', () => {
    const p = page(); p.fresh(); p.type('Milk'); p.card.save(); p.card.onAnswer(1, 'rejected', 'the world is full')
    assert.deepEqual([p.card.isOpen(), p.els.error.textContent, p.els.text.value, p.els.save.disabled], [true, 'Couldn’t save: the world is full', 'Milk', false])
    p.card.save(); p.card.close(); p.card.onAnswer(2, 'rejected', 'no'); assert.match(p.said[0], /no\. Your words are kept/)
    p.fresh(); assert.equal(p.els.text.value, 'Milk'); p.card.save(); p.card.close(); p.card.onAnswer(3, 'accepted'); p.fresh(); assert.equal(p.els.text.value, '', 'added after it closed: not offered again')
    assert.equal(p.card.onAnswer(99, 'accepted'), false, 'another write’s')
  })
  test('a send that can’t go now, or throws, is said', () => {
    const p = page(); p.fresh({ send: () => null }); p.type('a'); p.card.save(); assert.match(p.els.error.textContent, /Not possible just now/)
    p.fresh({ send: () => { throw new Error('no free name') } }); p.card.save(); assert.equal(p.els.error.textContent, 'Couldn’t save: no free name')
  })
  test('Edit note: what it says now, Save only for a change; another owner’s change shows unless you have typed', () => {
    const p = page(); p.edit(words('Milk')); assert.deepEqual([p.els.text.value, p.els.save.disabled, p.card.unsaved], ['Milk', true, false])
    p.card.update({ value: words('Tea') }); assert.equal(p.els.text.value, 'Tea')
    p.type('Tea, Milk'); assert.equal(p.card.unsaved, true); p.card.update({ value: words('Coffee') }); assert.equal(p.els.text.value, 'Tea, Milk')
    p.card.close(); p.fresh(); assert.equal(p.els.text.value, '', 'a draft belongs to its note'); p.edit(words('Coffee')); assert.equal(p.els.text.value, 'Tea, Milk')
    p.type('Coffee'); p.card.close(); assert.equal(p.card.hasDraft('id1'), false, 'the same as it is: nothing to keep')
  })
  test('the size of the letters alone is a change to a note, and nothing to keep of a new one', () => {
    const p = page(); p.edit(words('Milk')); p.press('large'); assert.equal(p.els.save.disabled, false); p.press('cancel')
    p.fresh(); p.press('large'); p.press('close'); assert.equal(p.card.hasDraft('new'), false)
  })
  test('a file’s words, with its name; words typed before are not lost to them', () => {
    const p = page(); p.fresh(); p.type('Mine'); p.card.close()
    p.fresh({ file: { text: 'From a file', hint: 'list' } }); assert.equal(p.els.text.value, 'From a file'); p.card.save(); assert.deepEqual(p.sent[0], [words('From a file'), 'list']); p.card.onAnswer(1, 'accepted')
    p.fresh(); assert.equal(p.els.text.value, 'Mine')
  })
  test('N-4: a file’s words not finished with come back too, after those typed before; another file doesn’t take their place', () => {
    const p = page(); p.fresh(); p.type('Mine'); p.card.close()
    p.fresh({ file: { text: 'One', hint: 'one' } }); p.type('One, changed'); p.card.close(); p.fresh({ file: { text: 'Two', hint: 'two' } }); p.card.close()
    const back = []; for (let i = 0; i < 4; i++) { p.fresh(); back.push(p.els.text.value); p.press('cancel') }
    assert.deepEqual(back, ['Mine', 'One, changed', 'Two', ''])
  })
  test('S-2: the connection goes with Add on its way: not offered again if it did arrive, said if it can’t be known', () => {
    for (const [there, text, says] of [[true, '', ''], [false, 'Milk', DRAFT_BACK], [null, 'Milk', DRAFT_MAYBE]]) {
      for (const first of ['answer unknown, then reset', 'reset alone', 'closed before']) {
        const p = page(); p.fresh({ send: () => ({ seq: 1, landed: () => there }) }); p.type('Milk'); assert.equal(p.card.save(), 1)
        if (first === 'closed before') p.card.close()
        if (first.startsWith('answer')) p.card.onAnswer(1, 'unknown')
        p.card.reset(); p.fresh(); assert.deepEqual([p.els.text.value, p.els.says.textContent], [text, says], `${there}, ${first}`)
        p.type('Milk and more'); p.card.close(); p.fresh(); assert.equal(p.els.text.value, 'Milk and more', 'other words are never taken for those')
      }
    }
  })
  test('a change to a note that did arrive isn’t offered again', () => {
    const p = page(); p.edit(words('Milk')); p.type('Eggs'); p.card.save(); p.card.reset(); p.edit(words('Eggs')); assert.deepEqual([p.els.says.textContent, p.card.unsaved], ['', false])
  })
  test('N-3: its note has gone: unsaved words become a new note’s; with none, there is nothing to say', () => {
    const p = page(); p.edit(words('Milk')); assert.equal(p.card.gone(), false); assert.equal(p.card.isOpen(), false)
    p.edit(words('Milk')); p.type('Milk, eggs'); assert.equal(p.card.gone(), true); p.fresh(); assert.equal(p.els.text.value, 'Milk, eggs')
  })
  test('while another edit is out Save waits; Ctrl+Enter saves, Enter is a new line', () => {
    const p = page(); p.fresh(); p.type('a'); p.card.update({ value: null, blocked: true }); assert.equal(p.els.save.disabled, true); p.card.update({ value: null, blocked: false })
    p.els.card.fire('keydown', { key: 'Enter' }); assert.equal(p.sent.length, 0); p.els.card.fire('keydown', { key: 'Enter', ctrlKey: true }); assert.equal(p.sent.length, 1)
  })
})

describe('the world looked up by name', () => {
  const obj = (name, more = {}, children = []) => { const o = { type: 'Object3D', name, visible: true, children, ...more }; for (const c of children) c.parent = o; return o }
  test('the same object as findNodeObject finds, none when hidden or under something hidden, names held twice known', () => {
    const mesh = obj('A', { type: 'Mesh' }), a = obj('A', {}, [mesh]), inside = obj('B'), hidden = obj('G', { visible: false }, [inside]), second = obj('A')
    const root = obj('', { type: 'Group' }, [obj('x', { type: 'Group' }, [mesh, a]), hidden, second, obj('C')])
    const index = indexShown({ names: ['A', 'B', 'C', 'A', 'G'], root, isNodeObject })
    for (const name of ['A', 'C', 'none']) assert.ok(index.shown(name) === findNodeObject(root, name), name)
    assert.deepEqual([index.shown('B'), index.shown('G'), index.isDuplicated('A'), index.isDuplicated('C'), index.isDuplicated('none')], [null, null, true, false, false])
    assert.equal(indexShown({ names: [], root: null, isNodeObject }).shown('A'), null)
    root.parent = obj('scene', { visible: false }); assert.equal(indexShown({ names: [], root, isNodeObject }).shown('C'), null)
  })
  test('M-2: a world with as many notes as its limit allows is looked through once, in little time', () => {
    const many = 23_800, names = Array.from({ length: many }, (_, i) => `Note ${i}`), root = obj('', { type: 'Group' }, names.map((n) => obj(n)))
    const t = performance.now(), index = indexShown({ names, root, isNodeObject }); let found = 0
    for (const n of names) if (!index.isDuplicated(n) && index.shown(n)) found += 1
    assert.equal(found, many); assert.ok(performance.now() - t < 500, `${performance.now() - t} ms`)
  })
})

describe('its halo', () => {
  test('its owner: View, Edit note, Opens large; a visitor: View alone', () => {
    const [group] = pictureItems({ kind: 'note', opens: true, waiting: false }, true)
    assert.ok(isGroupItem(group)); assert.deepEqual([group.id, group.items.map((i) => i.id)], ['note', ['view-large', 'edit-note', 'opens-large']])
    assert.deepEqual(pictureItems({ kind: 'note', opens: false }, false).map((i) => i.id), ['view-large'])
    assert.ok(pictureItems({ kind: 'note', opens: true, waiting: true }, true)[0].items.slice(1).every((i) => !i.enabled))
    assert.ok(!pictureItems({ kind: 'picture', opens: true }, true)[0].items.some((i) => i.id === 'edit-note'))
    assert.ok(objectItems({ mode: 'edit', picture: { kind: 'note', opens: true } }).some((i) => i.id === 'note'))
  })
})

describe('Undo', () => {
  function app(value) {
    const n = { ...node(value), children: [], parent: null }, sent = [], errors = []
    let seq = 10
    const put = (field, v) => { sent.push([field, v]); return ++seq }
    const undo = createEditUndo({
      getNodeByName: () => n, checkNewName: () => ({ ok: true }), prepareRestore: () => ({ ok: false, reason: 'x' }),
      sendTransform: () => null, rename: () => null, structural: () => null, select() {}, message: (m) => errors.push(m),
      sendOpens: (_, v) => put('opens', v), sendWords: (_, v) => put('words', v),
    })
    return { n, undo, sent, errors, set: (v) => Object.assign(n.extras.atrium.note, v) }
  }
  test('a change of its words goes back and comes again; one that changed nothing isn’t a step', () => {
    const a = app(note('Milk'))
    a.undo.registerWords(1, { node: a.n, to: { text: 'Eggs', letters: 'large' } }); assert.ok(a.undo.destinationPending())
    a.set({ text: 'Eggs', letters: 'large' }); a.undo.onAccepted(1)
    assert.deepEqual([a.undo.label('undo')], ['Undo Words of “N”'])
    a.undo.registerWords(2, { node: a.n, to: { text: 'Eggs', letters: 'large' } }); a.undo.onAccepted(2); assert.equal(a.undo.undoCount, 1)
    a.undo.run('undo'); assert.deepEqual(a.sent, [['words', { text: 'Milk', letters: 'normal' }]])
    a.set({ text: 'Milk', letters: 'normal' }); a.undo.onAccepted(11); a.undo.run('redo'); assert.deepEqual(a.sent.at(-1), ['words', { text: 'Eggs', letters: 'large' }])
  })
  test('changed elsewhere since: it says so and sends nothing', () => {
    const a = app(note('Milk')); a.undo.registerWords(1, { node: a.n, to: { text: 'Eggs', letters: 'normal' } }); a.set({ text: 'Eggs' }); a.undo.onAccepted(1)
    a.set({ text: 'Tea' }); a.undo.run('undo'); assert.equal(a.sent.length, 0); assert.match(a.errors.join(), /changed elsewhere/)
  })
  test('another session’s words, in while ours were out, are what Undo puts back', () => {
    const a = app(note('Milk')); a.undo.registerWords(1, { node: a.n, to: { text: 'Eggs', letters: 'normal' } })
    a.set({ text: 'Tea' }); a.undo.wordsSet(a.n, { text: 'Tea', letters: 'normal' }); a.set({ text: 'Eggs' }); a.undo.onAccepted(1)
    a.undo.run('undo'); assert.deepEqual(a.sent[0], ['words', { text: 'Tea', letters: 'normal' }])
  })
  test('Opens large on a note is a step too', () => {
    const a = app(note()); a.undo.registerOpens(1, { node: a.n, to: false }); a.set({ opens: false }); a.undo.onAccepted(1); a.undo.run('undo'); assert.deepEqual(a.sent, [['opens', true]])
  })
})
