// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * note-words.js — a note's words, drawn on its card (devtasks/PREBRIEF-pictures-notes.md §3.5, N3).
 *
 * Each page draws them itself; the picture of them is neither stored nor sent. The letters
 * keep their size in metres, so a bigger card shows more words (PN7). What doesn't fit ends
 * in "…", and a card too small for any of it shows that alone: there are words, and a bigger
 * card, or a tap, shows them. The words are on a thin sheet just in front of the card, inside the card's own
 * object: it is moved, hidden and lit up with it, and nothing can pick it.
 *
 * The sheet's points are kept as numbers, not as a canvas (`rowsUp`, open-marks.js): a phone
 * that takes its graphics memory back clears a canvas for good.
 */

import { rowsUp } from './open-marks.js'

/**
 * The height of the letters (their em), in metres. Normal can be read from where you see
 * yourself standing in front of the card, which is about 6 m from the eye.
 */
export const LETTERS_M = Object.freeze({ normal: 0.09, large: 0.18, huge: 0.36, giant: 0.72 })
const LINE = 1.3                 // from one line to the next, in ems
const FIRST = 1.15               // the first needs no room above it
const MARGIN_M = 0.07
/** How finely a card is drawn, and the most points it takes. */
export const WORDS_PX_PER_M = 480
export const WORDS_MAX_POINTS = 1_500_000
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif'
const INK = '#1f2430'

/** Four bytes a point, and a third more for its smaller copies (`estimateTextureBytes`). */
export const wordsBytes = (width, height) => Math.ceil(width * height * 16 / 3)

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/
const LETTER = /\p{L}/u
/** Is this paragraph written from the right? Its first letter says. */
export function fromRight(text) {
  const first = LETTER.exec(text)
  return first !== null && RTL.test(first[0])
}

let segmenter = null
/** The characters as a reader counts them: an accent or a joined emoji isn't cut off its letter. */
function characters(text) {
  if (typeof Intl.Segmenter !== 'function') return [...text]
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  return Array.from(segmenter.segment(text), (s) => s.segment)
}

/**
 * The first lines of `text`, broken to a width. A word too long for a line is broken where
 * it must be, which is also how text without spaces (Chinese, say) runs on.
 * @param {string} text
 * @param {{ width: number, lines: number, measure: (s: string) => number }} fit
 * @returns {{ lines: { text: string, rtl: boolean }[], whole: boolean }}  `whole`: nothing was left out
 */
export function layOut(text, { width, lines: most, measure }) {
  const lines = []
  let left = false
  const body = text.replace(/\t/g, '    ').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd()
  for (const paragraph of body.split('\n')) {
    if (lines.length >= most) { left = true; break }
    const rtl = fromRight(paragraph)
    let line = ''
    const full = () => { lines.push({ text: line.trimEnd(), rtl }); line = ''; return lines.length >= most }
    for (const word of paragraph.match(/\s+|\S+/g) ?? []) {
      if (measure(line + word) <= width) { line += word; continue }
      if (/^\s/.test(word)) { if (full()) { left = true; break } continue }   // a line's last space needs no room
      if (measure(word) <= width) { if (full()) { left = true; break } line = word; continue }
      for (const c of characters(word)) {
        if (line !== '' && measure(line + c) > width && full()) { left = true; break }
        line += c
      }
      if (left) break
    }
    if (left) break
    full()
  }
  if (left && lines.length) {
    while (lines.length > 1 && lines.at(-1).text === '') lines.pop()   // “…” goes after words, not on a line of its own
    const last = lines.at(-1)
    let cut = last.text
    while (cut && measure(`${cut}…`) > width) cut = characters(cut).slice(0, -1).join('')
    last.text = `${cut.trimEnd()}…`
  }
  return { lines, whole: !left }
}

/**
 * How a card `width` × `height` metres is drawn: its size in points, and its letters'.
 * @param {number} [finer]  1, or less when memory is short
 */
export function drawingPlan(width, height, letters, finer = 1) {
  const short = Math.min(width, height)
  if (!(short > 0) || !Number.isFinite(width * height)) return null
  const scale = finer * Math.min(WORDS_PX_PER_M, Math.sqrt(WORDS_MAX_POINTS / (width * height)))
  const size = [width, height].map((m) => Math.min(4096, Math.max(1, Math.round(m * scale))))
  const margin = Math.min(MARGIN_M, short * 0.12)
  const em = LETTERS_M[letters] ?? LETTERS_M.normal, room = height - 2 * margin
  return {
    width: size[0], height: size[1], margin: margin * scale, em: em * scale, line: em * LINE * scale,
    // 0: not even one line fits, and the letters aren't made smaller for it
    lines: Math.max(0, 1 + Math.floor((room - em * FIRST) / (em * LINE) + 1e-6)),
  }
}

/** Draws the words on a canvas's context; the paper is white, and the card's own colour is put over it. */
export function drawWords(g, text, plan) {
  g.fillStyle = '#fff'
  g.fillRect(0, 0, plan.width, plan.height)
  g.fillStyle = INK
  g.font = `${plan.em}px ${FONT}`
  g.textBaseline = 'middle'
  const width = plan.width - 2 * plan.margin, measure = (s) => g.measureText(s).width
  const { lines, whole } = layOut(text, { width, lines: plan.lines, measure })
  if (lines.every((l) => l.text === '…') || lines.some((l) => measure(l.text) > width + 1)) { drawDots(g, plan); return false }
  lines.forEach((line, i) => {
    g.direction = line.rtl ? 'rtl' : 'ltr'
    g.textAlign = line.rtl ? 'right' : 'left'
    g.fillText(line.text, line.rtl ? plan.width - plan.margin : plan.margin, plan.margin + plan.em * FIRST / 2 + i * plan.line)
  })
  return whole
}

/** “…” alone, in the middle: as large as the letters, or as the card has room for. */
function drawDots(g, plan) {
  const wide = g.measureText('…').width || plan.em
  const em = Math.min(plan.em, (plan.height - 2 * plan.margin) / FIRST, plan.em * (plan.width - 2 * plan.margin) / wide)
  g.font = `${em}px ${FONT}`
  g.direction = 'ltr'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'   // the dots are on the line, so half their height below the middle
  const { actualBoundingBoxAscent: up = 0, actualBoundingBoxDescent: down = 0 } = g.measureText('…')
  g.fillText('…', plan.width / 2, plan.height / 2 + (up - down) / 2)
}

/** The front of a note's card: the box of its own shape, in its own metres. Null without a shape. */
export function cardFace(object, isNodeObject) {
  let mesh = null
  const look = (o) => {
    for (const child of o.children) {
      if (mesh || isNodeObject(child) || child.userData.noteWords) continue   // a part is an object of its own
      if (child.isMesh && child.geometry) mesh = child
      else look(child)
    }
  }
  if (object) look(object)
  if (!mesh) return null
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  const { min, max } = mesh.geometry.boundingBox
  return { mesh, size: [max.x - min.x, max.y - min.y], middle: [(min.x + max.x) / 2, (min.y + max.y) / 2], front: max.z }
}

/**
 * @param {object} deps
 * @param {typeof import('three')} deps.THREE
 * @param {() => { node: object, text: string, letters: string }[]} deps.list   the notes that are shown now
 * @param {(node: object) => import('three').Object3D|null} deps.objectFor   asked for every note at every look: it must not be a walk
 * @param {(object: object) => boolean} deps.isNodeObject
 * @param {() => { fits: (n: number) => boolean, reserve: (n: number) => boolean, release: (n: number) => void }} deps.budget
 *   the world's texture memory, which models and pictures share
 * @param {number} [deps.anisotropy]
 * @param {(tag: string) => object} [deps.createElement]
 */
export function createNoteWords({ THREE, list, objectFor, isNodeObject, budget, anisotropy = 1, createElement = (tag) => document.createElement(tag) }) {
  const sheets = new Map()   // node → { mesh, key, size, still, bytes, from }
  const plane = new THREE.PlaneGeometry(1, 1)
  const scale = new THREE.Vector3()
  let canvas = null
  let frame = 0

  function giveBack(sheet) {
    sheet.mesh.material.map?.dispose()
    sheet.mesh.material.map = null
    if (sheet.bytes) sheet.from.release(sheet.bytes)
    sheet.bytes = 0
  }
  function drop(node) {
    const sheet = sheets.get(node)
    giveBack(sheet)
    sheet.mesh.removeFromParent()
    sheet.mesh.material.dispose()
    sheets.delete(node)
  }

  /** @returns {boolean} whether there was memory for it; without, the card is bare and still opens */
  function draw(sheet, { text, letters }, [width, height]) {
    giveBack(sheet)
    const from = budget()
    let plan = null
    for (const finer of [1, 0.5]) {
      plan = drawingPlan(width, height, letters, finer)
      if (!plan) return true
      if (from.reserve(wordsBytes(plan.width, plan.height))) break
      plan = null
    }
    if (!plan) return false
    sheet.from = from
    sheet.bytes = wordsBytes(plan.width, plan.height)
    canvas ??= createElement('canvas')
    canvas.width = plan.width
    canvas.height = plan.height
    const g = canvas.getContext('2d', { willReadFrequently: true })
    drawWords(g, text, plan)
    const map = new THREE.DataTexture(rowsUp(g.getImageData(0, 0, plan.width, plan.height).data, plan.width), plan.width, plan.height)
    map.colorSpace = THREE.SRGBColorSpace
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = anisotropy
    map.needsUpdate = true
    sheet.mesh.material.map = map
    sheet.mesh.material.needsUpdate = true
    canvas.width = canvas.height = 0   // a large one isn't held between notes
    return true
  }

  function sync() {
    const now = new Map(list().map((n) => [n.node, n]))
    for (const node of [...sheets.keys()]) if (!now.has(node)) drop(node)
    let drawn = 0
    for (const [node, note] of now) {
      const object = objectFor(node), face = cardFace(object, isNodeObject)
      let sheet = sheets.get(node)
      if (!face) { if (sheet) drop(node); continue }
      if (!sheet) {
        const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }))
        mesh.raycast = () => {}
        mesh.userData.noteWords = true
        mesh.visible = false
        sheet = { mesh, key: '', size: null, still: 2, bytes: 0, from: null }
        sheets.set(node, sheet)
      }
      const { mesh } = sheet
      if (mesh.parent !== object) object.add(mesh)   // the view may have been made again
      object.getWorldScale(scale)
      const size = [face.size[0] * Math.abs(scale.x), face.size[1] * Math.abs(scale.y)]
      // turned over by a Scale, its own or a group's, the words would be in mirror writing
      const over = object.scale.y < 0, mirrored = scale.x * scale.y * scale.z < 0
      mesh.scale.set(face.size[0] * (mirrored !== over ? -1 : 1), face.size[1] * (over ? -1 : 1), 1)
      mesh.position.set(face.middle[0], face.middle[1], face.front + 0.002 / Math.max(1e-3, Math.abs(scale.z)))
      const { color, opacity, transparent } = face.mesh.material   // the card's colour, if something changes it
      mesh.material.color.copy(color)
      mesh.material.opacity = opacity
      if (mesh.material.transparent !== transparent) { mesh.material.transparent = transparent; mesh.material.needsUpdate = true }

      const key = `${note.letters}|${size.map((m) => Math.round(m * 500)).join('|')}|${note.text}`
      const same = sheet.size === null || sheet.size.every((m, i) => Math.abs(m - size[i]) < 1e-3)
      sheet.still = same ? sheet.still + 1 : 0
      sheet.size = size
      // while its size is changing, what is drawn stretches: the same at two looks running, or one that
      // grows and shrinks for ever would be drawn again at every turn. A few cards at a time, or the view would stop
      if (key === sheet.key || sheet.still < 2 || drawn >= 3) continue
      const had = draw(sheet, note, size)
      if (had) drawn += 1   // one there is no memory for takes no time, and mustn't hold up those behind it
      sheet.key = had ? key : ''
      mesh.visible = sheet.bytes > 0
    }
  }

  return {
    /** Once a frame; what is there is looked at four times a second. */
    update() { if (frame++ % 15 === 0) sync() },
    clear() { for (const node of [...sheets.keys()]) drop(node); frame = 0 },
    get count() { return [...sheets.values()].filter((s) => s.mesh.visible).length },
    /** For the checks: the bytes drawn for a node, 0 for a bare card. */
    bytesFor: (node) => sheets.get(node)?.bytes ?? 0,
  }
}
