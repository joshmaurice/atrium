// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * note-file.js — a text file from this device, read for a note (devtasks/PREBRIEF-pictures-notes.md
 * N5). The words go in the world, not in the file store, so nothing is sent from here. A `.md`
 * is taken as it was typed. Nothing is cut off: one that is too long is refused, saying so.
 */

import { cleanText, NOTE_TEXT_MAX } from './note.js'

/** More than this isn't opened even to count it: no text this large can fit. */
export const TEXT_FILE_BYTES = 4 * 1024 * 1024

const no = (message) => ({ ok: false, message, canShrink: false })

/** Is this a file whose words make a note? Its name says, or, without one we know, its type. */
export function isTextFile(file) {
  const name = String(file?.name ?? '')
  if (/\.(txt|text|md|markdown)$/i.test(name)) return true
  return !/\.[a-z0-9]{1,5}$/i.test(name) && /^text\/(plain|markdown)\b/.test(file?.type ?? '')
}

/** The bytes as text: UTF-8, or UTF-16 where its first bytes say so, or an older Windows file. Null: not text. */
export function decodeText(bytes) {
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null
  let text
  try { text = new TextDecoder(wide ?? 'utf-8', { fatal: true }).decode(bytes) } catch {
    if (wide) return null
    text = new TextDecoder('windows-1252').decode(bytes)
    if (/[\u0000-\u0008\u000b\u000e-\u001f\u007f\u0081\u008d\u008f\u0090\u009d]/.test(text)) return null   // nothing older writes these: not text
  }
  // a file of something else is full of these; a form feed or an Escape is only left out
  return /[\u0000-\u0006\u000e-\u001a]/.test(text) ? null : text
}

/** @returns {Promise<{ ok: true, name: string, note: { text: string } } | { ok: false, message: string }>} */
export async function readTextFile(file) {
  if (file.size > TEXT_FILE_BYTES) return no(`This text is far too long for a note, which holds ${NOTE_TEXT_MAX.toLocaleString('en-US')} characters.`)
  let bytes
  try { bytes = new Uint8Array(await file.arrayBuffer()) } catch { return no('The file couldn’t be read.') }
  const read = decodeText(bytes)
  if (read === null) return no('This file isn’t plain text, though its name says it is.')
  const text = cleanText(read).trimEnd()
  if (text.trim() === '') return no('There are no words in this file.')
  if (text.length > NOTE_TEXT_MAX) {
    return no(`This text is ${text.length.toLocaleString('en-US')} characters long. A note holds ${NOTE_TEXT_MAX.toLocaleString('en-US')}, so shorten it, or make two of it.`)
  }
  return { ok: true, name: String(file.name ?? ''), note: { text } }
}
