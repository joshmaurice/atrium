// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * thick-outline.js — a bolder selection outline (devtasks/PREBRIEF-halos-2.md
 * R26, §11a note 4). WebGL draws plain lines one pixel wide whatever width is
 * asked, so the box is drawn again with three.js's screen-space thick lines.
 *
 * The measure is unchanged: the page's `THREE.BoxHelper` still measures the
 * object (`Box3.setFromObject`) and is updated every frame as before; it is
 * hidden, and this copies its twelve edges into the thick lines after each
 * update. So everything that reads the BoxHelper (the harness's checks, the
 * W2 guard) reads the same box as before.
 */
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

export const OUTLINE_WIDTH_PX = 3

/**
 * @param {import('three').BoxHelper} helper  the page's outline (kept as the measure)
 * @param {{ color: number, scene: import('three').Object3D, width?: number }} opts
 */
export function createThickOutline(helper, { color, scene, width = OUTLINE_WIDTH_PX }) {
  const positions = new Float32Array(24 * 3)   // 12 edges × 2 ends
  const geometry = new LineSegmentsGeometry()
  geometry.setPositions(positions)
  const material = new LineMaterial({ color, linewidth: width, worldUnits: false, depthTest: true, transparent: true, opacity: 0.95 })
  const lines = new LineSegments2(geometry, material)
  lines.frustumCulled = false
  lines.renderOrder = 2
  lines.name = '__selection-outline'
  helper.visible = false
  scene.add(lines)
  let hidden = false

  function follow(w, h) {
    material.resolution.set(w, h)
    const src = helper.geometry.attributes.position.array
    const index = helper.geometry.index?.array
    if (!index) return
    for (let i = 0; i < 24; i++) {
      const k = index[i] * 3
      positions[i * 3] = src[k]; positions[i * 3 + 1] = src[k + 1]; positions[i * 3 + 2] = src[k + 2]
    }
    const start = geometry.attributes.instanceStart
    start.data.array.set(positions)
    start.data.needsUpdate = true
    lines.visible = !hidden
  }

  return {
    lines,
    follow,
    /** R26, §13.1 — not drawn while a ring is open on an object whose box covers the whole view. */
    setHidden(v) { hidden = !!v; lines.visible = !hidden },
    dispose() {
      scene.remove(lines)
      geometry.dispose()
      material.dispose()
    },
  }
}
