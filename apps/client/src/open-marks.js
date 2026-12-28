// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * open-marks.js — the small icon on something that opens large at a tap (the operator,
 * 2026-12-27; devtasks/PREBRIEF-pictures-notes.md PN9): a framed painting on a picture,
 * a page of text on a note.
 * It is in the world, so what stands in front hides it, and in this page only.
 *
 * It keeps a readable size on the screen, near the top of the object's right edge, half on
 * it and half off (his word, 2026-12-28), and goes when the object looks too small to carry it.
 */

/** Across, in CSS px; and how large the object must look (its long side) to have one. */
export const MARK_PX = Object.freeze({ min: 13, max: 23, share: 0.093, objectMin: 64 })

/**
 * Where a mark goes on a flat object `width` × `height` metres (as it stands in the world)
 * when a metre there is `pxPerMetre` px.
 * @returns {{ size: number, x: number, y: number }|null}  its size and its middle, in metres
 *   from the object's middle; null: it looks too small
 */
export function markPlace(width, height, pxPerMetre) {
  const long = Math.max(width, height) * pxPerMetre
  if (!(long >= MARK_PX.objectMin)) return null
  const size = Math.min(MARK_PX.max, Math.max(MARK_PX.min, long * MARK_PX.share)) / pxPerMetre
  return { size, x: width / 2, y: Math.max(0, height / 2 - size * 0.7) }   // a thin one: on its middle line
}

/** What each kind says when the mouse is over it. */
export const MARK_TEXT = Object.freeze({ picture: 'Picture: click to see it large', note: 'Note: click to read it' })

/** The icons are our own drawings, on a 96 px square. */
function draw(kind, g) {
  g.beginPath(); g.arc(48, 48, 45, 0, 7); g.fillStyle = 'rgba(15,23,42,0.88)'; g.fill()
  g.lineWidth = 4; g.strokeStyle = '#c4b5fd'; g.stroke()
  if (kind === 'picture') {   // a painting in its frame
    g.fillStyle = '#f0c674'; g.fillRect(20, 26, 56, 44)
    g.fillStyle = '#dbeafe'; g.fillRect(27, 33, 42, 30)
    g.fillStyle = '#f59e0b'; g.beginPath(); g.arc(58, 42, 4.5, 0, 7); g.fill()
    g.fillStyle = '#166534'; g.beginPath(); g.moveTo(27, 63); g.lineTo(41, 44); g.lineTo(50, 55); g.lineTo(56, 49); g.lineTo(69, 63); g.fill()
  } else if (kind === 'note') {   // a page of text, its corner turned down
    g.fillStyle = '#fef3c7'; g.beginPath(); g.moveTo(28, 20); g.lineTo(58, 20); g.lineTo(70, 32); g.lineTo(70, 76); g.lineTo(28, 76); g.fill()
    g.fillStyle = '#d6a84a'; g.beginPath(); g.moveTo(58, 20); g.lineTo(58, 32); g.lineTo(70, 32); g.fill()
    g.fillStyle = '#334155'
    for (const [y, to] of [[38, 64], [48, 64], [58, 64], [68, 52]]) g.fillRect(34, y - 2.5, to - 34, 5)
  }
}

/**
 * A canvas's points, its bottom row first, as a texture has them. The icon is kept as these
 * numbers, not as the canvas: a phone that takes its graphics memory back (another app in
 * front, say) clears a canvas for good, and every icon was then blank until a reload.
 */
export function rowsUp(data, width) {
  const row = width * 4, out = new Uint8Array(data.length)
  for (let at = 0; at < data.length; at += row) out.set(data.subarray(at, at + row), data.length - row - at)
  return out
}

/**
 * @param {object} deps
 * @param {typeof import('three')} deps.THREE
 * @param {import('three').Object3D} deps.scene    not the world's own group: nothing there picks a mark
 * @param {() => { node: object, kind: string, size: number[] }[]} deps.list   what opens now; `size` is its own width and height
 * @param {(node: object) => import('three').Object3D|null} deps.objectFor     drawn now, or null
 * @param {(tag: string) => object} [deps.createElement]
 */
export function createOpenMarks({ THREE, scene, list, objectFor, createElement = (tag) => document.createElement(tag) }) {
  const materials = new Map()   // kind → material
  const marks = new Map()       // node → { sprite, kind, size, object }
  const at = new THREE.Vector3(), eye = new THREE.Vector3(), scale = new THREE.Vector3()
  let frame = 0

  function materialFor(kind) {
    if (!materials.has(kind)) {
      const g = Object.assign(createElement('canvas'), { width: 96, height: 96 }).getContext('2d', { willReadFrequently: true })
      draw(kind, g)
      const map = new THREE.DataTexture(rowsUp(g.getImageData(0, 0, 96, 96).data, 96), 96, 96)
      map.colorSpace = THREE.SRGBColorSpace
      map.magFilter = THREE.LinearFilter
      map.minFilter = THREE.LinearMipmapLinearFilter
      map.generateMipmaps = true
      map.needsUpdate = true
      materials.set(kind, new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false, fog: false }))
    }
    return materials.get(kind)
  }

  function drop(node) {
    marks.get(node)?.sprite.removeFromParent()
    marks.delete(node)
  }

  /** What opens may have changed: looked at a few times a second. */
  function sync() {
    const now = new Map(list().map((m) => [m.node, m]))
    for (const [node, mark] of marks) if (now.get(node)?.kind !== mark.kind) drop(node)
    for (const [node, { kind, size }] of now) {
      const object = objectFor(node)   // looked up here, not every frame: it is a walk through the world
      if (marks.has(node)) { Object.assign(marks.get(node), { size, object }); continue }
      const sprite = new THREE.Sprite(materialFor(kind))
      sprite.renderOrder = 10   // over a picture with clear parts
      sprite.visible = false
      scene.add(sprite)
      marks.set(node, { sprite, kind, size, object })
    }
  }

  return {
    /** Once a frame. @param {number} viewHeight  the view's height in CSS px */
    update(camera, viewHeight) {
      if (frame++ % 15 === 0) sync()
      camera.getWorldPosition(eye)
      const perMetre = viewHeight / (2 * Math.tan((camera.fov ?? 60) * Math.PI / 360))
      for (const { sprite, size, object } of marks.values()) {
        if (!object) { sprite.visible = false; continue }
        object.getWorldPosition(at)
        object.getWorldScale(scale)
        const sx = Math.abs(scale.x), sy = Math.abs(scale.y)
        const place = sx > 0 && sy > 0 ? markPlace(size[0] * sx, size[1] * sy, perMetre / Math.max(0.01, at.distanceTo(eye))) : null
        sprite.visible = place !== null
        if (!place) continue
        object.localToWorld(at.set(place.x / sx, place.y / sy, 0))
        // a little toward you, or the object would cut through it when seen from the side
        const away = at.distanceTo(eye)
        sprite.position.copy(at).lerp(eye, away > 0 ? Math.min(0.5, place.size * 0.6 / away) : 0)
        sprite.scale.set(place.size, place.size, 1)
        sprite.updateMatrixWorld()
      }
    },
    /** The nearest mark along a ray: `{ node, kind, distance }`, or null. */
    under(raycaster) {
      let best = null
      for (const [node, { sprite, kind }] of marks) {
        if (!sprite.visible) continue
        const [hit] = raycaster.intersectObject(sprite, false)
        if (hit && (!best || hit.distance < best.distance)) best = { node, kind, distance: hit.distance }
      }
      return best
    },
    clear() { for (const node of [...marks.keys()]) drop(node); frame = 0 },
    get count() { return [...marks.values()].filter((m) => m.sprite.visible).length },
  }
}
