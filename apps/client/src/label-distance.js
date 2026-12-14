// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * label-distance.js — how big, and how visible, a name label is at a distance
 * (devtasks/PREBRIEF-halo-groups.md HG-L8, HG7). The names over other avatars
 * and teleporters used to keep one size at any distance, so from far off they
 * crowded the screen (the operator, 2026-12-13 ~08:12 PT).
 *
 * Full size up close; past LABEL_NEAR_M it shrinks with distance (as the thing
 * itself does) down to LABEL_MIN_SCALE; it fades between LABEL_FADE_FROM_M and
 * LABEL_FADE_TO_M, and is hidden beyond. Plain arithmetic, so it is tested on
 * its own; `LabelOverlay` applies it.
 */

/** Full size up to this distance, in metres. */
export const LABEL_NEAR_M = 8
/** Never smaller than this share of full size: 12 px × 0.75 = 9 px, still
 *  readable on a phone (the fresh check's N-5; was 0.5). */
export const LABEL_MIN_SCALE = 0.75
/** Fading starts here… */
export const LABEL_FADE_FROM_M = 40
/** …and the label is gone from here. */
export const LABEL_FADE_TO_M = 60

/** The fresh check's N-6 — teleporter pads are how people find their way:
 *  they stay in sight twice as far (the operator's call to change). */
export const PAD_LABEL_RANGE = Object.freeze({ fadeFrom: 80, fadeTo: 120 })

/**
 * @param {number} d  the distance from the camera to the label, in metres
 * @param {{ fadeFrom?: number, fadeTo?: number }} [range]  a longer range (pads)
 * @returns {{ scale: number, opacity: number, visible: boolean }}
 */
export function labelLook(d, { fadeFrom = LABEL_FADE_FROM_M, fadeTo = LABEL_FADE_TO_M } = {}) {
  if (!Number.isFinite(d) || d < 0) return { scale: 1, opacity: 1, visible: true }
  const scale = d <= LABEL_NEAR_M ? 1 : Math.max(LABEL_MIN_SCALE, LABEL_NEAR_M / d)
  if (d >= fadeTo) return { scale, opacity: 0, visible: false }
  const opacity = d <= fadeFrom ? 1 : 1 - (d - fadeFrom) / (fadeTo - fadeFrom)
  return { scale, opacity, visible: true }
}
