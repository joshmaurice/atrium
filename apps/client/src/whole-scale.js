// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * whole-scale.js — scaling all three axes at once, keeping the object's
 * proportions (object-sections OS-L7, OS-L8). The sums are pure; only
 * `createWholeScaleHandle` touches the page.
 *
 * The handle is three's own (r163, `XYZ`: the white cube at the centre of the
 * Scale handles). Three things were wrong with it:
 * - it is small (about 19 px across in an 800 px view), and a handle pointing
 *   at the camera is picked in front of it;
 * - with snapping on, three rounds each axis on its own, so [1, 2, 3] loses its
 *   proportions;
 * - its factor is the pointer's distance from the centre over the press's, so a
 *   press in the middle of the cube can only grow the object, and by a jump
 *   (a press at the very centre divides by zero).
 * So the cube is drawn and picked bigger, and the scale is worked out here:
 * dragging right or up grows, left or down shrinks, `DOUBLE_PX` doubles or halves.
 */

import { scaleFloor } from './edit-gesture.js'

/** Screen px of drag that double (or halve) the size. */
export const DOUBLE_PX = 120
/** How much bigger than three's the cube is drawn, and picked. */
export const DRAWN_K = 1.8
export const PICKED_K = 1.5
const DRAWN_OPACITY = 0.7

/** The factor for a drag of (dx, dy) screen px; y grows downwards. */
export function dragFactor(dx, dy) {
  return 2 ** ((dx - dy) / DOUBLE_PX)
}

/** No zero axis: the only scales whose proportions an edit can keep. */
const hasRatio = (scale) => scale.every((v) => Number.isFinite(v) && v !== 0)

/**
 * The smallest factor that keeps every axis off its floor (`scaleFloor`). Below it
 * the edit path stops each axis on its own (`sanitizeTransform`), which would lose
 * the proportions. Never over 1: an edit doesn't enlarge to reach a floor (S-1).
 */
const leastFactor = (scale) => Math.max(...scale.map((v) => scaleFloor(v) / Math.abs(v)))

/**
 * `start` scaled by `factor`, proportions kept. With a `step`, the LARGEST axis
 * lands on a multiple of it (at least one step) and the others follow; an object
 * smaller than a step isn't snapped until it has grown to one (S-1).
 *
 * @param {number[]} start
 * @param {number} factor
 * @param {number|null} [step]
 * @returns {number[]}
 */
export function wholeScale(start, factor, step = null) {
  if (!hasRatio(start)) return start.map((v) => v * factor)
  const sizes = start.map(Math.abs)
  const i = sizes.indexOf(Math.max(...sizes))
  let target = sizes[i] * factor
  // toFixed: 3 × 0.1 is 0.30000000000000004
  if (step && Math.max(sizes[i], target) >= step) target = Number((Math.max(1, Math.round(target / step)) * step).toFixed(6))
  const f = target / sizes[i]
  const least = leastFactor(start)
  if (f < least) return start.map((v) => v * least)
  return start.map((v, k) => (k === i ? Math.sign(v) * target : v * f))
}

/**
 * One axis dragged by its own handle (Duet's A and B): `value` is three's,
 * unsnapped. It keeps the side of zero it started on, however far past the centre
 * it is dragged, and stops at its floor. With a `step` it lands on a multiple of
 * it, by `wholeScale`'s rule: not before it has reached one.
 *
 * @param {number} start
 * @param {number} value
 * @param {number|null} [step]
 * @returns {number}
 */
export function axisScale(start, value, step = null) {
  if (!Number.isFinite(value)) return start
  const sign = start < 0 ? -1 : 1
  let size = sign * value
  if (step && Math.max(Math.abs(start), size) >= step) size = Number((Math.max(1, Math.round(size / step)) * step).toFixed(6))
  return sign * Math.max(scaleFloor(start), size)
}

/**
 * One scale number typed with Keep proportions on: all three by the same ratio.
 * That axis alone when there is no ratio to keep (a zero axis), or when the number
 * is on the other side of zero. Too large a number gives a value that isn't finite:
 * the caller refuses it.
 *
 * @param {number[]} current  the node's full-precision scale
 * @param {number} axis       0, 1 or 2
 * @param {number} typed
 * @returns {number[]}
 */
export function proportionalScale(current, axis, typed) {
  if (!hasRatio(current) || typed * current[axis] < 0) return current.map((v, k) => (k === axis ? typed : v))
  const f = typed / current[axis]
  const least = leastFactor(current)
  if (!(f >= least)) return current.map((v) => v * least)
  return current.map((v, k) => (k === axis ? typed : v * f))
}

/**
 * OS-L8 — make the control's centre cube bigger and have it keep proportions, and
 * do the snapping of every Scale handle (the control's own must stay off: it pulls
 * a small axis up to a whole step, and turns a mirrored one over).
 * Call it BEFORE the app's own `objectChange` listener is added: listeners run
 * in order, and the app must read the corrected scale.
 *
 * @param {object} deps
 * @param {typeof import('three')} deps.THREE
 * @param {object} deps.control        the TransformControls
 * @param {HTMLElement} deps.surface   hears the pointer before the control does (capture)
 * @param {() => number} deps.pageScale
 * @param {() => number|null} deps.step  the snapping step, or null when it is off
 * @param {() => boolean} deps.begun     the app has begun the edit (the press is past the click slop)
 */
export function createWholeScaleHandle({ THREE, control, surface, pageScale, step, begun }) {
  // three has no public way to its handles; without them (another version) the
  // cube keeps its size and everything else here still works
  const find = (group) => group?.scale?.children?.find((o) => o.name === 'XYZ') ?? null
  const drawn = find(control._gizmo?.gizmo)
  const picked = find(control._gizmo?.picker)
  // the geometry, not `scale`: the control sets every handle's scale each frame
  if (drawn) {
    drawn.geometry.scale(DRAWN_K, DRAWN_K, DRAWN_K)
    drawn.material.opacity = DRAWN_OPACITY   // its own material, read at its first frame
  }
  picked?.geometry.scale(PICKED_K, PICKED_K, PICKED_K)

  // The cube wins where it is drawn: the pick zone of a handle that points
  // roughly at the camera lies in front of it.
  if (drawn) {
    const ray = new THREE.Raycaster()
    const hover = control.pointerHover
    control.pointerHover = function (pointer) {
      hover.call(this, pointer)
      if (this.mode !== 'scale' || this.object === undefined || this.dragging === true || !pointer) return
      ray.setFromCamera(pointer, this.camera)
      if (ray.intersectObject(drawn, false).length > 0) this.axis = 'XYZ'
    }
  }

  let from = null    // where the press began, { id, x, y }
  let at = null      // where that pointer is now
  let start = null   // the scale when a Scale handle was taken; null when none is held
  surface.addEventListener('pointerdown', (e) => {
    if (control.dragging) return             // another finger while the cube is held
    from = at = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }, true)
  surface.addEventListener('pointermove', (e) => {
    if (from && e.pointerId === from.id) at = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }, true)
  control.addEventListener('dragging-changed', (e) => {
    start = e.value && control.mode === 'scale' && control.axis && control.object
      ? control.object.scale.toArray() : null
  })
  control.addEventListener('objectChange', () => {
    if (!start || !from || control.mode !== 'scale' || !control.axis) return
    if (control.axis !== 'XYZ') {
      // one axis, or the two of a plane: the others stay exactly as they were
      const now = control.object.scale.toArray()
      control.object.scale.fromArray(start.map((v, i) => (control.axis.includes('XYZ'[i]) ? axisScale(v, now[i], step()) : v)))
      return
    }
    // Until the press is past the slop it may still be a click: nothing changes,
    // and the drag is measured from where it begins, so it doesn't jump (N-5).
    if (!begun()) { from = at; control.object.scale.fromArray(start); return }
    const k = pageScale()
    control.object.scale.fromArray(wholeScale(start, dragFactor((at.x - from.x) * k, (at.y - from.y) * k), step()))
  })
}
