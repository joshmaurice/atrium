// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

import { AtriumClient } from '@atrium/client'

// ---------------------------------------------------------------------------
// computeWsUrl — derive a WebSocket URL from page location
//
// Pure function: takes a location-like object with `protocol` and `host`
// properties, returns the appropriate ws:// or wss:// URL. Falls back to
// ws://localhost:3000 for file:// pages or missing host (local file usage).
// ---------------------------------------------------------------------------

const FALLBACK = 'ws://localhost:3000'

/**
 * @param {{ protocol: string, host: string }} location
 * @returns {string}
 */
export function computeWsUrl(location) {
  if (!location || !location.host) {
    return FALLBACK
  }

  const protocol = location.protocol || ''
  const path = location.pathname || ''

  if (protocol === 'https:') {
    return 'wss://' + location.host + path
  }

  if (protocol === 'http:') {
    return 'ws://' + location.host + path
  }

  // file:, blob:, data:, about:, or any other non-http protocol
  return FALLBACK
}

/**
 * Build a world WebSocket URL from a base WS URL, username, and slug.
 *
 * Pure function — extracts the origin from the base URL and appends the
 * canonical world path `/worlds/<username>/<slug>`. Both username and slug
 * are encodeURIComponent-encoded to handle special characters safely.
 * For home worlds, pass slug='home' to get `/worlds/<username>/home`.
 *
 * @param {string|null} baseUrl  — account-server WS base URL, e.g. 'wss://example.com'
 * @param {string|null} username — user's login/display username
 * @param {string|null} slug     — world slug (use 'home' for home world)
 * @returns {string|null} — e.g. 'wss://example.com/worlds/janedoe/my-world' or null
 */
export function buildWorldWsUrl(baseUrl, username, slug) {
  if (!baseUrl || !username || !slug) return null
  try {
    const parsed = new URL(baseUrl)
    const encodedUser = encodeURIComponent(username)
    const encodedSlug = encodeURIComponent(slug)
    return `${parsed.origin}/worlds/${encodedUser}/${encodedSlug}`
  } catch {
    return null
  }
}

/**
 * halos-1 (the operator at DEV, 2026-12-11) — where a signed-out visitor goes
 * when the page loads: the commons, at the root of this page's own server
 * (`wss://host/`, which the server maps to its default world), so nobody has
 * to open Go to and press Connect to be somewhere. `null` — stay put — for a page not served over
 * http(s) (a file:// page has no server of its own) and when the address asks
 * for `?connect=manual` (someone who only wants to look at a file).
 *
 * @param {{ protocol: string, host: string, pathname?: string, search?: string }} location
 * @returns {string|null}
 */
export function guestStartUrl(location) {
  if (!location || !location.host) return null
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return null
  const params = new URLSearchParams(location.search || '')
  if (params.get('connect') === 'manual') return null
  return new URL('/', computeWsUrl(location)).href
}

/**
 * halo-small (Duet's N-1) — a world's address to give to someone: without the
 * name and password a person may have typed into it. Otherwise exactly as it is.
 * @param {string|null|undefined} url
 * @returns {string|null}
 */
export function addressToShare(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    if (!u.username && !u.password) return url
    u.username = u.password = ''
    return u.href
  } catch { return url }
}

/**
 * Convert a WebSocket origin to its HTTP equivalent.
 *
 * Pure function — replaces ws:// with http:// or wss:// with https://
 * on the given origin. Returns null if the input is not parseable.
 * Canonical implementation is AtriumClient.wsOriginToHttpOrigin.
 *
 * @param {string|null} wsOrigin — e.g. 'ws://localhost:3000' or 'wss://example.com'
 * @returns {string|null} — e.g. 'http://localhost:3000' or 'https://example.com'
 */
export function wsOriginToHttpOrigin(wsOrigin) {
  return AtriumClient.wsOriginToHttpOrigin(wsOrigin)
}

/**
 * Reduce a WebSocket URL to scheme + host (includes port; IPv6 kept bracketed).
 * Returns null for unparseable inputs.
 */
export function reduceWsUrlToOrigin(urlStr) {
  try {
    const parsed = new URL(urlStr)
    return `${parsed.protocol}//${parsed.host}`
  } catch {
    return null
  }
}

/**
 * Map an http(s) origin to its ws(s) equivalent.
 * Accepts URL strings of any scheme; returns null for unparseable input.
 */
export function httpOriginToWsOrigin(urlStr) {
  try {
    const parsed = new URL(urlStr)
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : parsed.protocol === 'http:' ? 'ws:' : parsed.protocol
    return `${wsProto}//${parsed.host}`
  } catch {
    return null
  }
}

/**
 * Reduce any URL to its http(s) origin, whatever scheme it uses.
 *
 * signin-sync r2 J3 — the two sides are normalised the SAME way: a ws:/wss:
 * URL becomes http:/https: through the existing `wsOriginToHttpOrigin`, and
 * an http:/https: one is used as it is. `app.js` passes
 * `computeWsUrl(location)`, a `wss:` URL, as the account base, so comparing a
 * converted world origin against a raw `wss:` account origin was always
 * false. Anything that is not http(s) after conversion, and anything
 * unparseable, is null.
 *
 * @param {string|null} urlStr
 * @returns {string|null} e.g. 'https://127.0.0.1:8443', or null
 */
function httpOriginOf(urlStr) {
  if (!urlStr) return null
  const converted = AtriumClient.wsOriginToHttpOrigin(urlStr)
  if (!converted) return null
  try {
    const parsed = new URL(converted)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.origin
  } catch {
    return null
  }
}

/**
 * Determine whether a world URL's HTTP origin matches the account server's
 * HTTP origin. Used by T7: only send displayName to the account server.
 *
 * signin-sync r2 J3 — BOTH arguments are normalised the same way, so the
 * helper works whatever schemes the caller passes. `app.js` passes
 * `accountWsBase` (`computeWsUrl(location)`, a `wss:` URL) at all six of its
 * call sites, and I3 and I4 use it too: all of them are fixed here.
 *
 * @param {string} worldUrl — a full ws:// or wss:// URL
 * @param {string} accountOrigin — the account server's origin, ws(s):// or http(s)://
 * @returns {boolean}
 */
export function sameOriginAsAccount(worldUrl, accountOrigin) {
  const worldHttp = httpOriginOf(worldUrl)
  const accountHttp = httpOriginOf(accountOrigin)
  if (!worldHttp || !accountHttp) return false
  return worldHttp === accountHttp
}

/**
 * Resolve a user-entered world address to a full WebSocket URL.
 *
 * Pure function — tries to interpret the string as a world address:
 * - `ws://...` or `wss://...` full URL: validated and passed through as-is
 * - Relative path (e.g. `/worlds/user/slug`, just `slug`, etc.):
 *   resolved against `origin` reduced to scheme+host.
 * - `http(s)://...`, empty string, or unparseable: returns null.
 *
 * @param {string|null} str — user-entered world address
 * @param {string|null} origin — origin to resolve relative paths against
 *   (e.g. the current world server's ws:// or wss:// URL)
 * @returns {string|null} — full WebSocket URL, or null if unresolvable
 */
export function resolveWorldAddress(str, origin) {
  if (!str) return null
  const trimmed = str.trim()
  if (!trimmed) return null

  // Full ws:// or wss:// URL — validate and pass through
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    try {
      new URL(trimmed)
      return trimmed
    } catch {
      return null
    }
  }

  // http(s):// or any other non-ws scheme — not a world address
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') ||
      trimmed.includes('://')) {
    return null
  }

  // Relative path — resolve against origin reduced to scheme+host.
  // Map http(s) origins to ws(s) equivalents.
  if (!origin) return null
  const reducedOrigin = reduceWsUrlToOrigin(origin)
  if (!reducedOrigin) return null
  // Map http→ws, https→wss for the base
  const baseOrigin = httpOriginToWsOrigin(reducedOrigin) || reducedOrigin
  const base = baseOrigin.endsWith('/') ? baseOrigin : baseOrigin + '/'
  try {
    const path = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed
    const resolved = new URL(path, base)
    const result = `${resolved.protocol}//${resolved.host}${resolved.pathname}`
    return result
  } catch {
    return null
  }
}

/**
 * One string for one world, however its address is written: the host in lower case,
 * no default port, no slash at the end (the server's router drops one), no query.
 * For comparing only, never for saving or connecting.
 *
 * @param {string|null} str — as `resolveWorldAddress`
 * @param {string|null} origin — as `resolveWorldAddress`
 * @returns {string|null}
 */
export function worldAddressKey(str, origin) {
  const full = resolveWorldAddress(str, origin)
  if (!full) return null
  const url = new URL(full)
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/$/, '')}`
}

/**
 * Validate a teleporter destination string before saving.
 *
 * Pure function — accepts only:
 * - '/' (the Commons)
 * - '/worlds/<user>/<slug>' (leading slash optional; one slash may end it), as the
 *   server's router reads it: exactly two parts, neither '.' nor '..'
 * - A full ws:// or wss:// URL, with no user name or password in it: a destination
 *   is in the world's file, which everyone who visits can read
 *
 * Nothing with control characters, or the marks that turn text around: what is
 * saved must be what can be read.
 *
 * @param {string|null} str — user-entered destination
 * @returns {boolean} — true if the string is a valid destination format
 */
export function isValidDestination(str) {
  if (!str) return false
  const trimmed = str.trim()
  if (!trimmed) return false

  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/.test(trimmed)) return false

  // '/' is valid (the Commons)
  if (trimmed === '/') return true

  // ws:// or wss:// URL — validate it's parseable
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    try {
      const url = new URL(trimmed)
      return !url.username && !url.password
    } catch {
      return false
    }
  }

  // '/worlds/<user>/<slug>' or 'worlds/<user>/<slug>' (leading slash optional)
  const path = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed
  if (path.startsWith('worlds/') && path.length > 8) {
    const parts = path.replace(/[?#].*$/, '').replace(/\/$/, '').split('/')
    // parts[0] = 'worlds', parts[1] = username, parts[2] = slug
    return parts.length === 3 && parts.slice(1).every((p) => p.length > 0 && !/^(\.|%2e){1,2}$/i.test(p))
  }

  return false
}

/**
 * Determine whether the File box URL's HTTP origin should be used as the
 * worldBaseUrl for a WebSocket connection (pre-brief #1).
 *
 * The File box base only applies when the File box URL's HTTP origin
 * matches the connect URL's HTTP origin. Otherwise the base is derived
 * from the connect URL itself. One narrow exception: when both hostnames
 * are loopback (localhost, 127.x.x.x, [::1]), the ports may differ.
 *
 * @param {string|null} fileUrl  — File box URL (may be empty)
 * @param {string} connectUrl    — WebSocket URL being connected to
 * @returns {boolean} — true if the File box base should be passed
 */
export function shouldUseFileBase(fileUrl, connectUrl) {
  if (!fileUrl) return false
  const fileHttp = AtriumClient.wsOriginToHttpOrigin(fileUrl) || fileUrl
  const connHttp = AtriumClient.wsOriginToHttpOrigin(connectUrl)
  if (!connHttp) return false
  try {
    const fileOrigin = new URL(fileHttp)
    const connOrigin = new URL(connHttp)
    if (fileOrigin.origin === connOrigin.origin) return true
    // Loopback exception: both hostnames are loopback
    const isLoopback = (h) => h === 'localhost' || /^127\.\d+\.\d+\.\d+$/.test(h) || h === '::1'
    if (isLoopback(fileOrigin.hostname) && isLoopback(connOrigin.hostname) &&
        fileOrigin.protocol === connOrigin.protocol) {
      return true
    }
    return false
  } catch {
    return false
  }
}
