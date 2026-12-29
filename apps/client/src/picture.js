// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * picture.js — a picture in a world (devtasks/PREBRIEF-pictures-notes.md §3).
 *
 * A picture is a model whose file was made here from an image (`picture-file.js`), and
 * `extras.atrium.picture = { opens }` says so on the object: does a tap show it large?
 * No DOM. The server's copy of the rule is in `send-policy.js`; both read
 * `tests/fixtures/picture-vectors.json`.
 */

/** The one part of it that can be changed afterwards. */
export const PICTURE_OPENS_FIELD = 'extras.atrium.picture.opens'

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Why `value` can't be an object's `extras.atrium.picture`, or null. */
export function pictureProblem(value, onModel) {
  if (!isPlainObject(value) || Object.keys(value).length !== 1 || typeof value.opens !== 'boolean') return 'picture'
  return onModel ? null : 'model-node'
}

/** Is this object a picture? */
export function isPicture(node) {
  const atrium = node?.extras?.atrium
  return isPlainObject(atrium) && Object.hasOwn(atrium, 'picture') && pictureProblem(atrium.picture, atrium.model != null) === null
}

/** Does a tap show it large? Null for an object that isn't a picture. */
export function pictureOpens(node) {
  return isPicture(node) ? node.extras.atrium.picture.opens : null
}

/** Its long side in the world, in metres, and how far above the floor a new one hangs. */
export const PICTURE_SIDE_M = 1.5
export const PICTURE_ABOVE_FLOOR_M = 0.4

/** Where a new one goes: `position` is on the floor, and a picture's own middle is its origin. */
export function hangPicture(position, bounds) {
  return [position[0], position[1] + PICTURE_ABOVE_FLOOR_M + (bounds?.[1] ?? 1) / 2, position[2]]
}

/**
 * The image to show large, out of a picture's file: the one with the most pixels.
 * @param {{ bytes: Uint8Array|null }[]} images
 * @param {(bytes: Uint8Array) => { format: string, width: number, height: number }|null} headerOf
 * @param {number} [side]  one with a longer side isn't taken: a file made by hand may declare any size, and
 *   the world's own limits aren't asked here. This page makes them at most 2048
 * @returns {{ bytes: Uint8Array, mimeType: string, width: number, height: number }|null}
 */
export function largestImage(images, headerOf, side = 4096) {
  let best = null
  for (const { bytes } of images) {
    const header = bytes ? headerOf(bytes) : null
    if (header && Math.max(header.width, header.height) <= side && (!best || header.width * header.height > best.width * best.height)) {
      // the type comes from the bytes: never something else the file calls them
      best = { bytes, mimeType: `image/${header.format}`, width: header.width, height: header.height }
    }
  }
  return best
}
