// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * world-bounds.js — the world-space bounds of a SOM node's subtree, from the
 * geometry stored in the world (halos-2 R24, PREBRIEF-halos-2.md). The page
 * and the server measure with this one function, as they do positions with
 * `worldPosition`, so their reach agrees.
 *
 * Only the document's own meshes count: an external model's geometry is not
 * in the document (the server never loads it), so a Model object measures as
 * its stored parts only, usually none.
 */
import { getBounds } from '@gltf-transform/core'

/**
 * @param {{ _node?: object }} somNode
 * @returns {{ min: number[], max: number[] } | null}
 */
export function worldBounds(somNode) {
  const node = somNode?._node
  if (!node) return null
  let b
  try { b = getBounds(node) } catch { return null }
  const ok = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
  if (!b || !ok(b.min) || !ok(b.max)) return null
  if (b.max[0] < b.min[0] || b.max[1] < b.min[1] || b.max[2] < b.min[2]) return null
  return { min: [...b.min], max: [...b.max] }
}
