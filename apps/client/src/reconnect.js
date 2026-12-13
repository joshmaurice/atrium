// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * reconnect.js — back into the same world after a drop you didn't ask for
 * (devtasks/PREBRIEF-reconnect.md, RC1–RC6; decided 2026-12-13).
 *
 * No page here: the clock, the page's state, the connect path, the probe and
 * the tab's storage all come in as functions, so every rule is tested with
 * fakes (RC6). `app.js` only wires it.
 *
 * - RC1 A drop (not `disconnect()`, not the server's 1008) starts reconnecting
 *   to the world you were in, through the page's one connect path.
 * - RC2 Tries wait 1, 2, 4, 8, 15, then 30 s, only while the page is in view
 *   and online, and stop after 2 minutes of waiting (then the Reconnect
 *   button). The page coming back into view, the network coming back, or a
 *   wake from sleep starts the tries afresh. A server's refusal stops them.
 * - RC3 When the page comes back into view, comes online or wakes while it
 *   believes it is connected, it probes; no answer in 5 s is a drop, and the
 *   reconnect replaces the dead connection.
 * - RC5a The tab remembers the world it is in, and where you stood, for as
 *   long as the tab is open; a deliberate disconnect forgets it.
 */

/** RC2 — the waits before each try, in ms; the last repeats. */
export const RECONNECT_WAITS_MS = Object.freeze([1000, 2000, 4000, 8000, 15000, 30000])
/** RC2 — tries stop once this much waiting (in view) has been spent. */
export const RECONNECT_GIVE_UP_MS = 120_000
/** RC3 — a probe with no answer in this long is a dead connection. */
export const PROBE_TIMEOUT_MS = 5000
/** A wake: the page's tick came this much later than it should have. */
export const WAKE_GAP_MS = 10_000
/** How often the page calls `tick()`. */
export const TICK_MS = 2000
/** RC5a — the remembered pose is written at most this often (each tick, in practice). */
export const POSE_SAVE_MS = 1000
/** RC5a — the tab's storage key (sessionStorage: this tab only). */
export const RECONNECT_STORAGE_KEY = 'atrium.reconnect'

/**
 * RC-L2 — what a `disconnected` means.
 * @param {{ reason?: string, code?: number }} info
 * @returns {'deliberate'|'refused'|'drop'}
 */
export function classifyDrop(info = {}) {
  if (info.reason === 'client') return 'deliberate'   // Disconnect, Go home, a world deleted, a file opened, a sign-out answered first
  if (info.code === 1008) return 'refused'            // signed out elsewhere, evicted
  return 'drop'                                        // the keepalive, a restart, the network, sleep, a connect timeout
}

/**
 * RC-L2 — the server's answers that end the tries (the fresh check's N-7: the
 * server's own codes only; a socket error's code, such as ECONNREFUSED, is a
 * network failure and is tried again).
 */
export const REFUSAL_CODES = Object.freeze([
  'WORLD_FULL', 'WORLD_UNAVAILABLE', 'WORLD_NOW_PRIVATE', 'WORLD_UNREADABLE', 'SIGNED_OUT', 'PERMISSION_DENIED',
])

/** RC-L2 — a failed connect that carries one of the server's refusals. */
export function isRefusal(err) {
  return typeof err?.code === 'string' && REFUSAL_CODES.includes(err.code)
}

/**
 * A `sessionStorage`-backed store for the remembered world, or a no-op when
 * the page has none (or it throws, as in some private modes).
 * @param {Storage|null|undefined} storage
 */
export function tabMemory(storage) {
  const safe = (fn, fallback) => { try { return fn() } catch { return fallback } }
  return {
    get: () => safe(() => {
      const v = JSON.parse(storage?.getItem(RECONNECT_STORAGE_KEY) ?? 'null')
      return v && typeof v.url === 'string' && v.url ? v : null
    }, null),
    set: (v) => safe(() => storage?.setItem(RECONNECT_STORAGE_KEY, JSON.stringify(v)), undefined),
    clear: () => safe(() => storage?.removeItem(RECONNECT_STORAGE_KEY), undefined),
  }
}

/**
 * @param {object} d
 * @param {() => number} d.now  wall-clock ms (Date.now: it counts a laptop's sleep, the fresh check's S-3)
 * @param {() => number} [d.random]  0–1, for the waits' spread (the fresh check's N-1)
 * @param {(fn: Function, ms: number) => any} d.setTimer
 * @param {(t: any) => void} d.clearTimer
 * @param {() => boolean} d.isVisible
 * @param {() => boolean} d.isOnline
 * @param {() => boolean} d.isConnected
 * @param {(url: string, try: { isCurrent: () => boolean }) => Promise<{status: string}>} d.connect
 *   the page's connect path; rejects on failure. `isCurrent` says whether the
 *   try is still wanted (asked again after the sign-in check, the fresh check's S-1).
 * @param {(ms: number) => Promise<boolean|null>} d.probe  true alive, false dead, null replaced or unknown
 * @param {{ get: () => any, set: (v: any) => void, clear: () => void }} d.memory
 * @param {(status: 'idle'|'reconnecting'|'gave-up', info?: object) => void} [d.onStatus]
 */
export function createReconnector(d) {
  const onStatus = d.onStatus ?? (() => {})
  const random = d.random ?? Math.random
  let url = d.memory.get()?.url ?? null
  let pose = d.memory.get()?.pose ?? null
  let ready = false          // a session at `url` is (or was, until a drop) ready
  let state = 'idle'         // idle | waiting | trying | paused | gave-up
  let timer = null
  let attempt = 0
  let spent = 0              // RC2 — waiting spent in view, toward the give-up
  let gen = 0                // a newer start makes an older try's answer stale
  let probing = false
  let lastTick = d.now()
  let lastPoseSave = -Infinity
  let refused = false        // gave up on a server's refusal: only the button tries again (N-2)

  function setState(s, info) {
    state = s
    onStatus(s === 'waiting' || s === 'trying' || s === 'paused' ? 'reconnecting' : s, info)
  }
  function cancel() {
    if (timer !== null) { d.clearTimer(timer); timer = null }
  }
  function remember() {
    if (url) d.memory.set(pose ? { url, pose } : { url })
  }

  /** RC2 — the next try, if the page is in view and online; else wait for that. */
  function schedule() {
    cancel()
    if (!d.isVisible() || !d.isOnline()) { setState('paused'); return }
    if (spent >= RECONNECT_GIVE_UP_MS) { setState('gave-up', { why: 'tries' }); return }
    const step = RECONNECT_WAITS_MS[Math.min(attempt, RECONNECT_WAITS_MS.length - 1)]
    // N-1 — spread over half to all of the step, so pages dropped together
    // by a deploy don't all come back at the same moment
    const wait = Math.round(step * (0.5 + 0.5 * random()))
    setState('waiting', { wait })
    timer = d.setTimer(() => { timer = null; spent += step; tryNow() }, wait)
  }

  function tryNow() {
    cancel()
    if (!url) { setState('idle'); return }
    const mine = ++gen
    refused = false
    setState('trying', { attempt })
    let p
    try { p = Promise.resolve(d.connect(url, { isCurrent: () => mine === gen })) } catch (err) { p = Promise.reject(err) }
    p.then((outcome) => {
      if (mine !== gen) return
      // 'ready' (connected() follows from the page), 'superseded' (another
      // connect took over), 'auth-changed' (the sign-in handling takes over)
      if (outcome?.status !== 'ready') { cancel(); setState('idle') }
    }, (err) => {
      if (mine !== gen) return
      if (isRefusal(err)) {
        refused = true
        setState('gave-up', { why: 'refused', code: err.code, message: err.message })
        return
      }
      attempt += 1
      schedule()
    })
  }

  /** A fresh reason to try (back in view, online, awake, the button): from the start. */
  function restart() {
    attempt = 0
    spent = 0
    gen += 1
    tryNow()
  }

  /**
   * RC3 — the connection looks open: is it? If not, reconnect over it. Only a
   * plain false acts, and only if nothing has connected since the probe went
   * out (the fresh check's M-1: a late "no" from a replaced connection).
   */
  function check() {
    if (probing || !d.isConnected()) return
    probing = true
    const asked = gen
    Promise.resolve(d.probe(PROBE_TIMEOUT_MS)).then((alive) => {
      probing = false
      if (alive !== false || asked !== gen || !d.isConnected() || !ready || !url) return
      ready = false
      restart()
    }, () => { probing = false })
  }

  /**
   * The page came back: into view, online, or awake. A connection that looks
   * open is checked even hidden; tries start only in view and online (the
   * fresh check's S-2), and not after a refusal (N-2: only the button then).
   */
  function cameBack() {
    if (d.isConnected()) { if (ready) check(); return }
    if (!d.isVisible() || !d.isOnline()) return
    if (state === 'paused' || state === 'waiting' || (state === 'gave-up' && !refused)) restart()
  }

  /** Forget the world: a deliberate leave, a sign-out, a server putting you out. */
  function forgetAll() {
    cancel(); gen += 1
    url = null; pose = null; refused = false
    d.memory.clear()
    if (state !== 'idle') setState('idle')
  }

  return {
    get state() { return state },
    get url() { return url },

    /** RC5a — what this tab remembers, for the page's load. */
    remembered() { return d.memory.get() },

    /** A session became ready at `wsUrl` (any connect: yours, a teleport, a reconnect). */
    connected(wsUrl) {
      cancel()
      gen += 1
      if (wsUrl !== url) pose = null
      url = wsUrl
      ready = true
      attempt = 0
      spent = 0
      remember()
      if (state !== 'idle') setState('idle')
    },

    /** The client's `disconnected`. */
    dropped(info = {}) {
      if (!ready) return   // a connect that never got going: its own caller answers it
      ready = false
      const kind = classifyDrop(info)
      // a deliberate leave, or the server putting you out (1008: signed out,
      // evicted), forgets the world (the fresh check's S-4)
      if (kind !== 'drop') { forgetAll(); return }
      attempt = 0
      spent = 0
      schedule()
    },

    /** The page shows / hides. */
    visibility() {
      if (!d.isVisible()) { if (state === 'waiting') { cancel(); setState('paused') }; return }
      cameBack()
    },
    online() { cameBack() },
    offline() { if (state === 'waiting') { cancel(); setState('paused') } },

    /** Every TICK_MS: notices a wake (a long gap). */
    tick() {
      const t = d.now()
      const gap = t - lastTick
      lastTick = t
      if (gap > WAKE_GAP_MS) cameBack()
    },

    /**
     * RC5a — where you stand, kept with the world: at most every POSE_SAVE_MS,
     * or at once with `now` (the page going hidden, when a phone may throw
     * it away).
     */
    savePose(p, { now: force = false } = {}) {
      if (!ready || !url || !p) return
      pose = p
      const t = d.now()
      // the wall clock can be set back: a save "from the future" is no reason to wait
      if (!force && t >= lastPoseSave && t - lastPoseSave < POSE_SAVE_MS) return
      lastPoseSave = t
      remember()
    },

    /** The pose to land at for `wsUrl`, if it is the remembered world. */
    poseFor(wsUrl) { return wsUrl && wsUrl === url ? pose : null },

    /**
     * The client's `connecting`: a connect is starting. Our own try goes on;
     * any other (yours, a teleport, the sign-in handling) ends the tries, and
     * its own ready (or failure) speaks for itself.
     */
    connecting(wsUrl) {
      if (state === 'trying' && wsUrl === url) return
      gen += 1   // M-1 — a probe out on the old connection no longer speaks
      // M-2 — another address: the world we were in is no longer ours to
      // return to, so its failure isn't a drop (the same address, a resync
      // say, stays ours)
      if (wsUrl !== url) ready = false
      cancel()
      if (state !== 'idle') setState('idle')
    },

    /** S-4 — the page signed out here. */
    forget() { forgetAll() },

    /** RC-L5 — the Reconnect button. */
    retryNow() { if (url && !d.isConnected()) restart() },

    /**
     * Stop trying: a connect of your own is starting, a file or world opens,
     * or the Stop button (the fresh check's S-1, N-3). The world stays
     * remembered.
     */
    stop() { cancel(); gen += 1; if (state !== 'idle') setState('idle') },
  }
}

/** RC-L4 — the tab's avatar colour key (sessionStorage). */
export const AVATAR_COLOUR_KEY = 'atrium.avatarColour'

/**
 * RC-L4 — one avatar colour for the tab: every connect (a reconnect, a
 * teleport, a reload of the page) keeps it, instead of a new random one.
 * Sets the remembered colour into `desc` when there is one; otherwise
 * remembers the descriptor's own. Returns `desc`.
 *
 * @param {object} desc  an avatar descriptor (`buildAvatarDescriptor`)
 * @param {Storage|null|undefined} storage
 */
export function keepAvatarColour(desc, storage) {
  const pbr = desc?.mesh?.primitives?.[0]?.material?.pbrMetallicRoughness
  if (!pbr) return desc
  let kept = null
  try { kept = JSON.parse(storage?.getItem(AVATAR_COLOUR_KEY) ?? 'null') } catch { kept = null }
  const valid = Array.isArray(kept) && kept.length === 4 && kept.every((c) => typeof c === 'number' && c >= 0 && c <= 1)
  if (valid) pbr.baseColorFactor = [...kept]
  else { try { storage?.setItem(AVATAR_COLOUR_KEY, JSON.stringify(pbr.baseColorFactor)) } catch { /* no storage: a colour per connect, as before */ } }
  return desc
}
