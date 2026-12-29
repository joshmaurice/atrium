// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * note.js — a note in a world (devtasks/PREBRIEF-pictures-notes.md §3.3, §3.5): a card with
 * your words on it, `extras.atrium.note = { text, letters, opens }`.
 *
 * No DOM. The server's copy of the rule is in `send-policy.js`; both read
 * `tests/fixtures/note-vectors.json`. The words are drawn by `note-words.js`, typed in
 * `note-card.js`, and only ever written to the page as text.
 */

import { isPicture, pictureOpens, PICTURE_OPENS_FIELD } from './picture.js'

/** What can be changed afterwards: the note as a whole, or whether a tap shows it large. */
export const NOTE_FIELD = 'extras.atrium.note'
export const NOTE_OPENS_FIELD = 'extras.atrium.note.opens'

/**
 * What stands under an open note, in place of its name: whose words they are, so that they aren't
 * taken for the page's own. `owner`: the world's owner's username, when the server gave one.
 */
export const noteFrom = (owner) => (owner ? `A note from ${owner}` : 'A note in this world')

/** The sizes its letters come in; how large each is, `note-words.js` says. */
export const NOTE_LETTERS = Object.freeze(['normal', 'large', 'huge', 'giant'])

/** The most characters a note has, counted as a text box counts them. */
export const NOTE_TEXT_MAX = 10_000

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Why `value` can't be an object's `extras.atrium.note`, or null. */
export function noteProblem(value, onModel = false) {
  if (!isPlainObject(value) || Object.keys(value).length !== 3 || typeof value.text !== 'string' ||
      !NOTE_LETTERS.includes(value.letters) || typeof value.opens !== 'boolean') return 'note'
  if (value.text.length > NOTE_TEXT_MAX) return 'long'
  if (value.text.trim() === '') return 'empty'
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value.text)) return 'characters'
  return onModel ? 'model-node' : null
}

/** Text as a note keeps it: one kind of line end, and no control characters but tabs. */
export const cleanText = (text) => String(text ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')

/** A copy of an object's note, or null if it isn't one. */
export function noteOf(node) {
  const atrium = node?.extras?.atrium
  if (!isPlainObject(atrium) || !Object.hasOwn(atrium, 'note') || noteProblem(atrium.note, atrium.model != null)) return null
  const { text, letters, opens } = atrium.note
  return { text, letters, opens }
}

/** What Edit note changes, as one value; null if it isn't a note. */
export function noteWords(node) {
  const note = noteOf(node)
  return note && { text: note.text, letters: note.letters }
}
export const sameWords = (a, b) => a === b || (!!a && !!b && a.text === b.text && a.letters === b.letters)

/** Of a picture or a note: does a tap show it large? Null for anything else. */
export const opensLarge = (node) => pictureOpens(node) ?? noteOf(node)?.opens ?? null
/** Where that is kept, for the one it is. */
export const opensField = (node) => (isPicture(node) ? PICTURE_OPENS_FIELD : NOTE_OPENS_FIELD)

/** A new card: its size in metres, its paper, and how far above the floor its lower edge is. */
export const NOTE_SIZE = Object.freeze([1.5, 1, 0.02])
export const NOTE_PAPER = Object.freeze([0.94, 0.87, 0.66, 1])
export const NOTE_ABOVE_FLOOR_M = 0.7

/** A thin slab about its own middle, facing +Z: six sides of four corners each. */
function slab([w, h, d]) {
  const POSITION = [], NORMAL = [], indices = []
  for (const axis of [0, 1, 2]) {
    for (const side of [1, -1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, base = POSITION.length / 3
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const at = [0, 0, 0]
        at[axis] = side; at[u] = a * side; at[v] = b   // `side` keeps the corners the same way round
        POSITION.push(at[0] * w / 2, at[1] * h / 2, at[2] * d / 2)
        NORMAL.push(...[0, 1, 2].map((i) => (i === axis ? side : 0)))
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  return { attributes: { POSITION, NORMAL }, indices }
}

/** The descriptor Add sends. `position` is on the floor. The words aren't drawn in it: each page does that itself. */
export function buildNoteDescriptor({ name, position, rotation, text, letters }) {
  return {
    name,
    translation: [position[0], position[1] + NOTE_ABOVE_FLOOR_M + NOTE_SIZE[1] / 2, position[2]],
    rotation: [...rotation],
    extras: { atrium: { note: { text, letters, opens: true } } },
    mesh: { primitives: [{ ...slab(NOTE_SIZE), material: { pbrMetallicRoughness: { baseColorFactor: [...NOTE_PAPER], metallicFactor: 0, roughnessFactor: 0.9 } } }] },
  }
}
