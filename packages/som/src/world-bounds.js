// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * world-bounds.js — the world-space bounds of a SOM node's subtree, from the
 * geometry stored in the world (halos-2 R24, PREBRIEF-halos-2.md). The page
 * and the server measure with this one function, as they do positions with
 * `worldPosition`, so their reach agrees.
 *
 * - **Stored geometry only.** The server never loads an external model, but
 *   the PAGE copies one into its SOM document (`ingestExternalScene`). So the
 *   page passes `isExternal` (`som.isExternalNode`) and those subtrees are
 *   skipped: both sides then measure the same nodes (the fresh check's M-2).
 * - **Cheap** (the fresh check's S-1). Each primitive is bounded by its
 *   POSITION accessor's min and max (8 corners through the node's world
 *   matrix), not by every vertex; an accessor's min and max are kept per
 *   accessor until its array is replaced. The cost per call is the number of
 *   nodes and primitives, not vertices.
 */

const cache = new WeakMap()   // Accessor → { array, min, max }

function accessorRange(accessor) {
  const array = accessor.getArray?.()
  const hit = cache.get(accessor)
  if (hit && hit.array === array) return hit
  const min = accessor.getMin([])
  const max = accessor.getMax([])
  const entry = { array, min, max }
  cache.set(accessor, entry)
  return entry
}

const finite3 = (p) => Array.isArray(p) && p.length >= 3 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2])

/**
 * @param {{ _node?: object, children?: object[] }} somNode
 * @param {{ isExternal?: (somNode: object) => boolean }} [opts]
 * @returns {{ min: number[], max: number[] } | null}
 */
export function worldBounds(somNode, { isExternal = () => false } = {}) {
  if (!somNode?._node) return null
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  let any = false
  const stack = [somNode]
  let guard = 0
  while (stack.length) {
    const n = stack.pop()
    if (++guard > 100000) return null
    if (!n?._node || isExternal(n)) continue
    const mesh = n._node.getMesh?.()
    if (mesh) {
      const m = n._node.getWorldMatrix()
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute('POSITION')
        if (!pos || pos.getCount() === 0) continue
        const { min: a, max: b } = accessorRange(pos)
        if (!finite3(a) || !finite3(b)) continue
        for (let i = 0; i < 8; i++) {
          const x = i & 1 ? b[0] : a[0], y = i & 2 ? b[1] : a[1], z = i & 4 ? b[2] : a[2]
          const wx = m[0] * x + m[4] * y + m[8] * z + m[12]
          const wy = m[1] * x + m[5] * y + m[9] * z + m[13]
          const wz = m[2] * x + m[6] * y + m[10] * z + m[14]
          if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) continue
          if (wx < min[0]) min[0] = wx; if (wy < min[1]) min[1] = wy; if (wz < min[2]) min[2] = wz
          if (wx > max[0]) max[0] = wx; if (wy > max[1]) max[1] = wy; if (wz > max[2]) max[2] = wz
          any = true
        }
      }
    }
    for (const c of n.children ?? []) stack.push(c)
  }
  return any ? { min, max } : null
}
