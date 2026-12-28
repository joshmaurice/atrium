// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

// ---------------------------------------------------------------------------
// send-policy — the `send` field allowlist (Phase 3 step 0c, security hardening)
//
// A `send` names a target (`msg.node`) and a path (`msg.field`), both chosen by
// the client. `SOMDocument.setPath` walks any JavaScript property of the target
// and `parsePath` ignores stray dots, so a path can leave the named target
// (`node='Child', field='parent.extras'`) and plain `in`-style checks keyed on
// `msg.node` can be sidestepped. This module defines what a `send` may write and
// refuses everything else (default deny).
//
// Design rules enforced here (pre-brief §3, operator-approved decisions D1–D5):
//   A1 — resolve the target, classify the *resolved object* by its class (never
//        by its name), then allow only exact operations for that class.
//   A2 — canonical path spelling only; exact match on the whole path, never a
//        prefix or substring check. The checker never calls resolvePath/setPath
//        to discover where a path lands — it validates the spelling and then
//        reads the target's own accessors.
//   A3 — World Info (`__document__`/`extras`): authorize the *changes*, not the
//        container. Only listed leaves may change; unknown keys pass untouched.
//   A4 — value checks are type / length / enum / finite only. No new ranges.
//
// Phase 3 server-cleanup adds K6 (L7): rotation and scale DO get ranges now —
// a rotation must be a unit quaternion (|‖q‖ − 1| ≤ 1e-3) and every scale
// component must be non-zero in magnitude (|s| ≥ 1e-6). Negative scale stays
// allowed (valid glTF; mirroring is legitimate). The checkers below are shared
// with `case 'add'` so `send` and `add` cannot drift.
//
// The module is pure and side-effect free: it decides, it never mutates.
// ---------------------------------------------------------------------------

import { SOMDocument, SOMNode, SOMCamera, SOMLight, SOMAnimation } from '@atrium/som'
import { validateInteractivityGraph } from '@khronosgroup/gltf-interactivity-engine'

// ---------------------------------------------------------------------------
// Error codes (A5)
// ---------------------------------------------------------------------------

export const SEND_DENIED       = 'PERMISSION_DENIED'
export const SEND_INVALID      = 'INVALID_VALUE'
export const SEND_INVALID_FIELD = 'INVALID_FIELD'
export const SEND_NODE_MISSING = 'NODE_NOT_FOUND'

// ---------------------------------------------------------------------------
// Allowed operations per target class
// ---------------------------------------------------------------------------

/** Node fields allowed by D1/A2. `extras` is deliberately not here (D2). */
const NODE_FIELDS = new Set(['translation', 'rotation', 'scale', 'visible'])

/** A new name may not be longer than this (A5/D3). */
const NAME_MAX = 256

/** The material chain, exactly as the client listeners spell it (A2). */
const MATERIAL_PATH_RE = /^mesh\.primitives\[(0|[1-9][0-9]*)\]\.material\.([A-Za-z]+)$/

const MATERIAL_PROPS = new Set([
  'baseColorFactor',
  'metallicFactor',
  'roughnessFactor',
  'emissiveFactor',
  'alphaMode',
  'alphaCutoff',
  'doubleSided',
])

/** The one node extras leaf that first-party code writes (teleporter). */
const TELEPORTER_LEAF = 'extras.atrium.teleporter.destination'
/** grouping GR2 — the parent-change field of a node `send`. */
export const PARENT_FIELD = 'parent'

const CAMERA_FIELDS = new Set(['type', 'yfov', 'aspectRatio', 'znear', 'zfar', 'xmag', 'ymag'])
const CAMERA_TYPES  = new Set(['perspective', 'orthographic'])

const LIGHT_FIELDS = new Set(['color', 'intensity', 'type', 'range', 'innerConeAngle', 'outerConeAngle'])
const LIGHT_TYPES  = new Set(['directional', 'point', 'spot'])

const ANIMATION_FIELDS = new Set(['playback'])

const DESTINATION_MAX = 2048

// K6/L7 — the transform-value ranges, named in one place (L7's last bullet).
export const UNIT_TOLERANCE = 1e-3
export const MIN_SCALE      = 1e-6

// ---------------------------------------------------------------------------
// A4 — value predicates (type / length / enum / finite only)
// ---------------------------------------------------------------------------

const isBool         = (v) => typeof v === 'boolean'
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v)
const isVec          = (v, n) => Array.isArray(v) && v.length === n && v.every(isFiniteNumber)
const isVec3         = (v) => isVec(v, 3)
const isVec4         = (v) => isVec(v, 4)
const isBoundedString = (v) => typeof v === 'string' && v.length <= DESTINATION_MAX
const isNullableNumber = (v) => v === null || isFiniteNumber(v)

// K6/L7 — transform-value predicates. Plain IEEE doubles, no extra allowance
// (L7's numerical policy): a value computed to land exactly on a boundary may
// fall either side, so tests use values clearly inside or outside.
const isUnitQuaternion = (v) =>
  isVec4(v) && Math.abs(Math.hypot(v[0], v[1], v[2], v[3]) - 1) <= UNIT_TOLERANCE
const isNonZeroScale = (v) => isVec3(v) && v.every((s) => Math.abs(s) >= MIN_SCALE)

/**
 * K6/L7 — the shared transform-value check for an `add` descriptor.
 *
 * `send` checks the same two values inline through the same predicates; `add`
 * calls this so the two paths cannot drift. Only values that are present are
 * checked (an omitted rotation/scale keeps today's default).
 *
 * @param {{rotation?: *, scale?: *}} node
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkTransformValues(node = {}) {
  if (node == null) return allow()
  // add-check A2 — `translation`, when present, is 3 finite numbers, through the
  // same `isVec3` predicate `send` uses, with `send`'s own text. `send` already
  // checks it inline; `add` did not check it at all (the defect §2.3).
  if (node.translation !== undefined && !isVec3(node.translation)) {
    return deny(SEND_INVALID, 'translation must be 3 finite numbers')
  }
  if (node.rotation !== undefined && !isUnitQuaternion(node.rotation)) {
    return deny(SEND_INVALID, 'rotation must be a unit quaternion')
  }
  if (node.scale !== undefined && !isNonZeroScale(node.scale)) {
    return deny(SEND_INVALID, 'scale components must be non-zero')
  }
  return allow()
}

/**
 * L5/K4 — the shared destination checker. One exported checker for the
 * teleporter destination, used by both `session.js` (`add`) and this module
 * (`send`), so the two can't drift.
 *
 * @param {*} value
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkTeleporterDestination(value) {
  if (typeof value !== 'string') {
    return deny(SEND_INVALID, 'destination must be a string')
  }
  return value.length <= DESTINATION_MAX
    ? allow()
    : deny(SEND_INVALID, `destination exceeds ${DESTINATION_MAX} characters`)
}

/**
 * L5/K4 — the `add`-path `extras.atrium` checker, row by row of the L5 table.
 *
 * A node that carries no `extras`, no own `atrium`, or no `teleporter` key is
 * accepted (it is not a teleporter). `extras.atrium` — and `teleporter` and
 * `model` — must be plain objects, and the destination, if the teleporter is
 * present, must be a string of at most 2048 characters. `""` is accepted, as
 * on `send`.
 *
 * models-by-url (Z1): the same call also runs the model value rules, so `add`
 * gets the model check with the teleporter check and before the first world
 * change. The "no mesh" half of Z1 needs the whole descriptor and lives in
 * `checkModelHost`, which the `add` handler calls with the node.
 *
 * @param {object|undefined|null} extras  the descriptor's own `node.extras`
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkAtriumExtras(extras) {
  if (extras == null || typeof extras !== 'object') return allow()
  const atrium = extras.atrium
  if (atrium === undefined) return allow()
  if (!isPlainObject(atrium)) {
    return deny(SEND_INVALID, 'extras.atrium must be an object')
  }
  const teleporter = atrium.teleporter
  if (teleporter !== undefined) {
    if (!isPlainObject(teleporter)) {
      return deny(SEND_INVALID, 'teleporter must be an object')
    }
    const teleporterCheck = checkTeleporterDestination(teleporter.destination)
    if (!teleporterCheck.ok) return teleporterCheck
  }
  const modelCheck = checkModelValue(atrium.model)
  if (!modelCheck.ok) return modelCheck
  // Z2 — `atrium.animation` is checked when the key is PRESENT (null included):
  // absent or null is accepted on a model node, any other value must pass Z1,
  // and a node that carries the key must carry `atrium.model`.
  if (Object.hasOwn(atrium, 'animation')) {
    const animation = atrium.animation
    if (animation !== null) {
      const problem = animationValueProblem(animation)
      if (problem) return animationDeny(problem)
    }
    if (!carriesModel({ extras })) return animationDeny('model-node')
  }
  // pictures-notes — `atrium.picture` is checked when the key is PRESENT
  if (Object.hasOwn(atrium, 'picture')) {
    const problem = pictureProblem(atrium.picture, carriesModel({ extras }))
    if (problem) return deny(SEND_INVALID, PICTURE_MESSAGES[problem])
  }
  // and `atrium.note` the same way; a world's total is the `add` handler's
  if (Object.hasOwn(atrium, 'note')) {
    const problem = noteProblem(atrium.note, carriesModel({ extras }))
    if (problem) return deny(SEND_INVALID, NOTE_MESSAGES[problem])
  }
  // 4b-1 E3 — `atrium.objectId` is checked when the key is PRESENT: the value
  // must pass E1. UNIQUENESS is the `add` handler's, because it needs the world.
  if (Object.hasOwn(atrium, 'objectId')) {
    const problem = objectIdProblem(atrium.objectId)
    if (problem) return deny(SEND_INVALID, objectIdReasonText(problem))
  }
  // scripting-4b-2 F2/C3 — `atrium.behavior` is checked when the key is PRESENT,
  // with the descriptor's own `objectId` as the node's id. A behaviour with no
  // object id is refused here, before the first world change.
  const behaviorCheckResult = checkAtriumBehavior(extras)
  if (!behaviorCheckResult.ok) return behaviorCheckResult
  // copy-objects K3 — the credit (`origin`, `copiedFrom`) is checked when
  // either key is PRESENT: form and bounds only (CP-L4). It is claimed, never
  // verified; `send` can't write it afterwards (no leaf names it).
  const credit = creditProblem(atrium)
  if (credit) return deny(SEND_INVALID, credit.message)
  return allow()
}

// ---------------------------------------------------------------------------
// copy-objects K2/K3 — the credit's form
//
// One rule, two implementations: this and the client's `creditProblem`
// (`apps/client/src/edit-duplicate.js`), pinned to each other by
// `tests/fixtures/credit-vectors.json`, which both read. Exactly the keys K2
// defines, each a bounded string of its form; an optional field is absent,
// never `null` or `""`. Fields are checked in one fixed order (object, unknown
// keys, then server, world, creator, creatorName, address, at, refs), so both
// sides name the same field.
// ---------------------------------------------------------------------------

export const CREDIT_SERVER_MAX = 256
export const CREDIT_ID_MAX = 128
export const CREDIT_NAME_MAX = 64
export const CREDIT_ADDRESS_MAX = 2048
export const CREDIT_REFS_MAX = 40

const CREDIT_KEYS = Object.freeze({
  origin:     { allowed: ['server', 'world', 'creator', 'creatorName', 'at'], required: ['server', 'at'] },
  copiedFrom: { allowed: ['server', 'world', 'address', 'at', 'refs'],       required: ['server', 'address', 'at'] },
})
const CREDIT_FIELD_ORDER = ['server', 'world', 'creator', 'creatorName', 'address', 'at', 'refs']
const REF_KEYS = ['id', 'was', 'name']

function hasCharBelow(s, limit) {
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) < limit) return true
  return false
}

/** `world`, `creator`, a ref's `id` and `was`: 1–128 characters, none below U+0021. */
export function creditIdOk(v) {
  return typeof v === 'string' && v.length >= 1 && v.length <= CREDIT_ID_MAX && !hasCharBelow(v, 0x21)
}

/**
 * `creatorName`, a ref's `name`: 1–64 characters (a username's own limit),
 * none below U+0020, nor U+007F, U+2028–U+2029, U+202A–U+202E, U+2066–U+2069.
 */
export function creditNameOk(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > CREDIT_NAME_MAX) return false
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i)
    if (c < 0x20 || c === 0x7f || c === 0x2028 || c === 0x2029 ||
        (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)) return false
  }
  return true
}

/** `server`: an `https:` or `http:` origin, exactly as `new URL(v).origin` spells it. */
export function creditServerOk(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > CREDIT_SERVER_MAX) return false
  let url
  try { url = new URL(v) } catch { return false }
  return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === v
}

/** `at`: `YYYY-MM-DD`, a real date (UTC). */
export function creditDateOk(v) {
  if (typeof v !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)) return false
  const [y, m, d] = v.split('-').map(Number)
  // setUTCFullYear, not Date.UTC: Date.UTC maps years 0–99 to 1900–1999.
  const t = new Date(0)
  t.setUTCFullYear(y, m - 1, d)
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/**
 * `address`: a path starting with `/`, at most 2,048 characters, none below
 * U+0021, nor U+007F, U+2028–U+2029, U+202A–U+202E or U+2066–U+2069 (Rev 2.1,
 * the operator after both code reviews: as `creatorName`, so a stored address
 * can't reorder "Copied from …"; a real one is a URL path, percent-encoded).
 */
export function creditAddressOk(v) {
  if (typeof v !== 'string' || !v.startsWith('/') || v.length > CREDIT_ADDRESS_MAX) return false
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i)
    if (c < 0x21 || c === 0x7f || c === 0x2028 || c === 0x2029 ||
        (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)) return false
  }
  return true
}

const CREDIT_FIELD_RULES = Object.freeze({
  server:      [creditServerOk, `must be an http(s) origin of at most ${CREDIT_SERVER_MAX} characters`],
  world:       [creditIdOk, `must be 1–${CREDIT_ID_MAX} characters with no spaces or control characters`],
  creator:     [creditIdOk, `must be 1–${CREDIT_ID_MAX} characters with no spaces or control characters`],
  creatorName: [creditNameOk, `must be 1–${CREDIT_NAME_MAX} characters with no control or text-direction characters`],
  address:     [creditAddressOk, `must be a path starting with "/", at most ${CREDIT_ADDRESS_MAX} characters, with no spaces, control or text-direction characters`],
  at:          [creditDateOk, 'must be a real date, YYYY-MM-DD'],
})

function refsProblem(refs, path) {
  if (!Array.isArray(refs) || refs.length < 1 || refs.length > CREDIT_REFS_MAX) {
    return { field: path, message: `${path} must be a list of 1–${CREDIT_REFS_MAX} entries` }
  }
  for (let i = 0; i < refs.length; i++) {
    const entry = refs[i]
    const at = `${path}[${i}]`
    if (!isPlainObject(entry)) return { field: at, message: `${at} must be an object` }
    const extra = Object.keys(entry).find((k) => !REF_KEYS.includes(k))
    if (extra !== undefined) return { field: at, message: `${at} has an unknown key "${extra}"` }
    for (const k of ['id', 'was']) {
      if (!creditIdOk(entry[k])) return { field: `${at}.${k}`, message: `${at}.${k} ${CREDIT_FIELD_RULES.world[1]}` }
    }
    if (Object.hasOwn(entry, 'name') && !creditNameOk(entry.name)) {
      return { field: `${at}.name`, message: `${at}.name ${CREDIT_FIELD_RULES.creatorName[1]}` }
    }
  }
  return null
}

/**
 * The credit's verdict on an `extras.atrium` object: null when neither key is
 * present or both pass, else `{ field, message }` naming the first field that
 * fails. Pure.
 *
 * @param {object} atrium  a plain `extras.atrium` object
 * @returns {null | {field: string, message: string}}
 */
export function creditProblem(atrium) {
  for (const key of ['origin', 'copiedFrom']) {
    if (!Object.hasOwn(atrium, key)) continue
    const value = atrium[key]
    if (!isPlainObject(value)) return { field: key, message: `extras.atrium.${key} must be an object` }
    const { allowed, required } = CREDIT_KEYS[key]
    const extra = Object.keys(value).find((k) => !allowed.includes(k))
    if (extra !== undefined) return { field: key, message: `extras.atrium.${key} has an unknown key "${extra}"` }
    for (const field of CREDIT_FIELD_ORDER) {
      if (!allowed.includes(field)) continue
      const present = Object.hasOwn(value, field)
      const path = `${key}.${field}`
      if (!present) {
        if (required.includes(field)) return { field: path, message: `extras.atrium.${path} is required` }
        continue
      }
      if (field === 'refs') {
        const p = refsProblem(value.refs, path)
        if (p) return { field: p.field, message: `extras.atrium.${p.message}` }
        continue
      }
      const [ok, text] = CREDIT_FIELD_RULES[field]
      if (!ok(value[field])) return { field: path, message: `extras.atrium.${path} ${text}` }
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// models-by-url (Z1, A1, A6, A12) — the model value rules
//
// One rule set, two implementations: this and the client's
// `packages/client/src/model-spec.js`, pinned to each other by
// `tests/fixtures/model-spec-vectors.json`, which both read. `checkModelValue`
// is the value half (called from `checkAtriumExtras`, so `add` gets it);
// `checkModelHost` adds the node half — a model node has no mesh — and is
// called by the `add` handler with the whole descriptor.
// ---------------------------------------------------------------------------

/** The URL cap (A1 rule 1). */
export const MODEL_URL_MAX = 2048
export const MODEL_BOUNDS_MIN = 0.001
export const MODEL_BOUNDS_MAX = 1000

/** The exact key set of `extras.atrium.model` (L4, strict). */
const MODEL_KEYS = ['url', 'sha256', 'bounds']

/** The base a root-relative URL is measured against; never fetched (A1). */
const RELATIVE_BASE = 'https://atrium.invalid'

const MODEL_MESSAGES = {
  'not-object':      'extras.atrium must be an object',
  'model-type':      'extras.atrium.model must be an object',
  'keys':            'extras.atrium.model must have exactly the keys url, sha256 and bounds, with url required',
  'url-type':        'url must be a string',
  'url-length':      `url must be 1 to ${MODEL_URL_MAX} characters`,
  'url-chars':       'url may not contain spaces, control characters or backslashes',
  'url-scheme':      'url must start with https:// or with a single /',
  'url-parse':       'url is not a valid https URL',
  'url-host':        'url must name a host',
  'url-credentials': 'url may not carry a username or password',
  'url-relative':    'url must stay on the same host',
  'sha256':          'sha256 must be 64 lowercase hex characters',
  'bounds':          `bounds must be three numbers from ${MODEL_BOUNDS_MIN} to ${MODEL_BOUNDS_MAX}`,
  'mesh':            'a node with extras.atrium.model cannot have a mesh',
}

const MODEL_SHA256_RE = /^[0-9a-f]{64}$/

/**
 * A1 — is `url` a valid stored model URL? Returns a reason code, or null.
 * The exact rule: see `packages/client/src/model-spec.js`, which mirrors it.
 *
 * @param {*} url
 * @returns {string|null}  reason code, or null when the URL is valid
 */
export function modelUrlProblem(url) {
  if (typeof url !== 'string') return 'url-type'
  if (url.length < 1 || url.length > MODEL_URL_MAX) return 'url-length'
  for (const ch of url) {
    const code = ch.codePointAt(0)
    if (code < 0x21 || code === 0x7f) return 'url-chars'
  }
  if (url.includes('\\')) return 'url-chars'

  if (url.startsWith('https://')) {
    let parsed
    try { parsed = new URL(url) } catch { return 'url-parse' }
    if (parsed.protocol !== 'https:') return 'url-scheme'
    if (!parsed.hostname) return 'url-host'
    if (parsed.username || parsed.password) return 'url-credentials'
    return null
  }

  if (url[0] === '/' && url[1] !== '/') {
    let parsed
    try { parsed = new URL(url, RELATIVE_BASE) } catch { return 'url-relative' }
    return parsed.origin === RELATIVE_BASE ? null : 'url-relative'
  }

  return 'url-scheme'
}

/**
 * L25a — the sky URL rule (library-sky Z5), mirroring the client's
 * `skyUrlProblem` (`packages/client/src/model-spec.js`).
 *
 * `extras.atrium.background.texture` may be a valid A1 URL, or `''` to clear
 * the sky. There are no legacy forms: a document-relative value is refused like
 * any other non-A1 value. The same reason codes as A1's, and the same vectors:
 * `tests/fixtures/sky-url-vectors.json` is read by this package's test and by
 * the client's, so the two implementations cannot drift.
 *
 * @param {*} texture
 * @returns {string|null}  a reason code, or null when the value is legal
 */
export function skyUrlProblem(texture) {
  if (typeof texture !== 'string') return 'url-type'
  if (texture === '') return null
  return modelUrlProblem(texture)
}

/** The reason code for an `extras.atrium.model` value, or null. */
export function modelValueProblem(model) {
  if (model === undefined) return null
  if (!isPlainObject(model)) return 'model-type'
  const keys = Object.keys(model)
  if (keys.some((k) => !MODEL_KEYS.includes(k))) return 'keys'
  if (!Object.hasOwn(model, 'url')) return 'keys'
  const urlProblem = modelUrlProblem(model.url)
  if (urlProblem) return urlProblem
  if (model.sha256 !== undefined &&
      !(typeof model.sha256 === 'string' && MODEL_SHA256_RE.test(model.sha256))) return 'sha256'
  if (model.bounds !== undefined) {
    const b = model.bounds
    if (!Array.isArray(b) || b.length !== 3) return 'bounds'
    for (const n of b) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return 'bounds'
      if (n < MODEL_BOUNDS_MIN || n > MODEL_BOUNDS_MAX) return 'bounds'
    }
  }
  return null
}

/** The reason code for an `extras` value, or null when it is not a model / is fine. */
export function modelExtrasProblem(extras) {
  if (extras == null || typeof extras !== 'object' || Array.isArray(extras)) return null
  const atrium = extras.atrium
  if (atrium === undefined) return null
  if (!isPlainObject(atrium)) return 'not-object'
  return modelValueProblem(atrium.model)
}

function modelDeny(reason) {
  return deny(SEND_INVALID, MODEL_MESSAGES[reason] ?? 'the model value is invalid')
}

// ---------------------------------------------------------------------------
// scripting-4a (Z1, Z2) — `extras.atrium.animation`, the second writable node
// extras leaf
//
// One rule set, two implementations: this and the client's
// `packages/client/src/animation-spec.js`, pinned to each other by
// `tests/fixtures/animation-spec-vectors.json`, which both read.
// ---------------------------------------------------------------------------

/** The one node extras leaf 4a adds (L1/Z2). */
export const ANIMATION_LEAF = 'extras.atrium.animation'

/** The exact key set of the animation value (Z1). */
const ANIMATION_KEYS = ['clip', 'playing', 'loop', 'speed', 'startedAt']

/** Z1's bounds. `clip` goes to 300 for a cut-to-250 stem plus a ` (n)` suffix. */
export const ANIMATION_CLIP_MAX      = 300
export const ANIMATION_SPEED_MIN     = 0.1
export const ANIMATION_SPEED_MAX     = 10
export const ANIMATION_STARTED_MAX   = Number.MAX_SAFE_INTEGER

/** The reason codes and their plain text (Z1). */
export const ANIMATION_MESSAGES = {
  'animation-type': 'extras.atrium.animation must be an object',
  'keys':           'extras.atrium.animation must have exactly the keys clip, playing, loop, speed and startedAt',
  'clip':           `clip must be a string of 1 to ${ANIMATION_CLIP_MAX} characters`,
  'playing':        'playing must be a boolean',
  'loop':           'loop must be a boolean',
  'speed':          `speed must be a number from ${ANIMATION_SPEED_MIN} to ${ANIMATION_SPEED_MAX}`,
  'startedAt':      `startedAt must be an integer from 0 to ${ANIMATION_STARTED_MAX}`,
  'model-node':     'extras.atrium.animation is only allowed on a model node',
}

/** The plain text for an animation reason code. */
export function animationReasonText(reason) {
  return ANIMATION_MESSAGES[reason] ?? 'the animation value is invalid'
}

/**
 * Z1 — the value rule for `extras.atrium.animation`. Returns a reason code or
 * null. `null` is NOT a case here: it is the separate "stopped" value the server
 * accepts on a model node (Z2).
 *
 * @param {*} value
 * @returns {string|null}
 */
export function animationValueProblem(value) {
  if (!isPlainObject(value)) return 'animation-type'
  const keys = Object.keys(value)
  if (keys.length !== ANIMATION_KEYS.length) return 'keys'
  for (const key of keys) if (!ANIMATION_KEYS.includes(key)) return 'keys'
  if (typeof value.clip !== 'string' || value.clip.length < 1 || value.clip.length > ANIMATION_CLIP_MAX) return 'clip'
  if (!isBool(value.playing)) return 'playing'
  if (!isBool(value.loop)) return 'loop'
  if (!isFiniteNumber(value.speed) || value.speed < ANIMATION_SPEED_MIN || value.speed > ANIMATION_SPEED_MAX) return 'speed'
  const startedAt = value.startedAt
  if (typeof startedAt !== 'number' || !Number.isInteger(startedAt) ||
      startedAt < 0 || startedAt > ANIMATION_STARTED_MAX) return 'startedAt'
  return null
}

/** Z2 — a node carries a model (the leaf is only allowed there). grouping GR3
 *  step 3 — exported: a node that carries a model can't be a new parent. */
export function carriesModel(node) {
  const model = node?.extras?.atrium?.model
  return model !== undefined && model !== null
}

function animationDeny(reason) {
  return deny(SEND_INVALID, animationReasonText(reason))
}

/** Z2 — the `send` half: the node rule, then the value rule, then null. */
export function checkAnimationValue(node, value) {
  if (!carriesModel(node)) return deny(SEND_INVALID_FIELD, ANIMATION_MESSAGES['model-node'])
  if (value === null) return allow()
  const problem = animationValueProblem(value)
  return problem ? animationDeny(problem) : allow()
}

/** The value half of Z1 (called from `checkAtriumExtras`). */
function checkModelValue(model) {
  const problem = modelValueProblem(model)
  return problem ? modelDeny(problem) : allow()
}

// ---------------------------------------------------------------------------
// pictures-notes — `extras.atrium.picture`: this model is a picture from a file.
// Exactly `{ opens }`: does a tap show it large? The client's copy of the rule is
// `apps/client/src/picture.js`; both read `tests/fixtures/picture-vectors.json`.
// ---------------------------------------------------------------------------

/** The one part of it that can be changed afterwards. */
export const PICTURE_OPENS_LEAF = 'extras.atrium.picture.opens'

export const PICTURE_MESSAGES = {
  'picture': 'extras.atrium.picture must be exactly { opens: true or false }',
  'model-node': 'extras.atrium.picture is only allowed on a model node',
}

/** Why `value` can't be an object's `extras.atrium.picture`, or null. */
export function pictureProblem(value, onModel) {
  if (!isPlainObject(value) || Object.keys(value).length !== 1 || typeof value.opens !== 'boolean') return 'picture'
  return onModel ? null : 'model-node'
}

/** `send` of the leaf: only on an object that is a picture already. */
export function checkPictureOpens(node, value) {
  if (typeof value !== 'boolean') return deny(SEND_INVALID, 'opens must be true or false')
  return isPlainObject(node?.extras?.atrium?.picture) && carriesModel(node)
    ? allow() : deny(SEND_INVALID, 'the object is not a picture')
}

// ---------------------------------------------------------------------------
// pictures-notes, part 2 — `extras.atrium.note`: this card has words on it. Exactly
// `{ text, letters, opens }`. The client's copy of the rule is `apps/client/src/note.js`;
// both read `tests/fixtures/note-vectors.json`. Everyone who enters a world gets all of its
// notes, so there is a limit for the whole world as well, as behaviours have.
// ---------------------------------------------------------------------------

/** What can be changed afterwards: the note as a whole, or whether a tap shows it large. */
export const NOTE_LEAF = 'extras.atrium.note'
export const NOTE_OPENS_LEAF = 'extras.atrium.note.opens'
export const NOTE_LETTERS = Object.freeze(['normal', 'large', 'huge', 'giant'])
export const NOTE_TEXT_MAX = 10_000                 // UTF-16 units, as a text box counts them
export const NOTE_WORLD_BYTES_MAX = 1024 * 1024
export const NOTE_WORLD_FULL = 'the notes in this world would hold more than 1 MB of words'

export const NOTE_MESSAGES = {
  'note': 'extras.atrium.note must be exactly { text, letters: "normal", "large", "huge" or "giant", opens: true or false }',
  'empty': 'a note needs some words',
  'long': `a note may have at most ${NOTE_TEXT_MAX} characters`,
  'characters': 'a note may have no control characters but tabs and line ends',
  'model-node': 'a model can’t be a note',
}

/** Why `value` can't be an object's `extras.atrium.note`, or null. */
export function noteProblem(value, onModel = false) {
  if (!isPlainObject(value) || Object.keys(value).length !== 3 || typeof value.text !== 'string' ||
      !NOTE_LETTERS.includes(value.letters) || typeof value.opens !== 'boolean') return 'note'
  if (value.text.length > NOTE_TEXT_MAX) return 'long'
  if (value.text.trim() === '') return 'empty'
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value.text)) return 'characters'
  return onModel ? 'model-node' : null
}

/** What one note counts for in its world's total: its bytes as saved. */
export const noteBytes = (note) => (note == null ? 0 : Buffer.byteLength(JSON.stringify(note) ?? '', 'utf8'))

/** The total of the saved notes, `excludeNode`'s aside (as `behaviorBytesIn`). */
export function noteBytesIn(som, excludeNode = null) {
  let bytes = 0
  for (const node of som?.allNodes ?? []) {
    if (node === excludeNode || som.isExternalNode?.(node)) continue
    bytes += noteBytes(node?.extras?.atrium?.note)
  }
  return bytes
}

/** `send` of either leaf: only on an object that is a note already. */
export function checkNoteValue(node, field, value, bytesElsewhere = null) {
  if (!isPlainObject(node?.extras?.atrium?.note)) return deny(SEND_INVALID, 'the object is not a note')
  if (field === NOTE_OPENS_LEAF) return typeof value === 'boolean' ? allow() : deny(SEND_INVALID, 'opens must be true or false')
  const problem = noteProblem(value, carriesModel(node))
  if (problem) return deny(SEND_INVALID, NOTE_MESSAGES[problem])
  // judged by its new size, but one that doesn't grow always goes through
  const size = noteBytes(value)
  if (typeof bytesElsewhere === 'function' && size > noteBytes(node.extras.atrium.note) &&
      bytesElsewhere(node) + size > NOTE_WORLD_BYTES_MAX) return deny(SEND_INVALID, NOTE_WORLD_FULL)
  return allow()
}

// ---------------------------------------------------------------------------
// scripting-4b-1 (E1, E3) — `extras.atrium.objectId`, the set-once identity leaf
//
// One rule set, two implementations: this and the client's
// `packages/client/src/object-id.js`, pinned to each other by
// `tests/fixtures/object-id-vectors.json`, which both tests read.
// ---------------------------------------------------------------------------

/** E1 — a lowercase RFC 4122 version-4 UUID (E-L1). */
export const OBJECT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** The exact plain text of the uniqueness refusal (E3; reviewed S-B). */
export const OBJECT_ID_TAKEN = 'objectId is already taken in this world'

/** The set-once node extras leaf (E-L3). */
export const OBJECT_ID_LEAF = 'extras.atrium.objectId'

/** The reason codes and their plain text (E1). */
export const OBJECT_ID_MESSAGES = {
  'object-id-type': 'objectId must be a string',
  'object-id-form': 'objectId must be a lowercase RFC 4122 version-4 UUID',
}

/** The plain text for an object-id reason code. */
export function objectIdReasonText(reason) {
  return OBJECT_ID_MESSAGES[reason] ?? 'the objectId is invalid'
}

/**
 * E1 — the value rule for `extras.atrium.objectId`. Returns a reason code, or
 * null when the value is legal. Mirrors the client's `objectIdProblem`.
 *
 * @param {*} value
 * @returns {string|null}
 */
export function objectIdProblem(value) {
  if (typeof value !== 'string') return 'object-id-type'
  if (!OBJECT_ID_RE.test(value)) return 'object-id-form'
  return null
}

/**
 * E3/E-L3 — the `send` half of the set-once leaf: the node rule, then the value
 * rule, then uniqueness.
 *
 * The node must not already have an own `objectId` (the same value included).
 * `null` is refused by the value rule (it is not a string), and there is no
 * stamping. Uniqueness needs the world, so it comes in through the
 * `objectIdInUse` callback the handler passes, exactly as `externalNames` and
 * `avatarNames` do — `authorizeSend` stays pure (review N2).
 *
 * @param {object} node              the resolved SOMNode
 * @param {*} value
 * @param {((id: *) => boolean)|null} [objectIdInUse]
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkObjectIdValue(node, value, objectIdInUse = null) {
  const extras = node?.extras
  if (isPlainObject(extras)) {
    const atrium = extras.atrium
    if (isPlainObject(atrium) && Object.hasOwn(atrium, 'objectId')) {
      return deny(SEND_INVALID_FIELD, 'objectId is already set')
    }
  }
  const problem = objectIdProblem(value)
  if (problem) return deny(SEND_INVALID, objectIdReasonText(problem))
  if (typeof objectIdInUse === 'function' && objectIdInUse(value)) {
    return deny(SEND_INVALID, OBJECT_ID_TAKEN)
  }
  return allow()
}

// ---------------------------------------------------------------------------
// scripting-4b-2 (F1) — `extras.atrium.behavior`, the fourth writable node
// extras leaf
//
// One rule set, two implementations: this and the client's
// `packages/behaviors/src/behavior-spec.js`, pinned to each other by
// `tests/fixtures/behavior-vectors.json`, which both read.
//
// The server is the gate. `behaviorProblem` runs the engine's own
// `validateInteractivityGraph` LAST, after every rule above it, so a vector's
// reason code is always the rule's and never the validator's — and every
// accepted value is one the engine's validator accepts, not merely one
// `loadBehaveGraph` would load (§2.3: the validator is not the loader). The
// import is at the TOP of this file on purpose: a broken vendoring must fail
// every server test at load, not at the first behaviour.
// ---------------------------------------------------------------------------

/** The fourth node extras leaf (F-L2). */
export const BEHAVIOR_LEAF = 'extras.atrium.behavior'

/** G7's limits. */
export const BEHAVIOR_BYTES_MAX    = 65536
export const BEHAVIOR_NODES_MAX    = 256
export const BEHAVIOR_DECLS_MAX    = 64
export const BEHAVIOR_TYPES_MAX    = 16
export const BEHAVIOR_EVENTS_MAX   = 16
export const BEHAVIOR_VARIABLES_MAX = 32
export const BEHAVIOR_STRING_MAX   = 64
export const BEHAVIOR_OP_RE        = /^[A-Za-z0-9_/]+$/
export const BEHAVIOR_EXTENSION_RE = /^[A-Za-z0-9_]+$/
export const BEHAVIOR_EVENT_ID_RE  = /^[A-Za-z0-9_./:-]+$/
export const BEHAVIOR_NODEMAP_MIN  = 1
export const BEHAVIOR_NODEMAP_MAX  = 16
export const BEHAVIOR_TARGETS_MAX  = 16
export const BEHAVIOR_ANIMS_MAX    = 8
export const BEHAVIOR_CLIP_MAX     = 300
export const BEHAVIOR_PROX_MIN     = 0.5
export const BEHAVIOR_PROX_MAX     = 50
export const BEHAVIOR_INTERVAL_MIN = 1
export const BEHAVIOR_INTERVAL_MAX = 3600
export const BEHAVIOR_SPEED_MIN    = 0.1
export const BEHAVIOR_SPEED_MAX    = 10
export const BEHAVIOR_LIGHT_MIN    = 0.01
export const BEHAVIOR_DEPTH_MAX    = 8

/**
 * R9 / R-L3 (a) — the string policy. The same four constants as the page's copy
 * in `packages/behaviors/src/behavior-spec.js`, and the same walk; the shared
 * vectors pin them to each other.
 *
 *   - **identifiers** — every key of a socket map (`values`, `configuration`,
 *     `flows`, a declared event's `values`, and R23's
 *     `declarations[].inputValueSockets` / `outputValueSockets`) and every
 *     `{ node, socket }` reference's socket name: 1–64 characters of
 *     `[A-Za-z0-9_]`;
 *   - **pointers** — `configuration.pointer`'s literal: 1–256 characters of
 *     `[A-Za-z0-9_/{}\[\]\.:-]`;
 *   - **prose** — every other string LITERAL: at most 256 characters, no C0
 *     control character other than `\n` and `\t`, no U+2028/U+2029.
 *
 * The three G7 strings (`op`, `extension`, an event id) keep their own rules,
 * the families still bound a pointer's index, and the validator still runs last.
 * An extra, non-schema graph key is none of these places: it is bounded only by
 * the leaf cap.
 */
export const BEHAVIOR_IDENTIFIER_RE  = /^[A-Za-z0-9_]{1,64}$/
export const BEHAVIOR_POINTER_RE     = /^[A-Za-z0-9_/{}\[\]\.:-]{1,256}$/
export const BEHAVIOR_PROSE_MAX      = 256
export const BEHAVIOR_PROSE_CTRL_RE  = /[\u0000-\u0008\u000b-\u001f\u2028\u2029]/

/** R9 — the one-line detail each string-rule code carries, the same text in both copies. */
const STRING_DETAIL = Object.freeze({
  'behavior-type':    'a graph key or socket name is not 1-64 characters of [A-Za-z0-9_]',
  'behavior-pointer': 'a pointer is not 1-256 characters of the allowed set',
  'behavior-literal': 'a graph string is over 256 characters or carries a control character',
})

/** The whole-world behaviour limit (F2/S1): the count is of OTHER saved nodes. */
export const BEHAVIOR_NODES_PER_WORLD = 64

/**
 * G7/G2 — the whole-world behaviour byte limit (scripting-4d, Rev 1 S5). One
 * MiB of UTF-8 bytes over every saved node's non-null `extras.atrium.behavior`
 * leaf. Enforced by `send`, by `add` and by healing, all through
 * `behaviorBytesIn` / `behaviorLeafBytes` below.
 */
export const BEHAVIOR_WORLD_BYTES_MAX = 1024 * 1024

/**
 * G2 — the UTF-8 byte size of ONE stored behaviour leaf: `JSON.stringify`'s
 * UTF-8 length. This is the single measure of a leaf's size, shared by
 * `behaviorBytesIn` (the world total for `send`/`add`) and by the load
 * healing in `world.js`, so the three can never drift. `null`/`undefined`
 * contribute nothing.
 *
 * @param {*} value
 * @returns {number}
 */
export function behaviorLeafBytes(value) {
  if (value === undefined || value === null) return 0
  const serialized = JSON.stringify(value)
  if (serialized === undefined) return 0
  return Buffer.byteLength(serialized, 'utf8')
}

/**
 * G2 — the world total: the UTF-8 bytes of each non-null behaviour leaf's
 * `JSON.stringify`, summed over every SAVED node except `excludeNode`. It
 * iterates exactly as `behaviorCountIn` does (every node, external nodes
 * skipped), so a `send` that rewrites a node's own leaf is judged by its NEW
 * size (`excludeNode` is that node), a removed node stops counting, and an
 * external node never counts.
 *
 * @param {object} som                  the world's SOMDocument
 * @param {object|null} [excludeNode]
 * @returns {number}
 */
export function behaviorBytesIn(som, excludeNode = null) {
  let bytes = 0
  for (const node of som?.allNodes ?? []) {
    if (node === excludeNode) continue
    if (typeof som.isExternalNode === 'function' && som.isExternalNode(node)) continue
    const behavior = node?.extras?.atrium?.behavior
    if (behavior === undefined || behavior === null) continue
    bytes += behaviorLeafBytes(behavior)
  }
  return bytes
}

/** The exact key set of the stored value (F-L2). */
const BEHAVIOR_KEYS = [
  'kind', 'graph', 'nodeMap', 'targets', 'animations', 'proximity', 'interval', 'template', 'enabled', 'origin',
]

/**
 * G-L2 (a) / G1 — the executable IDENTITIES. The same text as the page's copy in
 * `packages/behaviors/src/behavior-spec.js`; the vectors pin them to each other.
 * Every bare core op the engine registers LESS the four 4d does not run, plus
 * exactly `(event/onSelect, KHR_node_selectability)`.
 */
export const EXECUTABLE = [
  'event/onStart', 'event/onTick', 'flow/branch', 'flow/setDelay', 'flow/cancelDelay', 'flow/doN',
  'flow/for', 'flow/multiGate', 'flow/sequence', 'flow/switch', 'flow/throttle', 'flow/waitAll',
  'flow/while', 'pointer/get', 'pointer/set', 'pointer/interpolate', 'math/abs', 'event/receive',
  'event/send', 'variable/get', 'variable/set', 'variable/interpolate', 'math/E', 'math/Inf',
  'math/NaN', 'math/Pi', 'math/Tau', 'math/sign', 'math/trunc', 'math/floor', 'math/fract',
  'math/ceil', 'math/round', 'math/neg', 'math/add', 'math/sub', 'math/mul', 'math/div', 'math/rem',
  'math/min', 'math/max', 'math/mix', 'math/saturate', 'math/clamp', 'math/smoothStep', 'math/rad',
  'math/deg', 'math/sin', 'math/cos', 'math/tan', 'math/asin', 'math/acos', 'math/atan', 'math/atan2',
  'math/sinh', 'math/cosh', 'math/tanh', 'math/asinh', 'math/acosh', 'math/atanh', 'math/exp',
  'math/log', 'math/log2', 'math/log10', 'math/pow', 'math/sqrt', 'math/cbrt', 'math/random',
  'math/lt', 'math/le', 'math/eq', 'math/ge', 'math/gt', 'math/dot', 'math/cross', 'math/normalize',
  'math/rotate2D', 'math/rotate3D', 'math/length', 'math/slerp', 'math/isInf', 'math/isNaN',
  'math/select', 'math/switch', 'math/extract2', 'math/extract3', 'math/extract4', 'math/extract2x2',
  'math/extract3x3', 'math/extract4x4', 'math/combine2', 'math/combine3', 'math/combine4',
  'math/combine2x2', 'math/combine3x3', 'math/combine4x4', 'type/boolToInt', 'type/boolToFloat',
  'type/floatToBool', 'type/floatToInt', 'type/intToBool', 'type/intToFloat', 'math/not', 'math/xor',
  'math/or', 'math/and', 'math/lsl', 'math/asr', 'math/clz', 'math/ctz', 'math/popcnt', 'math/quatMul',
  'math/quatConjugate', 'math/quatFromAxisAngle', 'math/quatAngleBetween', 'math/quatSlerp',
  'math/quatToAxisAngle', 'math/quatFromDirections', 'math/quatFromUpForward', 'math/quatFromAngles',
  'math/matDecompose', 'math/matCompose', 'math/determinant', 'math/transform', 'math/transpose',
  'math/matMul', 'math/inverse', 'debug/log', 'ref/eq', 'math/rgbToOkLCh', 'math/rgbFromOkLCh',
  'animation/start', 'animation/stop', 'event/onSelect',
]

/** G1 — a declaration's identity: `op|extension`. */
function behaviorDeclarationIdentity(op, extension) {
  return `${op}|${typeof extension === 'string' ? extension : ''}`
}

/** G1 — true exactly when `(op, extension)` is an executable identity. */
function isExecutableDeclaration(op, extension) {
  if (typeof op !== 'string') return false
  const identity = behaviorDeclarationIdentity(op, extension)
  if (identity === `event/onSelect|${ONSELECT_EXTENSION}`) return true
  return EXECUTABLE.includes(op) && op !== 'event/onSelect' && typeof extension !== 'string'
}

/** F-L7 — the three event ids this round dispatches. */
const BEHAVIOR_EVENT_IDS = ['atrium/enter', 'atrium/exit', 'atrium/interval']

/** F8 — the five template ids. */
const BEHAVIOR_TEMPLATE_IDS = [
  'select-visibility', 'select-animation', 'proximity-animation', 'select-light', 'interval-animation',
]

/** S9 — event/onSelect is declared WITH its extension, and exactly so. */
const ONSELECT_EXTENSION = 'KHR_node_selectability'

/**
 * G-L4 — the pointer families. `[x]` is the engine's INT index socket and `{x}`
 * a REF socket; either may be a LITERAL or WIRED (the registry bounds a wired
 * one at run time). A pointer matching NONE of these families is not checked
 * here (G-L3 (a): stored and inert).
 */
const NODE_INDEX = '(\\[[A-Za-z0-9_]+\\]|\\{[A-Za-z0-9_]+\\}|\\d+)'
const BEHAVIOR_POINTER_FAMILIES = [
  { re: new RegExp(`^/nodes/${NODE_INDEX}/(translation|rotation|scale)$`), family: 'node' },
  { re: new RegExp(`^/nodes/${NODE_INDEX}/(matrix|globalMatrix)$`), family: 'node' },
  { re: new RegExp(`^/nodes/${NODE_INDEX}/extensions/KHR_node_visibility/visible$`), family: 'node' },
  { re: new RegExp(`^/extensions/KHR_lights_punctual/lights/${NODE_INDEX}/(intensity|color)$`), family: 'light' },
]

/** The reason codes and their plain text. */
export const BEHAVIOR_MESSAGES = {
  'behavior-type':       'the behaviour must be a plain object with only the behaviour keys',
  'behavior-kind':       'kind must be "graph"',
  'behavior-origin':     'origin must be "local"',
  'behavior-enabled':    'enabled must be a boolean',
  'behavior-bytes':      `the behaviour exceeds ${BEHAVIOR_BYTES_MAX} characters`,
  'behavior-graph':      'the graph is not a valid KHR_interactivity graph',
  'behavior-size':       'the graph exceeds a behaviour limit',
  'behavior-op':         'the graph uses an operation or declaration this round does not run',
  'behavior-event':      'the graph declares an event this round does not dispatch',
  'behavior-pointer':    'a pointer path or index is not one this round allows',
  'behavior-literal':    'an animation reference or speed is not a literal this round allows',
  'behavior-map':        'nodeMap or targets is malformed',
  'behavior-animations': 'animations is malformed',
  'behavior-proximity':  'proximity does not match the graph\'s events',
  'behavior-interval':   'interval does not match the graph\'s events',
  'behavior-template':   'template is malformed or is not one of the five templates',
}

/** The plain text for a behaviour reason code (its detail appended when present). */
export function behaviorReasonText(reason, detail = null) {
  const text = BEHAVIOR_MESSAGES[reason] ?? 'the behaviour value is invalid'
  return detail ? `${text}: ${detail}` : text
}

const isBehaviorBool = isBool
const isBehaviorFinite = isFiniteNumber

/** E1 — does the value carry an own object id? Read, never mutated. */
function ownObjectId(node) {
  const atrium = node?.extras?.atrium
  if (!isPlainObject(atrium)) return undefined
  return Object.hasOwn(atrium, 'objectId') ? atrium.objectId : undefined
}

/** A graph literal: `{ type, value: [ … ] }` with exactly one entry. */
function behaviorLiteral(input) {
  if (!isPlainObject(input)) return null
  if (!Array.isArray(input.value) || input.value.length !== 1) return null
  return input.value[0]
}

/** True when `input` is a socket connection rather than a literal. */
function behaviorSocket(input) {
  return isPlainObject(input) && input.node !== undefined && input.socket !== undefined
}

/** The declaration a node indexes, or null. */
function behaviorDeclarationOf(graph, index) {
  const declarations = Array.isArray(graph?.declarations) ? graph.declarations : []
  const decl = declarations[index]
  return isPlainObject(decl) ? decl : null
}

/** Every graph node with its declaration resolved: `{ node, op, identity }`. */
function behaviorNodes(graph) {
  const out = []
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : []
  for (const node of nodes) {
    const decl = isPlainObject(node) ? behaviorDeclarationOf(graph, node.declaration) : null
    out.push({
      node,
      op: decl ? decl.op : null,
      identity: decl && typeof decl.op === 'string' ? behaviorDeclarationIdentity(decl.op, decl.extension) : null,
    })
  }
  return out
}

/** The set of declared event ids. */
function behaviorDeclaredEvents(graph) {
  const ids = new Set()
  const events = Array.isArray(graph?.events) ? graph.events : []
  for (const entry of events) if (isPlainObject(entry) && typeof entry.id === 'string') ids.add(entry.id)
  return ids
}

// ---------------------------------------------------------------------------
// R9 / R-L3 (a) — the string walk (the same walk as the page's copy)
// ---------------------------------------------------------------------------

/** True when `text` is prose this round stores: at most 256 characters, no control characters. */
function behaviorProseProblem(text) {
  return text.length > BEHAVIOR_PROSE_MAX || BEHAVIOR_PROSE_CTRL_RE.test(text)
}

/** R9 — the prose of a literal `{ type, value: [ … ] }`: the reason code, or null. */
function behaviorLiteralProseProblem(input) {
  if (!isPlainObject(input)) return null
  const values = Array.isArray(input.value) ? input.value : null
  if (!values) return null
  for (const v of values) if (typeof v === 'string' && behaviorProseProblem(v)) return 'behavior-literal'
  return null
}

/** R9 — the one `configuration` entry bounded by the pointer rule rather than by prose. */
const POINTER_KEYS = new Set(['pointer'])

/**
 * R9 — a socket map (`values`, `configuration`, `flows`, an event's `values`):
 * every key is an identifier, every `{ node, socket }` reference's name is one,
 * and every string literal in it is prose. `proseExcept` names entries whose
 * string is bounded by another rule (the pointer). Returns the reason code, or
 * null; anything that isn't a socket map is left to the validator.
 */
function behaviorSocketMapProblem(map, proseExcept = null) {
  if (!isPlainObject(map)) return null
  for (const key of Object.keys(map)) if (!BEHAVIOR_IDENTIFIER_RE.test(key)) return 'behavior-type'
  for (const [key, entry] of Object.entries(map)) {
    if (!isPlainObject(entry)) continue
    if (Object.hasOwn(entry, 'socket') &&
      (typeof entry.socket !== 'string' || !BEHAVIOR_IDENTIFIER_RE.test(entry.socket))) {
      return 'behavior-type'
    }
    if (proseExcept && proseExcept.has(key)) continue
    const problem = behaviorLiteralProseProblem(entry)
    if (problem) return problem
  }
  return null
}

/**
 * R23 (the outside review's S1) — a declaration's socket map
 * (`inputValueSockets` / `outputValueSockets`): every key is an identifier,
 * the same rule and the same reason code a node's socket map uses. Its entries
 * are the schema's `{ type }` objects, so there is no socket name and no string
 * literal to bound here — the keys are the whole of it.
 *
 * The walk covered the node maps, the pointer and a declared event's `values`,
 * but not these two, so an extension declaration's `outputValueSockets` key of
 * 65 characters (or 1,000, or `"a\n<b>"`) was stored by both copies.
 *
 * @param {object} map
 * @returns {string|null}
 */
function behaviorDeclarationMapProblem(map) {
  if (!isPlainObject(map)) return null
  for (const key of Object.keys(map)) if (!BEHAVIOR_IDENTIFIER_RE.test(key)) return 'behavior-type'
  return null
}

/**
 * R9 — the string policy over a stored graph. Returns the reason code of the
 * FIRST string that is out of bounds, or null. It walks exactly R-L3 (a)'s
 * places: the socket maps (`values`, `configuration`, `flows`, a declaration's
 * `inputValueSockets` and `outputValueSockets`, an event's `values`), their
 * `{ node, socket }` names, `configuration.pointer`, and the prose of every
 * string literal in a node's values, a variable's value and an event's values.
 *
 * @param {object} graph
 * @returns {string|null}
 */
function behaviorGraphStringProblem(graph) {
  // R23 — the declarations come first, in the schema's order.
  const declarations = Array.isArray(graph.declarations) ? graph.declarations : []
  for (const decl of declarations) {
    if (!isPlainObject(decl)) continue
    const problem = behaviorDeclarationMapProblem(decl.inputValueSockets) ??
      behaviorDeclarationMapProblem(decl.outputValueSockets)
    if (problem) return problem
  }
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : []
  for (const node of nodes) {
    if (!isPlainObject(node)) continue
    const problem = behaviorSocketMapProblem(node.values) ??
      behaviorSocketMapProblem(node.configuration, POINTER_KEYS) ??
      behaviorSocketMapProblem(node.flows)
    if (problem) return problem
    const configuration = isPlainObject(node.configuration) ? node.configuration : null
    if (configuration && Object.hasOwn(configuration, 'pointer')) {
      const pointer = behaviorLiteral(configuration.pointer)
      if (typeof pointer === 'string' && !BEHAVIOR_POINTER_RE.test(pointer)) return 'behavior-pointer'
    }
  }
  const variables = Array.isArray(graph.variables) ? graph.variables : []
  for (const entry of variables) {
    const problem = behaviorLiteralProseProblem(entry)
    if (problem) return problem
  }
  const events = Array.isArray(graph.events) ? graph.events : []
  for (const entry of events) {
    if (!isPlainObject(entry)) continue
    const problem = behaviorSocketMapProblem(entry.values)
    if (problem) return problem
  }
  return null
}

const behaviorClipOk = (v) => typeof v === 'string' && v.length >= 1 && v.length <= BEHAVIOR_CLIP_MAX
const behaviorRadiusOk = (v) => isBehaviorFinite(v) && v >= BEHAVIOR_PROX_MIN && v <= BEHAVIOR_PROX_MAX
const behaviorSecondsOk = (v) => Number.isInteger(v) && v >= BEHAVIOR_INTERVAL_MIN && v <= BEHAVIOR_INTERVAL_MAX
const behaviorIdOk = (v) => typeof v === 'string' && OBJECT_ID_RE.test(v)

function behaviorParamKeysProblem(params, keys) {
  for (const key of Object.keys(params)) if (!keys.includes(key)) return true
  for (const key of keys) if (!Object.hasOwn(params, key)) return true
  return false
}

/** Rev 2 S5 — `template.params`, one rule per template, no other keys. */
export function behaviorParamsOk(id, params) {
  if (!isPlainObject(params)) return false
  switch (id) {
    case 'select-visibility':
      if (behaviorParamKeysProblem(params, ['target', 'action'])) return false
      return behaviorIdOk(params.target) && (params.action === 'show' || params.action === 'hide' || params.action === 'toggle')
    case 'select-animation':
      if (behaviorParamKeysProblem(params, ['target', 'clip', 'action', 'loop'])) return false
      return behaviorIdOk(params.target) && behaviorClipOk(params.clip) &&
        (params.action === 'play' || params.action === 'stop') && isBehaviorBool(params.loop)
    case 'proximity-animation':
      if (behaviorParamKeysProblem(params, ['target', 'clip', 'loop', 'radius'])) return false
      return behaviorIdOk(params.target) && behaviorClipOk(params.clip) &&
        isBehaviorBool(params.loop) && behaviorRadiusOk(params.radius)
    case 'select-light':
      if (behaviorParamKeysProblem(params, ['target', 'intensity'])) return false
      return behaviorIdOk(params.target) && isBehaviorFinite(params.intensity) &&
        params.intensity >= BEHAVIOR_LIGHT_MIN
    case 'interval-animation':
      if (behaviorParamKeysProblem(params, ['target', 'clip', 'loop', 'seconds'])) return false
      return behaviorIdOk(params.target) && behaviorClipOk(params.clip) &&
        isBehaviorBool(params.loop) && behaviorSecondsOk(params.seconds)
    default:
      return false
  }
}

/**
 * G1 / G-L4 — how a pointer's index binds to `nodeMap`.
 *
 * `false` means the pointer IS in one of G-L4's families and its LITERAL index
 * or LITERAL ref is out of bounds (or malformed): the rule refuses it. `true`
 * means the pointer is outside the families (not checked here) or its index is
 * a WIRED socket (the registry bounds it at run time). Otherwise the bound index
 * and the family are returned.
 */
function behaviorPointerBinding(node, pointer, nodeMapLength) {
  const family = BEHAVIOR_POINTER_FAMILIES.find((entry) => entry.re.test(pointer))
  if (!family) return true
  const match = family.re.exec(pointer)
  const token = match[1]
  const values = isPlainObject(node) ? node.values : null

  if (/^\d+$/.test(token)) {
    const index = Number(token)
    if (!Number.isInteger(index) || index < 0 || index >= nodeMapLength) return false
    return { index, family: family.family }
  }

  const socket = token.slice(1, -1)
  const input = isPlainObject(values) ? values[socket] : null
  if (behaviorSocket(input)) return true                    // wired: allowed (P15)
  const literal = behaviorLiteral(input)

  if (token.startsWith('[')) {                              // [x] — an INT index literal
    if (!Number.isInteger(literal) || literal < 0 || literal >= nodeMapLength) return false
    return { index: literal, family: family.family }
  }

  // {x} — a REF literal: `/nodes/<i>` or, for a light, the light's own pointer.
  const prefix = family.family === 'light' ? '/extensions/KHR_lights_punctual/lights/' : '/nodes/'
  if (typeof literal !== 'string' || !literal.startsWith(prefix)) return false
  const rest = literal.slice(prefix.length)
  if (!/^\d+$/.test(rest)) return false
  const index = Number(rest)
  if (!Number.isInteger(index) || index < 0 || index >= nodeMapLength) return false
  return { index, family: family.family }
}

/**
 * F1 — the verdict for `extras.atrium.behavior`, as
 * `{ problem, message }`. `problem` is a reason code or null; `message` is null
 * when the value may be stored and carries the engine's own text when the
 * validator refuses the graph.
 *
 * @param {*} value                    the proposed `extras.atrium.behavior`
 * @param {{ownId?: string}} [options] the node's own object id, when it has one
 * @returns {{problem: string|null, message: string|null}}
 */
export function behaviorCheck(value, { ownId } = {}) {
  const fail = (problem, detail = null) => ({ problem, message: behaviorReasonText(problem, detail) })

  // S8 / V9 — the forbidden-key and depth walk runs FIRST of all, and it is
  // iterative: a value nested a few thousand deep is REFUSED, never a stack
  // overflow (M2).
  if (!isPlainObject(value)) return fail('behavior-type')
  if (walkGuards(value, BEHAVIOR_DEPTH_MAX) !== null) return fail('behavior-type')

  for (const key of Object.keys(value)) {
    if (!BEHAVIOR_KEYS.includes(key)) return fail('behavior-type')
  }

  if (value.kind !== 'graph') return fail('behavior-kind')
  if (value.origin !== 'local') return fail('behavior-origin')
  if (!isBehaviorBool(value.enabled)) return fail('behavior-enabled')

  let serialized
  try { serialized = JSON.stringify(value) } catch { return fail('behavior-type') }
  if (serialized === undefined) return fail('behavior-type')
  if (serialized.length > BEHAVIOR_BYTES_MAX) return fail('behavior-bytes')

  const graph = value.graph
  if (!isPlainObject(graph)) return fail('behavior-graph')

  // R9 / R-L3 (a) — every graph string this round bounds: the socket maps and
  // their `{ node, socket }` names (identifiers), `configuration.pointer`, and
  // the prose of every string literal. It runs before the size rules so a
  // vector's code is this rule's.
  const stringProblem = behaviorGraphStringProblem(graph)
  if (stringProblem) return fail(stringProblem, STRING_DETAIL[stringProblem])

  const nodes = Array.isArray(graph.nodes) ? graph.nodes : null
  const declarations = Array.isArray(graph.declarations) ? graph.declarations : null
  const types = Array.isArray(graph.types) ? graph.types : null

  if (!nodes || nodes.length > BEHAVIOR_NODES_MAX) return fail('behavior-size')
  if (!declarations || declarations.length > BEHAVIOR_DECLS_MAX) return fail('behavior-size')
  if (!types || types.length > BEHAVIOR_TYPES_MAX) return fail('behavior-size')
  if (Object.hasOwn(graph, 'variables')) {
    if (!Array.isArray(graph.variables)) return fail('behavior-size')
    if (graph.variables.length === 0 || graph.variables.length > BEHAVIOR_VARIABLES_MAX) return fail('behavior-size')
    // R-L1 (a) — a variable entry's keys are `type` (required) and `value`
    // (optional), and nothing else (the Khronos graphs' `name` labels are
    // dropped by the importer, never stored). This list's existing code is
    // `behavior-size`.
    for (const entry of graph.variables) {
      if (!isPlainObject(entry)) return fail('behavior-size')
      if (!Object.hasOwn(entry, 'type')) return fail('behavior-size')
      if (Object.keys(entry).some((k) => k !== 'type' && k !== 'value')) return fail('behavior-size')
    }
  }
  if (Object.hasOwn(graph, 'events')) {
    if (!Array.isArray(graph.events)) return fail('behavior-event')
    if (graph.events.length === 0) return fail('behavior-size')
    if (graph.events.length > BEHAVIOR_EVENTS_MAX) return fail('behavior-size')
  }

  // G1 — **any declaration the validator accepts is STORED** (G-L3 (a)). The
  // rule decides each string's bound and character set, uniqueness by
  // `(op, extension)`, and the one event/onSelect exception.
  const seen = new Set()
  for (const decl of declarations) {
    if (!isPlainObject(decl) || typeof decl.op !== 'string') return fail('behavior-op')
    if (decl.op.length < 1 || decl.op.length > BEHAVIOR_STRING_MAX || !BEHAVIOR_OP_RE.test(decl.op)) {
      return fail('behavior-op')
    }
    if (Object.hasOwn(decl, 'extension')) {
      const extension = decl.extension
      if (typeof extension !== 'string' || extension.length < 1 ||
        extension.length > BEHAVIOR_STRING_MAX || !BEHAVIOR_EXTENSION_RE.test(extension)) {
        return fail('behavior-op')
      }
    }
    if (decl.op === 'event/onSelect') {
      const keys = Object.keys(decl)
      if (keys.length !== 2 || keys.some((k) => k !== 'op' && k !== 'extension')) return fail('behavior-op')
      if (decl.extension !== ONSELECT_EXTENSION) return fail('behavior-op')
    }
    const identity = behaviorDeclarationIdentity(decl.op, decl.extension)
    if (seen.has(identity)) return fail('behavior-op')
    seen.add(identity)
  }

  // G1/P9 — a node 4d RUNS may not read a value output of a node it does not
  // run (judged by identity, not by name). An unsupported node may only end
  // flows. A supported node's value inputs must all come from executable
  // declarations.
  const supportedNodes = new Set()
  for (const { node, op, identity } of behaviorNodes(graph)) {
    const decl = isPlainObject(node) ? behaviorDeclarationOf(graph, node.declaration) : null
    if (decl && identity !== null && isExecutableDeclaration(op, decl.extension)) supportedNodes.add(node)
  }
  for (const { node } of behaviorNodes(graph)) {
    if (!supportedNodes.has(node)) continue
    const values = isPlainObject(node) ? node.values : null
    for (const [socket, input] of Object.entries(isPlainObject(values) ? values : {})) {
      if (!behaviorSocket(input)) continue
      const source = graph?.nodes?.[input.node]
      if (!isPlainObject(source)) return fail('behavior-op')
      const sourceDecl = behaviorDeclarationOf(graph, source.declaration)
      if (!sourceDecl || typeof sourceDecl.op !== 'string' ||
        !isExecutableDeclaration(sourceDecl.op, sourceDecl.extension)) {
        return fail('behavior-op', `a node reads a value from an operation Atrium doesn't run (${socket})`)
      }
    }
  }

  for (const { node, op } of behaviorNodes(graph)) {
    if (op !== 'event/onSelect') continue
    if (!isPlainObject(node)) return fail('behavior-op')
    const configuration = node.configuration
    if (!isPlainObject(configuration)) return fail('behavior-op')
    if (behaviorLiteral(configuration.nodeIndex) !== 0) return fail('behavior-op')
    if (behaviorLiteral(configuration.stopPropagation) !== false) return fail('behavior-op')
  }

  // G1 — the declared events. An id is 1–64 characters of `[A-Za-z0-9_./:-]` and
  // unique; the `atrium/` prefix is reserved for the three Atrium ids (which
  // keep their own rules); **R2/R-L1 (a):** any other entry's keys are `id`
  // (required) and `values` (optional), and nothing else. An event/send may not
  // target an atrium/* event.
  const events = Array.isArray(graph.events) ? graph.events : []
  const seenEventIds = new Set()
  for (const entry of events) {
    if (!isPlainObject(entry)) return fail('behavior-event')
    const id = entry.id
    if (typeof id !== 'string' || id.length < 1 || id.length > BEHAVIOR_STRING_MAX) return fail('behavior-event')
    if (!BEHAVIOR_EVENT_ID_RE.test(id)) return fail('behavior-event')
    if (seenEventIds.has(id)) return fail('behavior-event')
    seenEventIds.add(id)
    const keys = Object.keys(entry)
    if (id.startsWith('atrium/')) {
      if (!BEHAVIOR_EVENT_IDS.includes(id)) return fail('behavior-event')
      if (keys.length !== 1 || keys[0] !== 'id') return fail('behavior-event')
    } else if (keys.some((k) => k !== 'id' && k !== 'values')) {
      return fail('behavior-event')
    }
  }
  // R3 — the same predicate as the client copy: ONLY an integer index in range
  // is checked for an `atrium/*` target; anything else is the validator's.
  for (const { node, op } of behaviorNodes(graph)) {
    if (op !== 'event/send') continue
    const configuration = isPlainObject(node) ? node.configuration : null
    const index = isPlainObject(configuration) ? behaviorLiteral(configuration.event) : null
    if (!Number.isInteger(index) || index < 0 || index >= events.length) continue
    const target = events[index]
    if (isPlainObject(target) && typeof target.id === 'string' && target.id.startsWith('atrium/')) {
      return fail('behavior-event', 'an event/send may not target an Atrium event')
    }
  }
  const declared = behaviorDeclaredEvents(graph)

  const nodeMap = value.nodeMap
  if (!Array.isArray(nodeMap) || nodeMap.length < BEHAVIOR_NODEMAP_MIN || nodeMap.length > BEHAVIOR_NODEMAP_MAX) {
    return fail('behavior-map')
  }
  if (!nodeMap.every(behaviorIdOk)) return fail('behavior-map')
  if (new Set(nodeMap).size !== nodeMap.length) return fail('behavior-map')
  if (ownId !== undefined && nodeMap[0] !== ownId) return fail('behavior-map')

  const targets = value.targets
  if (!Array.isArray(targets) || targets.length > BEHAVIOR_TARGETS_MAX) return fail('behavior-map')
  if (!targets.every(behaviorIdOk)) return fail('behavior-map')
  if (new Set(targets).size !== targets.length) return fail('behavior-map')

  const animations = value.animations
  if (!Array.isArray(animations) || animations.length > BEHAVIOR_ANIMS_MAX) return fail('behavior-animations')
  for (const entry of animations) {
    if (!isPlainObject(entry)) return fail('behavior-animations')
    const keys = Object.keys(entry)
    if (keys.length !== 3 || keys.some((k) => k !== 'object' && k !== 'clip' && k !== 'loop')) {
      return fail('behavior-animations')
    }
    if (!behaviorIdOk(entry.object)) return fail('behavior-animations')
    if (!behaviorClipOk(entry.clip)) return fail('behavior-animations')
    if (!isBehaviorBool(entry.loop)) return fail('behavior-animations')
  }

  const animationNodes = behaviorNodes(graph)
  const hasAnimationOp = animationNodes.some(({ op }) => op === 'animation/start' || op === 'animation/stop')
  if (hasAnimationOp && animations.length === 0) return fail('behavior-animations')

  for (const { node, op } of animationNodes) {
    if (op === 'pointer/get' || op === 'pointer/set' || op === 'pointer/interpolate') {
      const configuration = isPlainObject(node) ? node.configuration : null
      const pointer = isPlainObject(configuration) ? behaviorLiteral(configuration.pointer) : null
      if (typeof pointer !== 'string') return fail('behavior-pointer')
      // A pointer outside G-L4's families is not checked here (stored and inert).
      if (behaviorPointerBinding(node, pointer, nodeMap.length) === false) return fail('behavior-pointer')
      continue
    }
    if (op === 'animation/start' || op === 'animation/stop') {
      const values = isPlainObject(node) ? node.values : null
      const animation = isPlainObject(values) ? behaviorLiteral(values.animation) : null
      if (typeof animation !== 'string') return fail('behavior-literal')
      const match = /^\/animations\/(\d+)$/.exec(animation)
      if (!match) return fail('behavior-literal')
      const i = Number(match[1])
      if (!Number.isInteger(i) || i < 0 || i >= animations.length) return fail('behavior-literal')
      if (op === 'animation/start') {
        const speed = isPlainObject(node) ? behaviorLiteral(node.values?.speed) : null
        if (!isBehaviorFinite(speed) || speed < BEHAVIOR_SPEED_MIN || speed > BEHAVIOR_SPEED_MAX) {
          return fail('behavior-literal')
        }
      }
      continue
    }
  }

  const needsProximity = declared.has('atrium/enter') || declared.has('atrium/exit')
  if (Object.hasOwn(value, 'proximity')) {
    const proximity = value.proximity
    if (!isPlainObject(proximity)) return fail('behavior-proximity')
    const keys = Object.keys(proximity)
    if (keys.length !== 1 || keys[0] !== 'radius') return fail('behavior-proximity')
    if (!behaviorRadiusOk(proximity.radius)) return fail('behavior-proximity')
    if (!needsProximity) return fail('behavior-proximity')
  } else if (needsProximity) {
    return fail('behavior-proximity')
  }

  const needsInterval = declared.has('atrium/interval')
  if (Object.hasOwn(value, 'interval')) {
    const interval = value.interval
    if (!isPlainObject(interval)) return fail('behavior-interval')
    const keys = Object.keys(interval)
    if (keys.length !== 1 || keys[0] !== 'seconds') return fail('behavior-interval')
    if (!behaviorSecondsOk(interval.seconds)) return fail('behavior-interval')
    if (!needsInterval) return fail('behavior-interval')
  } else if (needsInterval) {
    return fail('behavior-interval')
  }

  if (Object.hasOwn(value, 'template')) {
    const template = value.template
    if (!isPlainObject(template)) return fail('behavior-template')
    const keys = Object.keys(template)
    if (keys.length !== 2 || keys.some((k) => k !== 'id' && k !== 'params')) return fail('behavior-template')
    if (!BEHAVIOR_TEMPLATE_IDS.includes(template.id)) return fail('behavior-template')
    if (!behaviorParamsOk(template.id, template.params)) return fail('behavior-template')
  }

  // §8 — the validator runs LAST. It is the gate, not the loader.
  try {
    validateInteractivityGraph(graph)
  } catch (error) {
    return fail('behavior-graph', error?.message ?? String(error))
  }

  return { problem: null, message: null }
}

/** F1 — the reason code for a behaviour value, or null when it may be stored. */
export function behaviorProblem(value, options = {}) {
  return behaviorCheck(value, options).problem
}

// ---------------------------------------------------------------------------
// scripting-4c AC2 — the server's copies of the shared click rule
//
// The E1 pattern: `packages/behaviors/src/behavior-spec.js` has the page's copy,
// this is the server's, and `tests/fixtures/behavior-vectors.json` pins them to
// each other. The server never walks ancestors (AC-L7): the page resolves the
// click to the behaviour node before it sends, and `activate` names exactly that
// node.
// ---------------------------------------------------------------------------

/** AC-L2 — one fixed reach, in metres. Measured from the object's ORIGIN. */
export const ACTIVATE_MAX_DISTANCE = 10

/**
 * scripting-4c AC2 — true exactly when the STORED behaviour leaf says this node
 * listens for a click (4b-2 P10): a plain object, `enabled === true`, and a graph
 * node whose declaration's op is `event/onSelect`.
 *
 * TOTAL, like the page's copy: it never throws and answers `false` for anything
 * malformed.
 *
 * @param {*} value  the stored `extras.atrium.behavior`, or anything
 * @returns {boolean}
 */
export function listensForSelect(value) {
  if (!isPlainObject(value)) return false
  if (value.enabled !== true) return false
  const graph = value.graph
  if (!isPlainObject(graph)) return false
  for (const { op, identity } of behaviorNodes(graph)) {
    if (op === 'event/onSelect' && identity === `event/onSelect|${ONSELECT_EXTENSION}`) return true
  }
  return false
}

/** True for a vector of exactly three finite numbers. */
function isPoint3(p) {
  return Array.isArray(p) && p.length === 3 && p.every(isFiniteNumber)
}

/**
 * scripting-4c AC2/AC-L2 — true when `a` and `b` are within `max` metres of each
 * other, INCLUSIVE (exactly 10 m passes). False when either point is missing or
 * is not three finite numbers.
 *
 * NOT a security boundary: the position it measures is the client's own `view`
 * claim (4b-2 P8). It stops ordinary far-away clicks and makes activation local,
 * nothing more.
 *
 * @param {number[]|null|undefined} a
 * @param {number[]|null|undefined} b
 * @param {number} [max]
 * @returns {boolean}
 */
export function withinActivateDistance(a, b, max = ACTIVATE_MAX_DISTANCE) {
  if (!isPoint3(a) || !isPoint3(b)) return false
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  const dz = a[2] - b[2]
  return Math.sqrt(dx * dx + dy * dy + dz * dz) <= max
}

// ---------------------------------------------------------------------------
// halos-2 R24 (HL-L19, PREBRIEF-halos-2.md) — reach by apparent size. Both
// copies carry the same constants and functions; `activateReach` in
// `tests/fixtures/behavior-vectors.json` pins them to each other.
//
// `box` is the world-space bounds of the behaviour node's subtree, from the
// geometry STORED IN THE WORLD only (an external model counts as none, since
// the server never loads it), as `@atrium/som`'s `worldBounds` gives it, or
// null. Reach grows with size: within `ACTIVATE_MAX_DISTANCE` of the origin
// (today's rule, never less), or within `ACTIVATE_REACH_PER_RADIUS` × the
// bounding sphere's radius of its centre, capped at `ACTIVATE_REACH_CAP`.
// Like `withinActivateDistance`, NOT a security boundary: it makes activation
// local, and the cap keeps an enormous object from turning it off.
// ---------------------------------------------------------------------------

/** R24 — metres of reach per metre of radius (a 1 m-radius object reaches 10 m). */
export const ACTIVATE_REACH_PER_RADIUS = 10
/** R24 — the hard cap, in metres. */
export const ACTIVATE_REACH_CAP = 100
/** R24 — an object "looks small" (Go near) when its radius over its distance is under this. */
export const ACTIVATE_LOOKS_SMALL = 0.02

/**
 * R24 — the bounding sphere of an axis-aligned box `{ min: [x,y,z], max: [x,y,z] }`,
 * or null when the box is missing, empty or not finite.
 * @returns {{ center: number[], radius: number } | null}
 */
export function boundsSphere(box) {
  if (!box || !isPoint3(box.min) || !isPoint3(box.max)) return null
  if (box.max[0] < box.min[0] || box.max[1] < box.min[1] || box.max[2] < box.min[2]) return null
  const center = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2)
  const dx = box.max[0] - box.min[0], dy = box.max[1] - box.min[1], dz = box.max[2] - box.min[2]
  return { center, radius: Math.hypot(dx, dy, dz) / 2 }
}

/** R24 — the reach for an object of this radius: at least 10 m, at most the cap. */
export function activateReachOf(radius) {
  if (typeof radius !== 'number' || !Number.isFinite(radius) || radius <= 0) return ACTIVATE_MAX_DISTANCE
  return Math.min(ACTIVATE_REACH_CAP, Math.max(ACTIVATE_MAX_DISTANCE, ACTIVATE_REACH_PER_RADIUS * radius))
}

/**
 * R24 — may an avatar at `avatar` activate an object whose origin is at
 * `origin` and whose stored geometry is bounded by `box` (or null)?
 */
export function withinActivateReach(avatar, origin, box) {
  if (withinActivateDistance(avatar, origin)) return true
  const s = boundsSphere(box)
  if (!s) return false
  return withinActivateDistance(avatar, s.center, activateReachOf(s.radius))
}

/**
 * F2 — how many SAVED nodes other than `excludeNode` carry a non-null
 * `extras.atrium.behavior`. The 64-behaviour cap's count (S1): it is of OTHER
 * nodes, so the node being written is never counted against itself and its 64th
 * behaviour can always be rewritten or toggled. External nodes are not saved
 * nodes and do not count.
 *
 * @param {object} som                  the world's SOMDocument
 * @param {object|null} [excludeNode]
 * @returns {number}
 */
export function behaviorCountIn(som, excludeNode = null) {
  let count = 0
  for (const node of som?.allNodes ?? []) {
    if (node === excludeNode) continue
    if (typeof som.isExternalNode === 'function' && som.isExternalNode(node)) continue
    const behavior = node?.extras?.atrium?.behavior
    if (behavior !== undefined && behavior !== null) count += 1
  }
  return count
}

/**
 * F2 — the `send` half of the fourth leaf. The node's OWN id is the first rule
 * (N3: the form gives the node its `objectId` first, so the leaf never meets a
 * missing `extras.atrium`); `null` is the "no behaviour" value and is accepted;
 * then F1; then the world's 64-behaviour cap, which counts OTHER nodes (S1), so
 * a node that already carries one can always rewrite it.
 *
 * @param {object} node
 * @param {*} value
 * @param {((excludeNode: object) => number)|null} [behaviorCount]
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkBehaviorValue(node, value, behaviorCount = null, behaviorBytes = null) {
  const id = ownObjectId(node)
  if (typeof id !== 'string' || id.length === 0) {
    return deny(SEND_INVALID_FIELD, 'give the object an id before a behaviour')
  }
  if (value === null) return allow()
  const check = behaviorCheck(value, { ownId: id })
  if (check.problem) return deny(SEND_INVALID, check.message)
  if (typeof behaviorCount === 'function' && behaviorCount(node) >= BEHAVIOR_NODES_PER_WORLD) {
    return deny(SEND_INVALID, `this world already has ${BEHAVIOR_NODES_PER_WORLD} behaviours`)
  }
  // G2 (Rev 1 S5) — the world total: `behaviorBytes(node)` is the sum over the
  // world's OTHER saved nodes, and the leaf being written is judged by its NEW
  // size, so a rewrite can always keep or shrink its own leaf.
  if (typeof behaviorBytes === 'function' &&
      behaviorBytes(node) + behaviorLeafBytes(value) > BEHAVIOR_WORLD_BYTES_MAX) {
    return deny(SEND_INVALID, "this world's behaviours would exceed 1 MiB")
  }
  return allow()
}

/**
 * F2 — the `add` half: a behaviour carried by an `add` descriptor is checked
 * when the key is present, with the descriptor's OWN `objectId` as the node's id
 * (C3: a behaviour with no object id is refused with "a behaviour needs an
 * object id", and nothing is added).
 *
 * @param {*} extras
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkAtriumBehavior(extras) {
  if (!isPlainObject(extras)) return allow()
  const atrium = extras.atrium
  if (!isPlainObject(atrium)) return allow()
  if (!Object.hasOwn(atrium, 'behavior')) return allow()
  const value = atrium.behavior
  const id = Object.hasOwn(atrium, 'objectId') ? atrium.objectId : undefined
  if (typeof id !== 'string' || id.length === 0) {
    return deny(SEND_INVALID, 'a behaviour needs an object id')
  }
  if (value === null) return allow()
  const check = behaviorCheck(value, { ownId: id })
  if (check.problem) return deny(SEND_INVALID, check.message)
  return allow()
}

/**
 * Z1/A6 — the node-level check: the value rules plus "a node carrying
 * `extras.atrium.model` has no mesh". Called by the `add` handler so a mesh
 * and a model on one node are refused before the first world change.
 *
 * @param {object|undefined|null} node  the `add` descriptor
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function checkModelHost(node) {
  if (node == null || typeof node !== 'object') return allow()
  const problem = modelExtrasProblem(node.extras)
  if (problem) return modelDeny(problem)
  if (node.extras?.atrium?.model !== undefined && node.mesh != null) return modelDeny('mesh')
  return allow()
}

const PLAYBACK_BOOL_KEYS     = ['playing', 'paused', 'loop', 'autoStart']
const PLAYBACK_NUMBER_KEYS   = ['timeScale', 'startTime']
const PLAYBACK_NULLABLE_KEYS = ['startWallClock', 'pauseTime']

/** The `SOMAnimation` playback schema — the exact key set the getters expose. */
export function isValidPlayback(value) {
  if (!isPlainObject(value)) return false
  const allowed = new Set([...PLAYBACK_BOOL_KEYS, ...PLAYBACK_NUMBER_KEYS, ...PLAYBACK_NULLABLE_KEYS])
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) return false
    const v = value[key]
    if (PLAYBACK_BOOL_KEYS.includes(key) && !isBool(v)) return false
    if (PLAYBACK_NUMBER_KEYS.includes(key) && !isFiniteNumber(v)) return false
    if (PLAYBACK_NULLABLE_KEYS.includes(key) && !isNullableNumber(v)) return false
  }
  return true
}

function materialValueOk(prop, value) {
  switch (prop) {
    // add-check A9/RA-L7 — one set of material ranges, shared with `add` (A4).
    case 'baseColorFactor':  return isUnitRangeVec4(value)
    case 'emissiveFactor':   return isUnitRangeVec3(value)
    case 'metallicFactor':
    case 'roughnessFactor':  return isUnitRange(value)
    case 'alphaCutoff':      return isNonNegativeFinite(value)
    case 'alphaMode':        return value === 'OPAQUE' || value === 'MASK' || value === 'BLEND'
    case 'doubleSided':      return isBool(value)
    default:                 return false
  }
}

// ---------------------------------------------------------------------------
// A3 — World Info leaves. Paths are relative to the ROOT extras object, so the
// list is prefixed with `atrium.`. A change to any path not listed here is
// refused, which is what makes the container itself unwritable.
// ---------------------------------------------------------------------------

const WORLD_INFO_LEAVES = {
  'atrium.name':                                        isBoundedString,
  'atrium.description':                                 isBoundedString,
  'atrium.author':                                      isBoundedString,
  'atrium.background.type':                             (v) => v === 'equirectangular' || v === 'cubemap',
  // library-sky Z5/L25a — a new sky value must be A1 or '' (which clears it).
  // The value already stored in a world is never re-checked: only changed
  // leaves are collected (authorizeDocumentSend).
  'atrium.background.texture':                          (v) => v === '' || skyUrlProblem(v) === null,
  'atrium.navigation.speed.default':                    isFiniteNumber,
  'atrium.navigation.speed.min':                        isFiniteNumber,
  'atrium.navigation.speed.max':                        isFiniteNumber,
  'atrium.navigation.terrainFollowing':                 isBool,
  'atrium.navigation.collision.enabled':                isBool,
  'atrium.navigation.updateRate.positionInterval':      isFiniteNumber,
  'atrium.navigation.updateRate.maxViewRate':           isFiniteNumber,
}

const MAX_EXTRAS_DEPTH = 8
const MAX_EXTRAS_BYTES = 64 * 1024
const FORBIDDEN_KEYS   = new Set(['__proto__', 'prototype', 'constructor'])

function isPlainObject(v) {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

function jsonEqual(a, b) {
  if (a === b) return true
  if (typeof a !== typeof b) {
    // undefined vs value → not equal
    return false
  }
  if (typeof a !== 'object' || a === null || b === null) return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

/** Deepest nesting of plain objects/arrays; a scalar is depth 1. */
/**
 * V9 — ONE iterative walk over the value: the reserved keys AND the depth
 * limit, with an explicit stack and NO recursion.
 *
 * Round 4 had two recursive helpers here (`maxDepth`, `hasForbiddenKey`). A
 * `send` of a behaviour whose `graph` is an array nested 6,500 deep made
 * `hasForbiddenKey` throw `RangeError: Maximum call stack size exceeded`, and
 * nothing caught it: the process exited and took every world on it down (the
 * outside review's M2).
 *
 * It stops at the FIRST thing it finds and never descends past `limit`, so a
 * 100,000-deep array is refused without ever being visited.
 *
 * @param {*} value
 * @param {number} limit  the caller's own depth limit: `BEHAVIOR_DEPTH_MAX` for
 *                        a behaviour, `MAX_EXTRAS_DEPTH` for document extras
 * @returns {'forbidden'|'too-deep'|null}
 */
function walkGuards(value, limit) {
  if (typeof value !== 'object' || value === null) return null
  const stack = [[value, 1]]
  while (stack.length > 0) {
    const [node, depth] = stack.pop()
    if (depth > limit) return 'too-deep'
    if (typeof node !== 'object' || node === null) continue
    for (const key of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(key)) return 'forbidden'
      stack.push([node[key], depth + 1])
    }
  }
  return null
}

/**
 * List every changed leaf between two JSON values.
 *
 * A missing intermediate object is treated as part of the leaf it holds: when
 * the current side has no (or a non-object) value where the proposed side has
 * an object, the walk descends into the proposed subtree so the leaves are
 * reported individually (A3 rule 5).
 *
 * @param {*} current
 * @param {*} proposed
 * @param {string} path    dotted path of the current node, '' at the root
 * @param {Array<{path: string, value: *}>} out
 * @param {number} depth
 */
function collectChanges(current, proposed, path, out, depth) {
  if (depth > MAX_EXTRAS_DEPTH + 2) {
    out.push({ path, value: proposed })
    return
  }
  const currentIsObject  = isPlainObject(current)
  const proposedIsObject = isPlainObject(proposed)

  if (currentIsObject && proposedIsObject) {
    const keys = new Set([...Object.keys(current), ...Object.keys(proposed)])
    for (const key of keys) {
      collectChanges(current[key], proposed[key], path ? `${path}.${key}` : key, out, depth + 1)
    }
    return
  }

  if (proposedIsObject) {
    const keys = Object.keys(proposed)
    if (keys.length === 0) {
      if (!jsonEqual(current, proposed)) out.push({ path, value: proposed })
      return
    }
    // New (or type-changed) subtree — descend so each leaf is reported.
    for (const key of keys) {
      collectChanges(undefined, proposed[key], path ? `${path}.${key}` : key, out, depth + 1)
    }
    return
  }

  if (currentIsObject || !jsonEqual(current, proposed)) {
    out.push({ path, value: proposed })
  }
}

// ---------------------------------------------------------------------------
// Decision helpers
// ---------------------------------------------------------------------------

const allow = () => ({ ok: true, code: null, message: null })
const deny  = (code, message) => ({ ok: false, code, message })

/**
 * Resolve `msg.node` exactly the way `world.setField` does.
 *
 * @param {object} som       SOMDocument
 * @param {string} nodeName
 * @returns {object|null}    the resolved SOM object, or null
 */
export function resolveSendTarget(som, nodeName) {
  if (!som || typeof nodeName !== 'string' || nodeName.length === 0) return null
  return som.getObjectByName(nodeName) ?? null
}

/**
 * Collect the node names of live avatar sessions.
 *
 * The server is authoritative over avatar nodes; the names come from the live
 * sessions map, never from a name prefix the client could imitate.
 *
 * L11/K9 — a session owns an avatar node only after an accepted avatar `add`
 * (recorded in `session.avatarNode`). A session whose avatar add was refused
 * owns nothing, so its name is not a live avatar.
 *
 * @param {Iterable<{avatarNode?: {name: string}|null, avatarNodeName?: string|null}>} sessions
 * @returns {Set<string>}
 */
export function liveAvatarNames(sessions) {
  const names = new Set()
  for (const session of sessions ?? []) {
    if (session?.avatarNode) names.add(session.avatarNode.name)
  }
  return names
}

function isLiveAvatarName(name, avatarNames) {
  if (typeof name !== 'string' || name.length === 0) return false
  return typeof avatarNames.has === 'function' ? avatarNames.has(name) : false
}

/**
 * True when the resolved target is an externally loaded node (A4).
 *
 * The set holds the names `<container>/<child>` the server registered when it
 * ingested an external scene. The check reads the RESOLVED object's own name.
 *
 * @param {object|null} target
 * @param {Set<string>|null} externalNames
 * @returns {boolean}
 */
function isExternallyLoaded(target, externalNames) {
  if (!externalNames || typeof externalNames.has !== 'function') return false
  const name = typeof target?.name === 'string' ? target.name : null
  return name !== null && externalNames.has(name)
}

/**
 * Decide whether a `send` may be applied.
 *
 * Pure: nothing is read from or written to the world beyond the target's own
 * accessors, and nothing is mutated.
 *
 * @param {object}  args
 * @param {object}  args.target            resolved SOM object (see resolveSendTarget)
 * @param {string}  args.nodeName          the name the client addressed
 * @param {string}  args.field             the path the client addressed
 * @param {*}       args.value             the proposed value
 * @param {Set<string>|Array<string>} [args.avatarNames]  live avatar node names
 * @param {object}  [args.currentExtras]   the document's current root extras (A3)
 * @returns {{ok: boolean, code: string|null, message: string|null}}
 */
export function authorizeSend({ target, nodeName, field, value, avatarNames = null, currentExtras = null, externalNames = null, objectIdInUse = null, behaviorCount = null, behaviorBytes = null, noteBytesElsewhere = null } = {}) {
  if (!target) {
    return deny(SEND_NODE_MISSING, `${SEND_NODE_MISSING}: ${nodeName}`)
  }
  if (typeof field !== 'string' || field.length === 0) {
    return deny(SEND_DENIED, 'field must be a non-empty string')
  }

  // A4/A9 — an externally loaded node is never writable through `send`,
  // whatever the field. Closes the item carried from step 0c §6.1. The check
  // names the RESOLVED node, never the addressed string.
  if (isExternallyLoaded(target, externalNames)) {
    return deny(SEND_DENIED, 'externally loaded nodes cannot be edited')
  }

  if (target instanceof SOMDocument) {
    return authorizeDocumentSend(field, value, currentExtras)
  }
  if (target instanceof SOMNode) {
    // Live avatars are server-controlled: refuse every send, for everyone,
    // including the world owner, in every world mode. The check names the
    // RESOLVED node, not the addressed string, so a name that merely looks
    // like an avatar cannot smuggle a write through.
    const isLiveAvatar = avatarNames !== null && isLiveAvatarName(target.name, avatarNames)
    return authorizeNodeSend({ node: target, field, value, isLiveAvatar, objectIdInUse, behaviorCount, behaviorBytes, noteBytesElsewhere })
  }
  if (target instanceof SOMCamera) {
    return authorizeCameraSend({ camera: target, nodeName, field, value })
  }
  if (target instanceof SOMLight) {
    return authorizeLightSend({ light: target, nodeName, field, value })
  }
  if (target instanceof SOMAnimation) {
    return authorizeAnimationSend(field, value)
  }

  // Scene, mesh, primitive, material, skin, texture, anything unknown.
  return deny(SEND_DENIED, 'target is not writable through send')
}

// ---------------------------------------------------------------------------
// SOMNode
// ---------------------------------------------------------------------------

function authorizeNodeSend({ node, field, value, isLiveAvatar, objectIdInUse = null, behaviorCount = null, behaviorBytes = null, noteBytesElsewhere = null }) {
  // Live avatars are server-controlled: refuse every send, for everyone,
  // including the world owner, in every world mode.
  if (isLiveAvatar) {
    return deny(SEND_DENIED, 'live avatar nodes are server-controlled')
  }

  if (NODE_FIELDS.has(field)) {
    if (field === 'visible') return isBool(value) ? allow() : deny(SEND_INVALID, 'visible must be a boolean')
    // K6/L7 — rotation and scale now carry ranges. The shape messages are kept
    // (a wrong-length vector still says so); the value messages are new.
    if (field === 'rotation') {
      if (!isVec4(value)) return deny(SEND_INVALID, 'rotation must be 4 finite numbers')
      return isUnitQuaternion(value) ? allow() : deny(SEND_INVALID, 'rotation must be a unit quaternion')
    }
    if (field === 'scale') {
      if (!isVec3(value)) return deny(SEND_INVALID, `${field} must be 3 finite numbers`)
      return isNonZeroScale(value) ? allow() : deny(SEND_INVALID, 'scale components must be non-zero')
    }
    return isVec3(value) ? allow() : deny(SEND_INVALID, `${field} must be 3 finite numbers`)
  }

  // A8/A9 — the one new node field: a rename. The value must be a string; the
  // D3 rules (length, reserved forms, uniqueness) are enforced by the server's
  // rename branch in world.setField, which returns INVALID_VALUE.
  if (field === 'name') {
    return typeof value === 'string'
      ? allow()
      : deny(SEND_INVALID, `name must be a non-empty string of at most ${NAME_MAX} characters`)
  }

  // grouping GR2 — a parent change: the new parent's name (or null for the top
  // level) and the local placement that keeps the node where it is. The checks
  // that need the world (the parent exists, isn't blocked, no cycle, the
  // bounds, the behaviour rule) are session.js's, after this.
  if (field === PARENT_FIELD) {
    return checkParentValue(value)
  }

  // The single node extras leaf (D2): the teleporter destination. L5/K4 — the
  // same exported checker the `add` path uses.
  if (field === TELEPORTER_LEAF) {
    return checkTeleporterDestination(value)
  }

  // scripting-4a Z2 — the second node extras leaf: the model's animation state,
  // allowed only on a node that carries its model. The node read is the RESOLVED
  // node passed in here, never `authorizeSend`'s `currentExtras` (the document's),
  // so a node that has lost its model cannot keep receiving the leaf.
  if (field === ANIMATION_LEAF) {
    return checkAnimationValue(node, value)
  }

  // scripting-4b-1 E-L3/E3 — the third node extras leaf: the set-once object
  // identity. Allowed only on a node that has none, and only for a value that
  // passes E1 and is unique in the world.
  if (field === OBJECT_ID_LEAF) {
    return checkObjectIdValue(node, value, objectIdInUse)
  }

  // scripting-4b-2 F2 — the fourth node extras leaf: the behaviour graph. The
  // node must carry its own objectId, null is the "no behaviour" value, then F1,
  // then the world's 64-behaviour cap (which counts OTHER nodes).
  if (field === BEHAVIOR_LEAF) {
    return checkBehaviorValue(node, value, behaviorCount, behaviorBytes)
  }

  // pictures-notes — whether a tap shows this picture large
  if (field === PICTURE_OPENS_LEAF) {
    return checkPictureOpens(node, value)
  }
  // and a note's words, its letters, and the same for it
  if (field === NOTE_LEAF || field === NOTE_OPENS_LEAF) {
    return checkNoteValue(node, field, value, noteBytesElsewhere)
  }

  const materialMatch = MATERIAL_PATH_RE.exec(field)
  if (materialMatch) {
    return authorizeMaterialChain(node, Number(materialMatch[1]), materialMatch[2], value)
  }

  // Whole `extras` / `extras.atrium` replacement, `name`, `parent`, internals,
  // non-canonical spellings, unknown fields — all refused.
  return deny(SEND_DENIED, 'field is not writable on a node')
}

/**
 * The material chain is checked step by step: SOMNode → mesh → primitives[N] →
 * material → <allowed property>. A missing link or an out-of-range index is
 * INVALID_FIELD; the property itself is checked by A4.
 */
function authorizeMaterialChain(node, index, prop, value) {
  if (!MATERIAL_PROPS.has(prop)) {
    return deny(SEND_DENIED, 'field is not a writable material property')
  }
  const mesh = node.mesh
  if (!mesh) return deny(SEND_INVALID_FIELD, 'node has no mesh')
  const primitives = mesh.primitives
  if (!Array.isArray(primitives) || index >= primitives.length) {
    return deny(SEND_INVALID_FIELD, 'primitive index out of range')
  }
  const primitive = primitives[index]
  if (!primitive) return deny(SEND_INVALID_FIELD, 'primitive does not exist')
  const material = primitive.material
  if (!material) return deny(SEND_INVALID_FIELD, 'primitive has no material')

  return materialValueOk(prop, value)
    ? allow()
    : deny(SEND_INVALID, `${prop} has an invalid value`)
}

// ---------------------------------------------------------------------------
// SOMCamera / SOMLight — addressable only by the qualified alias
// ---------------------------------------------------------------------------

function authorizeCameraSend({ camera, nodeName, field, value }) {
  if (nodeName !== camera.qualifiedName) {
    return deny(SEND_DENIED, 'cameras must be addressed by their qualified name')
  }
  if (!CAMERA_FIELDS.has(field)) {
    return deny(SEND_DENIED, 'field is not writable on a camera')
  }
  if (field === 'type') {
    return CAMERA_TYPES.has(value) ? allow() : deny(SEND_INVALID, 'type must be perspective or orthographic')
  }
  return isFiniteNumber(value) ? allow() : deny(SEND_INVALID, `${field} must be a finite number`)
}

function authorizeLightSend({ light, nodeName, field, value }) {
  if (nodeName !== light.qualifiedName) {
    return deny(SEND_DENIED, 'lights must be addressed by their qualified name')
  }
  if (!LIGHT_FIELDS.has(field)) {
    return deny(SEND_DENIED, 'field is not writable on a light')
  }
  if (field === 'type') {
    return LIGHT_TYPES.has(value) ? allow() : deny(SEND_INVALID, 'type must be directional, point or spot')
  }
  if (field === 'range') {
    return isNullableNumber(value) ? allow() : deny(SEND_INVALID, 'range must be a finite number or null')
  }
  if (field === 'color') {
    return isVec3(value) ? allow() : deny(SEND_INVALID, 'color must be 3 finite numbers')
  }
  return isFiniteNumber(value) ? allow() : deny(SEND_INVALID, `${field} must be a finite number`)
}

// ---------------------------------------------------------------------------
// SOMAnimation — playback only
// ---------------------------------------------------------------------------

function authorizeAnimationSend(field, value) {
  if (!ANIMATION_FIELDS.has(field)) {
    return deny(SEND_DENIED, 'field is not writable on an animation')
  }
  return isValidPlayback(value) ? allow() : deny(SEND_INVALID, 'playback has an invalid shape')
}

// ---------------------------------------------------------------------------
// SOMDocument — World Info: authorize the changes, not the container (A3)
// ---------------------------------------------------------------------------

function authorizeDocumentSend(field, value, currentExtras) {
  if (field !== 'extras') {
    return deny(SEND_DENIED, 'only the document extras may be set')
  }
  if (!isPlainObject(value)) {
    return deny(SEND_DENIED, 'document extras must be a plain object')
  }

  let serialized
  try {
    serialized = JSON.stringify(value)
  } catch {
    return deny(SEND_DENIED, 'document extras are not serializable')
  }
  if (serialized === undefined || serialized.length > MAX_EXTRAS_BYTES) {
    return deny(SEND_DENIED, 'document extras exceed the size limit')
  }
  // V9 — the same one iterative walk, with the document extras' own limit and
  // their existing messages.
  const guard = walkGuards(value, MAX_EXTRAS_DEPTH)
  if (guard === 'forbidden') {
    return deny(SEND_DENIED, 'document extras contain a reserved key')
  }
  if (guard === 'too-deep') {
    return deny(SEND_DENIED, 'document extras exceed the depth limit')
  }

  const changes = []
  collectChanges(isPlainObject(currentExtras) ? currentExtras : {}, value, '', changes, 0)

  for (const change of changes) {
    const validate = WORLD_INFO_LEAVES[change.path]
    // One unauthorized change refuses the whole message.
    if (!validate) return deny(SEND_DENIED, 'only World Info leaves may change')
    if (!validate(change.value)) return deny(SEND_INVALID, 'World Info value has an invalid type')
  }

  return allow()
}

// ---------------------------------------------------------------------------
// add-check (A1–A5, A9) — one rule in two places, pinned by vectors
//
// `checkAddNode(node, { avatar })` is the server half of the shared `add` rule;
// `packages/client/src/add-spec.js` is the client half. Both read
// `tests/fixtures/add-node-vectors.json`, so neither can drift. They return
// `null` when the node is accepted, or `{ code, message }` — the shared reason
// code and its plain text.
//
// A9's range predicates are exported here too: `materialValueOk` (this module)
// and `add-spec.js` share them, so `send` and `add` keep one set of ranges.
// ---------------------------------------------------------------------------

/** A5 — an avatar mesh carries exactly one primitive (its own budget). */
export const AVATAR_PRIMITIVES = 1
/** A5 — an avatar primitive keeps at most 1,024 vertices. */
export const AVATAR_VERTEX_MAX = 1024
/** A5 — an avatar mesh keeps at most 6,144 indices. */
export const AVATAR_INDEX_MAX = 6144
/** A3 — a mesh keeps at most 64 primitives. */
export const PRIMITIVE_MAX = 64
/** A3 — a primitive keeps at most 65,535 vertices (so no index is 65,535). */
export const VERTEX_MAX = 65535
/** A3 — a mesh name is at most 256 characters. */
export const MESH_NAME_MAX = 256
/** A2 — non-Atrium `extras` carries at most 16 KiB of UTF-8. */
export const NODE_EXTRAS_BYTES_MAX = 16 * 1024
/** subtree-add T1 (SA-L2) — at most this many members in one `add`, the root included. */
export const SUBTREE_NODES_MAX = 256
/** subtree-add T1 (SA-L2) — no member deeper than this many generations below the root. */
export const SUBTREE_DEPTH_MAX = 8
/** subtree-add T1 (SA-L2, the ChatGPT review's M2) — at most this many primitives in one `add`. */
export const SUBTREE_PRIMITIVES_MAX = 1024


/** A4/A9 — a finite number in [0, 1]. */
export function isUnitRange(v) {
  return isFiniteNumber(v) && v >= 0 && v <= 1
}
/** A4/A9 — four finite numbers in [0, 1]. */
export function isUnitRangeVec4(v) {
  return Array.isArray(v) && v.length === 4 && v.every(isUnitRange)
}
/** A4/A9 — three finite numbers in [0, 1] (emissiveFactor). */
export function isUnitRangeVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every(isUnitRange)
}
/** A4/A9 — a finite number that is zero or more. */
export function isNonNegativeFinite(v) {
  return isFiniteNumber(v) && v >= 0
}
/** A3 — a number finite as a Float32 (`1e39` is a finite double, refused). */
export function isFloat32(v) {
  return typeof v === 'number' && Number.isFinite(Math.fround(v))
}

/** richer-add R1 — the accessor semantics a world `add` carries (RA-L2 (c)). */
export const ATTRIBUTE_KEYS = Object.freeze(['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1', 'COLOR_0'])
/** richer-add R1/R2 — the material keys a world `add` carries; an avatar only `pbrMetallicRoughness`. */
export const MATERIAL_KEYS = Object.freeze(['name', 'extras', 'pbrMetallicRoughness', 'emissiveFactor', 'alphaMode', 'alphaCutoff', 'doubleSided'])
/** richer-add R1 — the three alpha modes. */
export const ALPHA_MODES = Object.freeze(['OPAQUE', 'MASK', 'BLEND'])
/** richer-add R1 — a material name is at most 256 characters. */
export const MATERIAL_NAME_MAX = 256
/** richer-add R1 — a mesh, primitive or material `extras` carries at most 16 KiB of UTF-8. */
export const PART_EXTRAS_BYTES_MAX = 16 * 1024

/** The richer-add fields (R1) an avatar may never carry (R2). */
const RICHER_ATTRIBUTES = new Set(['TEXCOORD_0', 'TEXCOORD_1', 'COLOR_0'])
const RICHER_MATERIAL_KEYS = new Set(['name', 'extras', 'emissiveFactor', 'alphaMode', 'alphaCutoff', 'doubleSided'])
const PBR_KEYS = new Set(['baseColorFactor', 'metallicFactor', 'roughnessFactor'])

/** A1 — the shared reason codes and their plain text. */
export const ADD_REASONS = Object.freeze({
  'node-type':         'the node must be an object',
  'extensions':        'extensions must be empty or absent',
  'extras-type':       'extras must be an object',
  'extras-size':       `extras other than atrium must be at most ${NODE_EXTRAS_BYTES_MAX} bytes`,
  'avatar-extras':     'an avatar extras must have at most displayName and atrium',
  'avatar-fields':     'an avatar carries only POSITION, NORMAL, indices and the three material factors',
  'mesh-keys':         'mesh must have only a name, extras and primitives',
  'mesh-name':         `mesh name must be a string of at most ${MESH_NAME_MAX} characters`,
  'primitives-count':  `mesh must have 1 to ${PRIMITIVE_MAX} primitives`,
  'primitive-keys':    'each primitive must have only attributes, indices, material and extras',
  'part-extras':       `mesh, primitive and material extras must be objects of at most ${PART_EXTRAS_BYTES_MAX} bytes, with no atrium key and only finite numbers`,
  'attribute-keys':    'attributes must have POSITION and, optionally, NORMAL, TEXCOORD_0, TEXCOORD_1 (only with TEXCOORD_0) and COLOR_0',
  'position-length':   `POSITION must be an array of at least 9 numbers, a multiple of 3, and at most ${3 * VERTEX_MAX}`,
  'position-value':    'every POSITION value must be a number finite as a Float32',
  'normal-length':     'NORMAL must be an array of the same length as POSITION',
  'normal-value':      'every NORMAL value must be a number finite as a Float32',
  'texcoord-length':   'TEXCOORD_0 and TEXCOORD_1 must be arrays of 2 numbers per vertex',
  'texcoord-value':    'every TEXCOORD value must be a number finite as a Float32',
  'color-length':      'COLOR_0 must be an array of 3 or 4 numbers per vertex',
  'color-value':       'every COLOR_0 value must be a finite number within 0 to 1',
  'indices-length':    'indices must be an array of at least 3 integers, its length a multiple of 3',
  'indices-value':     'every index must be an integer within the vertex count',
  'material-keys':     'material must have only name, extras, pbrMetallicRoughness (with the three factors), emissiveFactor, alphaMode, alphaCutoff and doubleSided',
  'material-name':     `material name must be a string of at most ${MATERIAL_NAME_MAX} characters`,
  'material-value':    'material values must be finite, colours and factors within 0 to 1, alphaMode OPAQUE, MASK or BLEND, alphaCutoff 0 or more and only with MASK, and doubleSided a boolean',
  'avatar-primitives': `an avatar mesh must have exactly ${AVATAR_PRIMITIVES} primitive`,
  'avatar-vertices':   `an avatar primitive must have at most ${AVATAR_VERTEX_MAX} vertices`,
  'avatar-indices':    `an avatar mesh must have at most ${AVATAR_INDEX_MAX} indices`,
  // subtree-add T1, T12
  'avatar-children':     'an avatar carries no children',
  'children-count':      `children must be a non-empty array, and a tree at most ${SUBTREE_NODES_MAX} nodes, the root included`,
  'children-depth':      `no member of a tree may be more than ${SUBTREE_DEPTH_MAX} generations below its root`,
  'children-primitives': `a tree may carry at most ${SUBTREE_PRIMITIVES_MAX} primitives in all`,
  'children-names':      'every member of a tree needs a name of the form a new name takes, and no two members may share one',
  'children-ids':        'no two members of a tree may carry the same object id',
  'material-ref':        'a material reference must be { ref: n }, naming a material given earlier in the same message',
})

/** The plain text for an `add`-rule reason code. */
export function addReasonText(reason) {
  return ADD_REASONS[reason] ?? 'the node is invalid'
}

function addDeny(reason) {
  return { code: reason, message: addReasonText(reason) }
}

/** `{...}` with no keys (a non-object is not "extensions"). */
function isEmptyExtensions(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.keys(v).length === 0
}

const ADD_ENCODER = new TextEncoder()

/** UTF-8 byte length of a JSON-serialized value; `Infinity` when unserializable. */
function jsonBytes(value) {
  let json
  try { json = JSON.stringify(value) } catch { return Infinity }
  if (json === undefined) return Infinity
  return ADD_ENCODER.encode(json).length
}

/** A2/A5 — the avatar extras rule. Returns a reason code, or null. */
function avatarExtrasProblem(extras) {
  if (extras === undefined) return null
  if (!isPlainObject(extras)) return 'avatar-extras'
  for (const key of Object.keys(extras)) {
    if (key !== 'displayName' && key !== 'atrium') return 'avatar-extras'
  }
  if (extras.displayName !== undefined) {
    if (typeof extras.displayName !== 'string' || extras.displayName.length > NAME_MAX) return 'avatar-extras'
  }
  // `extras.atrium` is left to K4 (it allows exactly `{ ephemeral: true }`).
  return null
}

/** A2 — the world-add extras-byte rule. Returns a reason code, or null. */
function worldExtrasProblem(extras) {
  if (extras === undefined) return null
  // Round 2 R3: fail closed on its own, without relying on the schema.
  if (!isPlainObject(extras)) return 'extras-type'
  // Round 2 R1: a prototype-less copy, so an own `__proto__` key is measured
  // like any other (an assignment into `{}` would set the prototype instead).
  const rest = Object.create(null)
  for (const key of Object.keys(extras)) {
    if (key === 'atrium') continue
    rest[key] = extras[key]
  }
  if (Object.keys(rest).length === 0) return null
  return jsonBytes(rest) > NODE_EXTRAS_BYTES_MAX ? 'extras-size' : null
}

/**
 * richer-add R1 — every number in a JSON value is finite. Iterative, so a deep
 * value can't exhaust the stack; only own enumerable keys are read.
 */
function allNumbersFinite(value) {
  const stack = [value]
  while (stack.length > 0) {
    const v = stack.pop()
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return false
    } else if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) stack.push(v[i])
    } else if (v !== null && typeof v === 'object') {
      for (const key of Object.keys(v)) stack.push(v[key])
    }
  }
  return true
}

/**
 * richer-add R1 — a mesh, primitive or material `extras`: a plain object, no
 * `atrium` key (Atrium's data lives on the node), at most 16 KiB of UTF-8, and
 * every number finite (a wire `1e999` is `Infinity`, held live and saved as
 * `null`). The size is measured before the walk.
 */
function partExtrasProblem(extras) {
  if (extras === undefined) return null
  if (!isPlainObject(extras)) return 'part-extras'
  if (Object.hasOwn(extras, 'atrium')) return 'part-extras'
  if (jsonBytes(extras) > PART_EXTRAS_BYTES_MAX) return 'part-extras'
  if (!allNumbersFinite(extras)) return 'part-extras'
  return null
}

/**
 * A4/R1/R2 — the material's key sets (shape). An avatar's material keeps
 * add-check's set: any richer-add key is `avatar-fields`.
 */
function materialShapeProblem(material, { avatar }) {
  if (material === undefined) return null
  if (!isPlainObject(material)) return 'material-keys'
  // subtree-add T12 — `{ ref: n }`, exactly. `ref` counts as a richer field, so
  // an avatar's is `avatar-fields` (R2), before any other key is looked at.
  if (Object.hasOwn(material, 'ref')) {
    if (avatar) return 'avatar-fields'
    const keys = Object.keys(material)
    if (keys.length !== 1 || !Number.isInteger(material.ref) || material.ref < 0) return 'material-ref'
    return null
  }
  for (const key of Object.keys(material)) {
    if (key === 'pbrMetallicRoughness') continue
    if (RICHER_MATERIAL_KEYS.has(key)) {
      if (avatar) return 'avatar-fields'
      continue
    }
    return 'material-keys'
  }
  const pbr = material.pbrMetallicRoughness
  if (pbr === undefined) return null
  if (!isPlainObject(pbr)) return 'material-keys'
  for (const key of Object.keys(pbr)) {
    if (!PBR_KEYS.has(key)) return 'material-keys'
  }
  return null
}

/**
 * A4/A9/R1 — the material's scalar values. Cheap (no array element of the
 * geometry is read), so it runs in the shape phase, as add-check's did; the
 * material's `extras` is walked in the values phase.
 */
function materialValuesProblem(material) {
  if (material === undefined) return null
  // subtree-add T12 — a reference's material was checked where it was given.
  if (isMaterialRef(material)) return null
  const pbr = material.pbrMetallicRoughness
  if (pbr !== undefined) {
    if (pbr.baseColorFactor !== undefined && !isUnitRangeVec4(pbr.baseColorFactor)) return 'material-value'
    if (pbr.metallicFactor !== undefined && !isUnitRange(pbr.metallicFactor)) return 'material-value'
    if (pbr.roughnessFactor !== undefined && !isUnitRange(pbr.roughnessFactor)) return 'material-value'
  }
  if (material.name !== undefined) {
    if (typeof material.name !== 'string' || material.name.length > MATERIAL_NAME_MAX) return 'material-name'
  }
  if (material.emissiveFactor !== undefined && !isUnitRangeVec3(material.emissiveFactor)) return 'material-value'
  if (material.alphaMode !== undefined && !ALPHA_MODES.includes(material.alphaMode)) return 'material-value'
  if (material.alphaCutoff !== undefined) {
    // §2.4 — a save keeps the cutoff only with MASK, so anywhere else it would be dropped.
    if (!isNonNegativeFinite(material.alphaCutoff) || material.alphaMode !== 'MASK') return 'material-value'
  }
  if (material.doubleSided !== undefined && typeof material.doubleSided !== 'boolean') return 'material-value'
  return null
}

/**
 * A3/A5/R1/R2 — one primitive's shape: its key sets, every array's length, the
 * avatar budget and its material's keys. Reads no array element (round 2 R4:
 * every primitive's shape is checked before any primitive's values).
 */
function primitiveShapeProblem(prim, { avatar }) {
  if (!isPlainObject(prim)) return 'primitive-keys'
  for (const key of Object.keys(prim)) {
    if (key === 'attributes' || key === 'indices' || key === 'material') continue
    if (key === 'extras') {
      if (avatar) return 'avatar-fields'
      continue
    }
    return 'primitive-keys'
  }
  const attributes = prim.attributes
  if (!isPlainObject(attributes) || !Object.hasOwn(attributes, 'POSITION')) return 'attribute-keys'
  for (const key of Object.keys(attributes)) {
    if (key === 'POSITION' || key === 'NORMAL') continue
    if (RICHER_ATTRIBUTES.has(key)) {
      if (avatar) return 'avatar-fields'
      continue
    }
    return 'attribute-keys'
  }
  // glTF — indexed semantics start at 0 and are consecutive.
  if (Object.hasOwn(attributes, 'TEXCOORD_1') && !Object.hasOwn(attributes, 'TEXCOORD_0')) return 'attribute-keys'
  const position = attributes.POSITION
  if (!Array.isArray(position) || position.length < 9 ||
      position.length % 3 !== 0 || position.length > 3 * VERTEX_MAX) return 'position-length'
  const normal = attributes.NORMAL
  if (normal !== undefined && (!Array.isArray(normal) || normal.length !== position.length)) {
    return 'normal-length'
  }
  const vertexCount = position.length / 3
  for (const key of ['TEXCOORD_0', 'TEXCOORD_1']) {
    const uv = attributes[key]
    if (uv !== undefined && (!Array.isArray(uv) || uv.length !== 2 * vertexCount)) return 'texcoord-length'
  }
  const color = attributes.COLOR_0
  if (color !== undefined && (!Array.isArray(color) ||
      (color.length !== 3 * vertexCount && color.length !== 4 * vertexCount))) return 'color-length'
  // A5 — the avatar vertex budget, from the length.
  if (avatar && vertexCount > AVATAR_VERTEX_MAX) return 'avatar-vertices'
  const indices = prim.indices
  if (indices !== undefined) {
    if (!Array.isArray(indices) || indices.length < 3 || indices.length % 3 !== 0) return 'indices-length'
    // A5 — the avatar index budget, from the length.
    if (avatar && indices.length > AVATAR_INDEX_MAX) return 'avatar-indices'
  } else {
    // Without indices the vertex count must itself be a multiple of 3.
    if (vertexCount % 3 !== 0) return 'indices-length'
  }
  return materialShapeProblem(prim.material, { avatar }) ?? materialValuesProblem(prim.material)
}

/** A3/R1 — one primitive's values, after every primitive's shape has passed. */
function primitiveValuesProblem(prim) {
  const attributes = prim.attributes
  const { POSITION: position, NORMAL: normal } = attributes
  for (let i = 0; i < position.length; i++) if (!isFloat32(position[i])) return 'position-value'
  if (normal !== undefined) {
    for (let i = 0; i < normal.length; i++) if (!isFloat32(normal[i])) return 'normal-value'
  }
  for (const key of ['TEXCOORD_0', 'TEXCOORD_1']) {
    const uv = attributes[key]
    if (uv === undefined) continue
    for (let i = 0; i < uv.length; i++) if (!isFloat32(uv[i])) return 'texcoord-value'
  }
  const color = attributes.COLOR_0
  if (color !== undefined) {
    for (let i = 0; i < color.length; i++) if (!isUnitRange(color[i])) return 'color-value'
  }
  const indices = prim.indices
  if (indices !== undefined) {
    const vertexCount = position.length / 3
    for (let k = 0; k < indices.length; k++) {
      const i = indices[k]
      if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= vertexCount) return 'indices-value'
    }
  }
  // R1 — the `extras` walks, last: they are the only unbounded-depth reads.
  return partExtrasProblem(prim.material?.extras) ?? partExtrasProblem(prim.extras)
}

/** A3/A5/R1/R2 — the mesh rule. Returns a reason code, or null. */
function meshAddProblem(mesh, { avatar }) {
  if (!isPlainObject(mesh)) return 'mesh-keys'
  for (const key of Object.keys(mesh)) {
    if (key === 'name' || key === 'primitives') continue
    if (key === 'extras') {
      if (avatar) return 'avatar-fields'
      continue
    }
    return 'mesh-keys'
  }
  if (mesh.name !== undefined) {
    if (typeof mesh.name !== 'string' || mesh.name.length > MESH_NAME_MAX) return 'mesh-name'
  }
  const primitives = mesh.primitives
  if (!Array.isArray(primitives)) return 'primitives-count'
  // A5 — the avatar budget first: exactly one primitive, from the length alone.
  if (avatar) {
    if (primitives.length !== AVATAR_PRIMITIVES) return 'avatar-primitives'
  } else {
    if (primitives.length < 1 || primitives.length > PRIMITIVE_MAX) return 'primitives-count'
  }
  // Round 2 R4: every primitive's shape first, then any primitive's values.
  for (const prim of primitives) {
    const problem = primitiveShapeProblem(prim, { avatar })
    if (problem) return problem
  }
  for (const prim of primitives) {
    const problem = primitiveValuesProblem(prim)
    if (problem) return problem
  }
  return partExtrasProblem(mesh.extras)
}

// ---------------------------------------------------------------------------
// subtree-add T1, T12 — the tree rule (PREBRIEF-subtree-add.md FINAL Rev 2)
//
// An `add` may carry `children`: nodes of the same form, nested. "Message
// order" is depth-first PRE-ORDER (a member, then each of its children's
// subtrees in array order), walked with an explicit stack that pushes children
// in reverse. The same order numbers a message's materials (T12): each inline
// material takes the next number from 0; a primitive's `{ ref: n }` reuses the
// n-th, which must already have been given. `ingestNode` (packages/som) and
// Duplicate's builder walk the same way; the vectors pin all three.
// ---------------------------------------------------------------------------

/** The D3 name form (SOMDocument.checkNewName, less "in use": that is the world's). */
export function nodeNameFormOk(name) {
  return typeof name === 'string' && name.length >= 1 && name.length <= NAME_MAX &&
    name !== '__document__' && !name.endsWith('.camera') && !name.endsWith('.light') &&
    !name.includes('/')
}

/**
 * Every member of a node, the node first, in message order (pre-order). Pure;
 * reads only `children`. A non-array `children` contributes nothing.
 *
 * @param {object} node
 * @returns {Array<{ node: object, generation: number }>}
 */
export function membersInMessageOrder(node) {
  const out = []
  const stack = [{ node, generation: 0 }]
  while (stack.length > 0) {
    const entry = stack.pop()
    out.push(entry)
    const children = isPlainObject(entry.node) ? entry.node.children : undefined
    if (Array.isArray(children)) {
      for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], generation: entry.generation + 1 })
    }
  }
  return out
}

/**
 * T1 — the tree's shape, the cheap first pass: the member count, the depth and
 * the primitive budget (stopping at the first bound passed), each member an
 * object, `children` a non-empty array, and, for a tree, every member's name
 * in the D3 form and names and object ids unique within it. Reads no mesh
 * array but `primitives`' length, and no world state. Returns a reason code,
 * or null. A node without `children` is today's single node, and nothing here
 * changes for it (its own mesh keeps A3's 64-primitive cap).
 */
export function subtreeShapeProblem(node, { avatar = false } = {}) {
  if (!isPlainObject(node)) return 'node-type'
  const tree = Object.hasOwn(node, 'children')
  if (tree && avatar) return 'avatar-children'
  const names = new Set()
  const ids = new Set()
  let members = 0
  let primitives = 0
  const stack = [{ node, generation: 0 }]
  while (stack.length > 0) {
    const { node: member, generation } = stack.pop()
    if (!isPlainObject(member)) return 'node-type'
    members += 1
    if (members > SUBTREE_NODES_MAX) return 'children-count'
    if (generation > SUBTREE_DEPTH_MAX) return 'children-depth'
    const prims = isPlainObject(member.mesh) ? member.mesh.primitives : undefined
    if (tree && Array.isArray(prims)) {
      primitives += prims.length
      if (primitives > SUBTREE_PRIMITIVES_MAX) return 'children-primitives'
    }
    if (tree) {
      if (!nodeNameFormOk(member.name) || names.has(member.name)) return 'children-names'
      names.add(member.name)
      const atrium = isPlainObject(member.extras) ? member.extras.atrium : undefined
      if (isPlainObject(atrium) && Object.hasOwn(atrium, 'objectId')) {
        if (ids.has(atrium.objectId)) return 'children-ids'
        ids.add(atrium.objectId)
      }
    }
    if (Object.hasOwn(member, 'children')) {
      const children = member.children
      if (!Array.isArray(children) || children.length === 0) return 'children-count'
      for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], generation: generation + 1 })
    }
  }
  return null
}

/** T12 — a primitive's material is a `{ ref }` (by its key, not its validity). */
export function isMaterialRef(material) {
  return isPlainObject(material) && Object.hasOwn(material, 'ref')
}

/**
 * T12 — every `{ ref: n }` names a material given earlier in the message.
 * One pass over the whole message, in message order, with a counter. Run
 * once on the root, never per member (a per-member pass would refuse every
 * reference into another member).
 */
function materialRefsProblem(node) {
  let given = 0
  for (const { node: member } of membersInMessageOrder(node)) {
    const prims = isPlainObject(member.mesh) ? member.mesh.primitives : undefined
    if (!Array.isArray(prims)) continue
    for (const prim of prims) {
      const material = isPlainObject(prim) ? prim.material : undefined
      if (material === undefined) continue
      if (isMaterialRef(material)) {
        if (material.ref >= given) return 'material-ref'
      } else {
        given += 1
      }
    }
  }
  return null
}

/** A2/A3/A5 — one node's own fields: its extensions, extras and mesh. */
function nodeOwnProblem(node, { avatar }) {
  // A2 — `extensions`, when present, must be an empty object.
  if (node.extensions !== undefined && !isEmptyExtensions(node.extensions)) return 'extensions'
  // A2/A5 — `extras`.
  const extrasProblem = avatar ? avatarExtrasProblem(node.extras) : worldExtrasProblem(node.extras)
  if (extrasProblem) return extrasProblem
  // A3/A4/A5/R1/R2 — the mesh, when present.
  if (node.mesh !== undefined) return meshAddProblem(node.mesh, { avatar })
  return null
}

/**
 * subtree-add T2 step 0 (the ChatGPT review's M1) — the server's count BEFORE
 * Ajv: for an `add` whose `node` has a `children` key, an iterative walk that
 * stops at the 257th member, the 9th generation or the 1,025th primitive, and
 * reads nothing but the `children` and `mesh.primitives` arrays' lengths. It
 * leaves every malformation to Ajv: a non-array `children`, a member that
 * isn't an object, a non-array `primitives` contribute nothing here. Server
 * only (the client's `checkAddNode` has the same bounds, T1).
 *
 * @param {*} msg  the parsed inbound message, before validation
 * @returns {string|null}  a T1 reason code, or null
 */
export function subtreeCountProblem(msg) {
  if (!isPlainObject(msg) || msg.type !== 'add') return null
  const root = msg.node
  if (!isPlainObject(root) || !Object.hasOwn(root, 'children')) return null
  let members = 0
  let primitives = 0
  const stack = [root, 0]
  while (stack.length > 0) {
    const generation = stack.pop()
    const member = stack.pop()
    if (!isPlainObject(member)) continue
    members += 1
    if (members > SUBTREE_NODES_MAX) return 'children-count'
    if (generation > SUBTREE_DEPTH_MAX) return 'children-depth'
    const prims = isPlainObject(member.mesh) ? member.mesh.primitives : undefined
    if (Array.isArray(prims)) {
      primitives += prims.length
      if (primitives > SUBTREE_PRIMITIVES_MAX) return 'children-primitives'
    }
    const children = member.children
    if (Array.isArray(children)) {
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i], generation + 1)
    }
  }
  return null
}

/**
 * A1–A5, richer-add R1–R3 — the `add` node rule. Returns `null` when the node
 * is accepted, or `{ code, message }`. `avatar` selects the avatar budget (A5),
 * the avatar `extras` rule, and add-check's narrower field set (R2).
 *
 * The node's `translation` (A2/K6) and the message's `format` (A2) are NOT
 * checked here: on the server another check owns each.
 *
 * @param {*} node
 * @param {{avatar?: boolean}} [opts]
 * @returns {null | { code: string, message: string }}
 */
export function checkAddNode(node, { avatar = false } = {}) {
  // Round 2 R3: a non-object node is refused here too, not left to the schema.
  if (!isPlainObject(node)) return addDeny('node-type')

  // subtree-add T1 — the tree's shape first (count, depth, primitives, names,
  // ids), before any member's mesh. A single node passes it unchanged.
  const shape = subtreeShapeProblem(node, { avatar })
  if (shape) return addDeny(shape)

  // A2–A5, R1–R2 — every member's own fields, in message order (for a single
  // node: its extensions, then its extras, then its mesh, as before).
  for (const { node: member } of membersInMessageOrder(node)) {
    const problem = nodeOwnProblem(member, { avatar })
    if (problem) return addDeny(problem)
  }

  // T12 — the material references, once over the whole message.
  const refs = materialRefsProblem(node)
  return refs ? addDeny(refs) : null
}


// ---------------------------------------------------------------------------
// grouping GR2 — the parent change's value
// ---------------------------------------------------------------------------

const PARENT_KEYS = ['parent', 'rotation', 'scale', 'translation']

/**
 * GR2 — `{ parent, translation, rotation, scale }`, exactly those keys:
 * `parent` null or a non-empty name of at most 256 characters, the three
 * vectors with `send`'s own predicates and texts.
 */
export function checkParentValue(value) {
  if (!isPlainObject(value)) return deny(SEND_INVALID, 'parent must be an object { parent, translation, rotation, scale }')
  const keys = Object.keys(value).sort()
  if (keys.length !== PARENT_KEYS.length || keys.some((k, i) => k !== PARENT_KEYS[i])) {
    return deny(SEND_INVALID, 'parent must have exactly the keys parent, translation, rotation and scale')
  }
  const { parent, translation, rotation, scale } = value
  if (parent !== null && !(typeof parent === 'string' && parent.length > 0 && parent.length <= NAME_MAX)) {
    return deny(SEND_INVALID, `parent.parent must be null or a non-empty name of at most ${NAME_MAX} characters`)
  }
  if (!isVec3(translation)) return deny(SEND_INVALID, 'translation must be 3 finite numbers')
  if (!isVec4(rotation)) return deny(SEND_INVALID, 'rotation must be 4 finite numbers')
  if (!isUnitQuaternion(rotation)) return deny(SEND_INVALID, 'rotation must be a unit quaternion')
  if (!isVec3(scale)) return deny(SEND_INVALID, 'scale must be 3 finite numbers')
  if (!isNonZeroScale(scale)) return deny(SEND_INVALID, 'scale components must be non-zero')
  return allow()
}

// ---------------------------------------------------------------------------
// grouping GR4 — the bounds on a live tree (SA-L2 against created content).
//
// TWO COPIES: this one and `packages/client/src/add-spec.js`'s, which the
// panel uses to ask first. `packages/server/test/grouping-counts.test.js`
// holds them to the same answers on the same trees. Both work on SOM nodes
// through their public getters only (`parent`, `children`, `mesh`, `extras`).
// ---------------------------------------------------------------------------

const ownSource = (n) => {
  const a = n?.extras?.atrium
  return a !== null && typeof a === 'object' && a.source != null
}

/** The top-level ancestor of `node` (itself at the top level). */
export function topLevelOf(node) {
  let n = node
  while (n.parent) n = n.parent
  return n
}

/** Generations from `top` down to `node` (0 when they are the same). */
export function generationBelow(top, node) {
  let g = 0
  for (let n = node; n && n !== top; n = n.parent) g += 1
  return g
}

/**
 * GR4 — the nodes (the root included), the deepest generation below `root`
 * (the root is 0) and the primitives of a live tree. A `source` container
 * counts as one node and nothing under it is counted (review S7: the server
 * holds a container's loaded nodes in file worlds only, the client always).
 * `exclude` leaves one subtree out (a move inside one tree is not counted
 * twice).
 */
export function treeCounts(root, exclude = null) {
  let nodes = 0, depth = 0, primitives = 0
  const stack = [[root, 0]]
  while (stack.length > 0) {
    const [n, g] = stack.pop()
    if (n === exclude) continue
    nodes += 1
    if (g > depth) depth = g
    const prims = n.mesh?.primitives
    if (Array.isArray(prims)) primitives += prims.length
    if (ownSource(n)) continue
    for (const c of n.children) stack.push([c, g + 1])
  }
  return { nodes, depth, primitives }
}

const BOUND_OF = { nodes: SUBTREE_NODES_MAX, depth: SUBTREE_DEPTH_MAX, primitives: SUBTREE_PRIMITIVES_MAX }

/**
 * GR4 — the destination's top-level tree before and after `node` moves under
 * `parent`, or null for a move to the top level (never refused by size).
 * `sub` stands in for the moved tree's counts (an `add`'s descriptor).
 */
export function moveCounts(node, parent, sub = null) {
  if (!parent) return null
  const top = topLevelOf(parent)
  const before = treeCounts(top)
  const inside = node ? topLevelOf(node) === top : false
  const base = inside ? treeCounts(top, node) : before
  const moved = sub ?? treeCounts(node)
  const g = generationBelow(top, parent)
  return {
    before,
    after: {
      nodes: base.nodes + moved.nodes,
      depth: Math.max(base.depth, g + 1 + moved.depth),
      primitives: base.primitives + moved.primitives,
    },
  }
}

/**
 * GR4 (GR-L5 (a)) — the count a change would take past its bound that it is
 * not already past, or null. A tree already over a count may grow.
 */
export function treeBoundsProblem(counts) {
  if (!counts) return null
  for (const k of ['nodes', 'depth', 'primitives']) {
    if (counts.after[k] > BOUND_OF[k] && !(counts.before[k] > BOUND_OF[k])) return k
  }
  return null
}

/** GR4's refusal text. */
export const TREE_BOUNDS_MESSAGE = 'the group would be too large to copy'

/**
 * GR4 — an `add` descriptor's own counts, in `treeCounts`' terms (the root is
 * generation 0). Server only: the `add` case runs GR4 when `parent` is given.
 */
export function descriptorCounts(desc) {
  let nodes = 0, depth = 0, primitives = 0
  const stack = [[desc, 0]]
  while (stack.length > 0) {
    const [d, g] = stack.pop()
    if (!isPlainObject(d)) continue
    nodes += 1
    if (g > depth) depth = g
    const prims = isPlainObject(d.mesh) ? d.mesh.primitives : undefined
    if (Array.isArray(prims)) primitives += prims.length
    if (Array.isArray(d.children)) for (const c of d.children) stack.push([c, g + 1])
  }
  return { nodes, depth, primitives }
}

// ---------------------------------------------------------------------------
// grouping GR3 — the parent checks that walk the tree
// ---------------------------------------------------------------------------

/** GR3 step 2 (review S7) — `node` carries, or is under a node that carries, an own `source`. */
export function inSourceContainer(node) {
  for (let n = node; n; n = n.parent) if (ownSource(n)) return true
  return false
}

const carriesBehavior = (n) => {
  const a = n?.extras?.atrium
  return a !== null && typeof a === 'object' && a.behavior != null
}

/**
 * GR3 step 6 (GR-L10 (a)) — would moving `node` under `parent` change which
 * behaviours may write it? A behaviour may write its own node and that node's
 * descendants, so the behaviour-carrying ANCESTORS of `node` (not `node`
 * itself, and not its subtree, which move along) must be the same set before
 * and after. "Behaviour-carrying": has the leaf, enabled or not.
 */
export function behaviorAncestorsChange(node, parent) {
  const before = new Set()
  for (let n = node.parent; n; n = n.parent) if (carriesBehavior(n)) before.add(n)
  const after = new Set()
  for (let n = parent; n; n = n.parent) if (carriesBehavior(n)) after.add(n)
  if (before.size !== after.size) return true
  for (const n of before) if (!after.has(n)) return true
  return false
}
