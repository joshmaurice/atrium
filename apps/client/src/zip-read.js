// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * zip-read.js — just enough of ZIP to take a model out of one (model-upload MU-D1).
 *
 * The list of entries is read without unpacking anything, and one entry is
 * unpacked at a time, stopping at a byte limit whatever size the zip claims: a
 * small zip can expand hugely. Stored and deflated entries only, which is what
 * every ordinary zip has; no ZIP64, no passwords.
 */

export const ZIP_ENTRIES_MAX = 5000

export class ZipError extends Error {
  constructor(code) { super(code); this.code = code }   // 'damaged' | 'locked' | 'method' | 'too-big' | 'too-many'
}

// Names in zips from old Windows tools (code page 437), 0x80 up.
const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0'

/** UTF-8 if it is that, whatever the zip says of itself: many tools don't say. */
function entryName(raw) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(raw) } catch {
    return Array.from(raw, (b) => (b < 128 ? String.fromCharCode(b) : CP437[b - 128])).join('')
  }
}

/** The zip's files: `{ path, size, … }`, folders and macOS's own extras left out. */
export function listZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at) => view.getUint16(at, true), u32 = (at) => view.getUint32(at, true)
  let end = -1
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at -= 1) {
    if (u32(at) === 0x06054b50 && at + 22 + u16(at + 20) === bytes.length) {   // not one inside a comment
      end = at; break }
  }
  if (end < 0) throw new ZipError('damaged')
  const count = u16(end + 10)
  if (count > ZIP_ENTRIES_MAX) throw new ZipError('too-many')
  const out = []
  try {
    let at = u32(end + 16)
    for (let i = 0; i < count; i += 1) {
      if (u32(at) !== 0x02014b50) throw new ZipError('damaged')
      const flags = u16(at + 8), nameLength = u16(at + 28)
      const raw = bytes.subarray(at + 46, at + 46 + nameLength)
      const path = entryName(raw).replaceAll('\\', '/')
      if (!path.endsWith('/') && !/(^|\/)(__MACOSX\/|\._)/.test(path)) {
        out.push({ path, size: u32(at + 24), packed: u32(at + 20), method: u16(at + 10), locked: (flags & 1) !== 0, at: u32(at + 42) })
      }
      at += 46 + nameLength + u16(at + 30) + u16(at + 32)
    }
  } catch (error) {
    throw error instanceof ZipError ? error : new ZipError('damaged')   // a read past the end
  }
  return out
}

/** One entry's bytes; at most `limit` of them. */
export async function unzip(bytes, entry, limit) {
  if (entry.locked) throw new ZipError('locked')
  if (entry.method !== 0 && entry.method !== 8) throw new ZipError('method')
  if (entry.size > limit) throw new ZipError('too-big')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (entry.at + 30 > bytes.length || view.getUint32(entry.at, true) !== 0x04034b50) throw new ZipError('damaged')
  const start = entry.at + 30 + view.getUint16(entry.at + 26, true) + view.getUint16(entry.at + 28, true)
  if (start + entry.packed > bytes.length) throw new ZipError('damaged')
  const packed = bytes.subarray(start, start + entry.packed)
  if (entry.method === 0) {
    if (entry.packed !== entry.size) throw new ZipError('damaged')
    return packed.slice()
  }

  const out = new Uint8Array(entry.size)
  let total = 0
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (total + value.length > entry.size) { await reader.cancel().catch(() => {}); throw new ZipError('damaged') }
      out.set(value, total)
      total += value.length
    }
  } catch (error) {
    throw error instanceof ZipError ? error : new ZipError('damaged')
  }
  if (total !== entry.size) throw new ZipError('damaged')
  return out
}
