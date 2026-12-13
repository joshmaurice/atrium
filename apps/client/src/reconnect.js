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
  if (info.reason === 'client') return 'deliberate'   // Disconnect, Go home, a world deleted, sign-out, a file opened
  if (info.code === 1008) return 'refused'            // signed out elsewhere, evicted
  return 'drop'                                        // the keepalive, a restart, the network, sleep, a connect timeout
}

/** RC-L2 — a failed connect that carries a server's answer (WORLD_FULL…) is a refusal; a network failure isn't. */
export function isRefusal(err) {
  return typeof err?.code === 'string' && err.code.length > 0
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
 * @param {() => number} d.now
 * @param {(fn: Function, ms: number) => any} d.setTimer
 * @param {(t: any) => void} d.clearTimer
 * @param {() => boolean} d.isVisible
 * @param {() => boolean} d.isOnline
 * @param {() => boolean} d.isConnected
 * @param {(url: string) => Promise<{status: string}>} d.connect  the page's connect path; rejects on failure
 * @param {(ms: number) => Promise<boolean>} d.probe
 * @param {{ get: () => any, set: (v: any) => void, clear: () => void }} d.memory
 * @param {(status: 'idle'|'reconnecting'|'gave-up', info?: object) => void} [d.onStatus]
 */
export function createReconnector(d) {
  const onStatus = d.onStatus ?? (() => {})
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
    const wait = RECONNECT_WAITS_MS[Math.min(attempt, RECONNECT_WAITS_MS.length - 1)]
    setState('waiting', { wait })
    timer = d.setTimer(() => { timer = null; spent += wait; tryNow() }, wait)
  }

  function tryNow() {
    cancel()
    if (!url) { setState('idle'); return }
    const mine = ++gen
    setState('trying', { attempt })
    let p
    try { p = Promise.resolve(d.connect(url)) } catch (err) { p = Promise.reject(err) }
    p.then((outcome) => {
      if (mine !== gen) return
      // 'ready' (connected() follows from the page), 'superseded' (another
      // connect took over), 'auth-changed' (the sign-in handling takes over)
      if (outcome?.status !== 'ready') { cancel(); setState('idle') }
    }, (err) => {
      if (mine !== gen) return
      if (isRefusal(err)) { setState('gave-up', { why: 'refused', code: err.code }); return }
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

  /** RC3 — the connection looks open: is it? If not, reconnect over it. */
  function check() {
    if (probing || !d.isConnected()) return
    probing = true
    Promise.resolve(d.probe(PROBE_TIMEOUT_MS)).then((alive) => {
      probing = false
      if (alive || !d.isConnected() || !ready || !url) return
      ready = false
      restart()
    }, () => { probing = false })
  }

  /** The page came back: into view, online, or awake. */
  function cameBack() {
    if (d.isConnected()) { if (ready) check(); return }
    if (state === 'paused' || state === 'waiting' || state === 'gave-up') restart()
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
      if (kind === 'deliberate') {
        cancel(); gen += 1
        url = null; pose = null
        d.memory.clear()
        setState('idle')
        return
      }
      if (kind === 'refused') { cancel(); gen += 1; setState('idle'); return }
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
      if (!force && t - lastPoseSave < POSE_SAVE_MS) return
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
      if (state !== 'idle') { cancel(); gen += 1; setState('idle') }
    },

    /** RC-L5 — the Reconnect button. */
    retryNow() { if (url && !d.isConnected()) restart() },

    /** Stop trying (a connect of your own is starting, say). */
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
