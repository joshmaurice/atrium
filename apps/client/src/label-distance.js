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
/** Never smaller than this share of full size (still readable). */
export const LABEL_MIN_SCALE = 0.5
/** Fading starts here… */
export const LABEL_FADE_FROM_M = 40
/** …and the label is gone from here. */
export const LABEL_FADE_TO_M = 60

/**
 * @param {number} d  the distance from the camera to the label, in metres
 * @returns {{ scale: number, opacity: number, visible: boolean }}
 */
export function labelLook(d) {
  if (!Number.isFinite(d) || d < 0) return { scale: 1, opacity: 1, visible: true }
  const scale = d <= LABEL_NEAR_M ? 1 : Math.max(LABEL_MIN_SCALE, LABEL_NEAR_M / d)
  if (d >= LABEL_FADE_TO_M) return { scale, opacity: 0, visible: false }
  const opacity = d <= LABEL_FADE_FROM_M ? 1 : 1 - (d - LABEL_FADE_FROM_M) / (LABEL_FADE_TO_M - LABEL_FADE_FROM_M)
  return { scale, opacity, visible: true }
}
