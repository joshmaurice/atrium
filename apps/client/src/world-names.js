// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * halos-1 (the operator at DEV, 2026-12-11: Create asked for a slug and a
 * name, and one should be enough) — the address part of a new world, made
 * from its name: lower case, a Latin letter's accents dropped, letters and digits of any
 * language kept, everything else between words made one dash. The page fills
 * the address box from the name as you type, until you edit the box yourself.
 *
 * 'home' is every user's own home world, which the server reserves, so a world
 * named Home gets 'home-world'. A name with no letters or digits gives ''.
 *
 * @param {string} name
 * @returns {string}
 */
export function slugFromName(name) {
  const s0 = String(name ?? '')
    .normalize('NFKD')
    .replace(/([A-Za-z])\p{M}+/gu, '$1')   // a Latin letter's accents (é → e)
    .normalize('NFC')                       // every other mark goes back (й stays й)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')  // anything else between words: one dash
    .replace(/^-+|-+$/g, '')
  // 48 characters at most, counted whole (a slice by UTF-16 units could cut
  // one in half, and encodeURIComponent throws on half a character)
  const cut = Array.from(s0).slice(0, 48).join('').replace(/-+$/, '')
  return cut === 'home' ? 'home-world' : cut
}
