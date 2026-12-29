// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * shown-objects.js — the whole world looked up by name in one walk, for what goes through
 * all of it several times a second (notes' words, the icons on what opens). Asking for one
 * object at a time walks the world for each, and a world may hold thousands of notes.
 */

/**
 * @param {object} args
 * @param {Iterable<string>} args.names   every node's name in the document, repeats and all
 * @param {object|null} args.root         the scene's group
 * @param {(o: object) => boolean} args.isNodeObject
 * @returns {{ isDuplicated: (name: string) => boolean, shown: (name: string) => object|null }}
 *   `shown`: the object drawn for that name now, as `findNodeObject` finds it; null if it, or
 *   a group it is in, is hidden
 */
export function indexShown({ names, root, isNodeObject }) {
  const seen = new Set(), twice = new Set()
  for (const name of names) (seen.has(name) ? twice : seen).add(name)

  const objects = new Map()   // name → its first object, or null when that one is hidden
  let hidden = false
  for (let o = root?.parent; o; o = o.parent) if (o.visible === false) hidden = true
  const todo = root ? [[root, hidden]] : []
  while (todo.length) {
    const [o, above] = todo.pop(), out = above || o.visible === false
    if (isNodeObject(o) && !objects.has(o.name)) objects.set(o.name, out ? null : o)
    const children = o.children ?? []
    for (let i = children.length - 1; i >= 0; i--) todo.push([children[i], out])   // the first is looked at first
  }
  return { isDuplicated: (name) => twice.has(name), shown: (name) => objects.get(name) ?? null }
}
