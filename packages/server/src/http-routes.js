// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

import { randomUUID } from 'node:crypto'
import * as worldStore from './world-store.js'
import { ensureHomeWorld, newWorldDocument } from './home-world.js'
import { modelFileHash, ownModelFile } from './model-files.js'

/**
 * Validate the Origin header for CSRF / cross-origin protection.
 *
 * Policy (explicit CSRF decision — see note below):
 * - No Origin header: allowed (non-browser clients, curl, test scripts).
 *   On a same-origin deployment, any real browser request to a
 *   state-changing endpoint will include an Origin header.
 * - Origin matches the request's Host (same scheme, host, and port): allowed.
 * - Anything else: rejected.
 *
 * This is applied to WebSocket upgrades AND state-changing HTTP routes
 * (POST register/login/logout). GET /api/health and GET /api/auth/me
 * are exempt — they read no session state and change nothing.
 *
 * CSRF custom-header decision (per TASK-auth.md optionality note):
 *   SameSite=Lax + Origin validation on state-changing routes is judged
 *   sufficient for Phase 1 (same-origin deployment model, no federated
 *   auth). An Atrium-specific custom header is NOT required; if a future
 *   cross-origin deployment is needed, the custom header approach should
 *   be adopted then.
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {boolean}
 */
export function isOriginAllowed(req) {
  const origin = req.headers['origin']
  if (!origin) return true // No origin = non-browser client, allow

  const host = req.headers['host']
  if (!host) return false // Host header required for origin comparison

  try {
    const parsedOrigin = new URL(origin)
    // Compare scheme + host + port against the Host header
    // Accept http://host:port or https://host:port
    const hostParts = host.split(':')
    const hostname = hostParts[0]
    const port = hostParts[1] || (parsedOrigin.protocol === 'https:' ? '443' : '80')

    if (parsedOrigin.hostname !== hostname) return false
    if (parsedOrigin.port !== '' && parsedOrigin.port !== port) return false
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') return false

    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// Rate limiter — per-IP sliding window
// ---------------------------------------------------------------------------

/**
 * Create a per-IP rate limiter.
 *
 * @param {object} options
 * @param {number} options.maxRequests  - Max requests allowed in the window
 * @param {number} options.windowMs     - Window duration in milliseconds
 * @returns {{ check: (ip: string) => boolean, reset: () => void }}
 */
export function createRateLimiter({ maxRequests = 10, windowMs = 60_000 } = {}) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const buckets = new Map()

  // Periodic cleanup of stale entries (every 5 minutes)
  const cleanupInterval = setInterval(() => {
    const now = Date.now()
    for (const [ip, bucket] of buckets) {
      if (now >= bucket.resetAt) {
        buckets.delete(ip)
      }
    }
  }, 5 * 60_000)

  // Allow the timer to not block process exit
  if (cleanupInterval.unref) cleanupInterval.unref()

  return {
    /**
     * Check whether a request from the given IP is allowed.
     * Returns true if within the rate limit, false if exceeded.
     * @param {string} ip
     * @returns {boolean}
     */
    check(ip) {
      const now = Date.now()
      let bucket = buckets.get(ip)

      if (!bucket || now >= bucket.resetAt) {
        // First request or window expired — start a new window
        bucket = { count: 1, resetAt: now + windowMs }
        buckets.set(ip, bucket)
        return true
      }

      bucket.count++
      return bucket.count <= maxRequests
    },

    /** Clear all rate limit buckets (for tests). */
    reset() {
      buckets.clear()
    },
  }
}

/**
 * Create the HTTP request handler for the Atrium server.
 *
 * Returns a function suitable for passing to http.createServer().
 * The factory accepts an options object so auth routes can receive
 * dependencies (db, auth) without changing the call signature.
 */
export function createRequestHandler(opts = {}) {
  // `world`, `sessionsRef` and `defaultHostRef` stay accepted for backward
  // compatibility (existing callers and tests pass them), but creating a
  // world no longer reads the live world, so nothing here uses them any more.
  const { db, auth, world: legacyWorld, sessionsRef, defaultHostRef, getWorldHost, getRootWorldId, closeAuthSessions, modelFiles, removeModel } = opts

  /**
   * Get the correct live world for a specific worldId (D4 fix).
   * When a world has a live host (loaded into the registry), serialize
   * THAT world instead of the default world. When no live host exists,
   * return null — the caller should leave the document untouched.
   */
  function getWorldForId(worldId) {
    if (typeof getWorldHost === 'function') {
      const host = getWorldHost(worldId)
      if (host) return host
    }
    return null
  }

  // Create a per-IP rate limiter for auth endpoints:
  // 20 requests per minute per IP on register/login
  const rateLimiter = createRateLimiter({ maxRequests: 20, windowMs: 60_000 })

  // model-upload: per account, 30 uploads a minute
  const uploadLimiter = createRateLimiter({ maxRequests: 30, windowMs: 60_000 })
  // and 30 a minute that look through the account's worlds
  const usesLimiter = createRateLimiter({ maxRequests: 30, windowMs: 60_000 })

  function getClientIP(req) {
    // When behind the Caddy reverse proxy, trust x-forwarded-for
    const forwarded = req.headers['x-forwarded-for']
    if (forwarded) return forwarded.split(',')[0].trim()
    return req.socket.remoteAddress || '127.0.0.1'
  }

  return async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
    const method = req.method

    // -----------------------------------------------------------------------
    // GET /api/health
    // -----------------------------------------------------------------------
    if (method === 'GET' && url.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ status: 'ok' }))
      return
    }

    // -----------------------------------------------------------------------
    // GET /api/auth/me
    // -----------------------------------------------------------------------
    if (method === 'GET' && url.pathname === '/api/auth/me') {
      if (!db) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Auth subsystem not available' }))
        return
      }

      // One resolver: the userId and the auth session id come from the same
      // lookup (signin-sync I5). An expired session resolves to null — it is
      // deleted on the way out and is never renewed below.
      const sessionInfo = resolveAuthSession(req, db)

      if (!sessionInfo) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Not authenticated' }))
        return
      }

      const user = db.database.prepare(
        'SELECT id, username, display_name, created_at FROM users WHERE id = ?'
      ).get(sessionInfo.userId)

      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Not authenticated' }))
        return
      }

      // -----------------------------------------------------------------------
      // signin-sync I6 — renewal at half-life.
      //
      // A session with less than half its life left is renewed: expires_at
      // becomes now + 7 days and the cookie is re-set with the same attributes
      // and Max-Age. A session with more than half its life left is untouched
      // and gets no Set-Cookie. The lifetime stays 7 days.
      // -----------------------------------------------------------------------
      renewSessionIfBelowHalfLife(res, db, sessionInfo, user.username)

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        createdAt: user.created_at,
      }))
      return
    }

    // -----------------------------------------------------------------------
    // POST /api/auth/register
    // -----------------------------------------------------------------------
    if (method === 'POST' && url.pathname === '/api/auth/register') {
      if (!db || !auth) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Auth subsystem not available' }))
        return
      }

      if (!isOriginAllowed(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Cross-origin request denied' }))
        return
      }

      // Per-IP rate limit
      const ip = getClientIP(req)
      if (!rateLimiter.check(ip)) {
        res.writeHead(429, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Too many requests — try again later' }))
        return
      }

      let body
      try {
        body = await parseJSONBody(req)
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid request body' }))
        return
      }

      const { username, password, website } = body || {}

      // -- Honeypot check: if the optional website field is present and
      //    non-empty, silently accept without creating an account.
      //    Designed to catch automated registration bots that fill every
      //    visible form field. Respond as if registration succeeded so
      //    the bot gets no signal that it was caught.
      if (website && typeof website === 'string' && website.trim().length > 0) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          id: randomUUID(),
          username: username || 'honeypot',
          displayName: username || 'honeypot',
          createdAt: new Date().toISOString(),
        }))
        return
      }

      // -- Validate username presence --
      if (!username || typeof username !== 'string' || username.trim().length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Username is required' }))
        return
      }

      // -- Validate password --
      const passwordErrors = auth.validatePassword(password || '')
      if (passwordErrors.length > 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: passwordErrors[0] }))
        return
      }

      // -- Normalize username --
      const normalized = auth.normalizeUsername(username)

      // Reject exact '.' or '..' as username (pre-brief #10)
      if (normalized === '.' || normalized === '..') {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid username' }))
        return
      }

      // -- Hash password --
      let passwordHash
      try {
        passwordHash = await auth.hashPassword(password)
      } catch {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Internal server error' }))
        return
      }

      // -- Create user --
      const userId = randomUUID()
      const now = new Date().toISOString()
      const displayName = normalized

      try {
        db.database.prepare(
          'INSERT INTO users (id, username, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)'
        ).run(userId, normalized, passwordHash, displayName, now)
      } catch (err) {
        // UNIQUE constraint on username (case-insensitive index)
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          res.writeHead(409, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'An account with that username already exists' }))
          return
        }
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Internal server error' }))
        return
      }

      // -- Create auth session --
      const authSessionId = randomUUID()
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() // 7 days

      try {
        db.database.prepare(
          'INSERT INTO auth_sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
        ).run(authSessionId, userId, now, expiresAt)
      } catch {
        // Session creation failed — clean up the user we just created
        db.database.prepare('DELETE FROM users WHERE id = ?').run(userId)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Internal server error' }))
        return
      }

      // -- Set cookie --
      setAuthCookie(res, authSessionId)

      // signin-sync I7 — one line per new account. No cookie, no session id.
      console.log(`[auth] register ${normalized}`)

      // -- Auto-create home world (idempotent; errors don't block auth) --
      let homeWorldWarning = null
      try {
        ensureHomeWorld(db.database, userId)
      } catch (err) {
        console.error('Failed to auto-create home world during register:', err.message)
        homeWorldWarning = 'home_world_creation_failed'
      }

      res.writeHead(201, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        id: userId,
        username: normalized,
        displayName,
        createdAt: now,
        ...(homeWorldWarning ? { warning: homeWorldWarning } : {}),
      }))
      return
    }

    // -----------------------------------------------------------------------
    // POST /api/auth/login
    // -----------------------------------------------------------------------
    if (method === 'POST' && url.pathname === '/api/auth/login') {
      if (!db || !auth) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Auth subsystem not available' }))
        return
      }

      if (!isOriginAllowed(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Cross-origin request denied' }))
        return
      }

      // Per-IP rate limit
      const ip = getClientIP(req)
      if (!rateLimiter.check(ip)) {
        res.writeHead(429, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Too many requests — try again later' }))
        return
      }

      let body
      try {
        body = await parseJSONBody(req)
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid request body' }))
        return
      }

      const { username, password } = body || {}

      if (!username || typeof username !== 'string' || username.trim().length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Username is required' }))
        return
      }

      if (!password || typeof password !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Password is required' }))
        return
      }

      // Generic timing: look up user first, verify password second.
      // Always respond with the same message to avoid leaking which field was wrong.
      const normalized = auth.normalizeUsername(username)
      const user = db.database.prepare(
        'SELECT id, password_hash, display_name, created_at FROM users WHERE username = ? COLLATE NOCASE'
      ).get(normalized)

      if (!user) {
        // Artificial delay to match password verification timing
        await auth.verifyPassword('$argon2id$v=19$m=19456,t=2,p=1$dummy', 'dummy')
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid credentials' }))
        return
      }

      const valid = await auth.verifyPassword(user.password_hash, password)
      if (!valid) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid credentials' }))
        return
      }

      // Create auth session
      const authSessionId = randomUUID()
      const now = new Date().toISOString()
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

      try {
        db.database.prepare(
          'INSERT INTO auth_sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
        ).run(authSessionId, user.id, now, expiresAt)
      } catch {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Internal server error' }))
        return
      }

      setAuthCookie(res, authSessionId)

      // signin-sync I7 — one line per sign-in. No cookie, no session id.
      console.log(`[auth] login ${normalized}`)

      // -- Auto-create home world (idempotent; errors don't block auth) --
      let homeWorldWarning = null
      try {
        ensureHomeWorld(db.database, user.id)
      } catch (err) {
        console.error('Failed to auto-create home world during login:', err.message)
        homeWorldWarning = 'home_world_creation_failed'
      }

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        id: user.id,
        username: normalized,
        displayName: user.display_name,
        createdAt: user.created_at,
        ...(homeWorldWarning ? { warning: homeWorldWarning } : {}),
      }))
      return
    }

    // -----------------------------------------------------------------------
    // POST /api/auth/logout
    // -----------------------------------------------------------------------
    if (method === 'POST' && url.pathname === '/api/auth/logout') {
      if (!db) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Auth subsystem not available' }))
        return
      }

      if (!isOriginAllowed(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Cross-origin request denied' }))
        return
      }

      const authSessionId = parseAuthSessionCookie(req)

      // signin-sync I7 — the log line names the user, never an id. Best-effort:
      // a row that is already gone simply has no name to report.
      let logoutUsername = null
      if (authSessionId) {
        try {
          const sessionRow = db.database.prepare(
            'SELECT user_id FROM auth_sessions WHERE id = ?'
          ).get(authSessionId)
          if (sessionRow) {
            const userRow = db.database.prepare(
              'SELECT username FROM users WHERE id = ?'
            ).get(sessionRow.user_id)
            if (userRow && userRow.username) logoutUsername = userRow.username
          }
        } catch {
          // No name available — the deletion below still decides the outcome.
        }
      }

      if (authSessionId) {
        // signin-sync Rev 1 M4 — a failed deletion is a failed logout. The
        // error is NOT swallowed: the reply is 500, the cookie stays, no socket
        // is closed, and one log line names the user (no ids).
        try {
          db.database.prepare('DELETE FROM auth_sessions WHERE id = ?').run(authSessionId)
        } catch {
          console.error(`[auth] logout failed ${logoutUsername ?? 'unknown'}`)
          res.writeHead(500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Sign-out failed' }))
          return
        }

        // Deleting zero rows (the session already expired or was already
        // removed) is a success.

        // signin-sync I5 — close every socket admitted with this auth session,
        // on every host, pre-hello sockets included. Only that auth session's:
        // the same user signed in elsewhere keeps their sockets.
        let closed = 0
        if (typeof closeAuthSessions === 'function') {
          try {
            closed = closeAuthSessions(authSessionId) ?? 0
          } catch (err) {
            console.error(`[auth] logout socket sweep failed: ${err?.message ?? err}`)
            closed = 0
          }
        }

        if (logoutUsername !== null) {
          console.log(`[auth] logout ${logoutUsername} closed ${closed} sockets`)
        }
      }

      clearAuthCookie(res)

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: 'Logged out' }))
      return
    }

    // -----------------------------------------------------------------------
    // GET /api/worlds — list own worlds
    // -----------------------------------------------------------------------
    if (method === 'GET' && url.pathname === '/api/worlds') {
      if (!db) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Database not available' }))
        return
      }

      const userId = resolveUserIdFromCookie(req, db)
      if (!userId) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Not authenticated' }))
        return
      }

      const worlds = worldStore.listWorlds(db.database, userId)
      // V7: add isCommons field (computed, not stored)
      const enriched = worlds.map(w => ({
        ...w,
        isCommons: !!(getRootWorldId && w.id === getRootWorldId()),
      }))
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(enriched))
      return
    }

    // -----------------------------------------------------------------------
    // POST /api/worlds — create a new world
    // -----------------------------------------------------------------------
    if (method === 'POST' && url.pathname === '/api/worlds') {
      if (!db) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Database not available' }))
        return
      }

      if (!isOriginAllowed(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Cross-origin request denied' }))
        return
      }

      const userId = resolveUserIdFromCookie(req, db)
      if (!userId) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Not authenticated' }))
        return
      }

      let body
      try {
        body = await parseJSONBody(req)
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid request body' }))
        return
      }

      if (!body || !body.slug || typeof body.slug !== 'string' || body.slug.trim().length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Slug is required' }))
        return
      }

      // Reserved slug: 'home' is per-user and auto-created
      if (body.slug.trim() === 'home') {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Slug "home" is reserved' }))
        return
      }

      // Reject path traversal: 'slug' must not be '.' or '..' (pre-brief #10)
      if (body.slug.trim() === '.' || body.slug.trim() === '..') {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid slug' }))
        return
      }

      // Start the new world from the fixed template (step 0b) so a created
      // world is valid glTF from the moment it exists and never inherits
      // content from the live world (the commons in registry mode).
      const worldName = (typeof body.name === 'string' && body.name.trim() !== '')
        ? body.name.trim()
        : body.slug.trim()
      const initialDocument = newWorldDocument(worldName)

      try {
        const result = worldStore.createWorld(db.database, {
          slug: body.slug.trim(),
          name: body.name || '',
          document: initialDocument,
        }, userId)

        res.writeHead(201, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(result))
      } catch (err) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          res.writeHead(409, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'A world with that slug already exists' }))
          return
        }
        console.error('World create failed:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Internal server error' }))
      }
      return
    }

    // -----------------------------------------------------------------------
    // GET /api/worlds/:id — fetch a world by id (full document)
    // -----------------------------------------------------------------------
    const worldsIdMatch = url.pathname.match(/^\/api\/worlds\/([^/]+)$/)
    if (worldsIdMatch) {
      const worldId = worldsIdMatch[1]

      if (method === 'GET') {
        if (!db) {
          res.writeHead(500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Database not available' }))
          return
        }

        const userId = resolveUserIdFromCookie(req, db)
        if (!userId) {
          res.writeHead(401, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Not authenticated' }))
          return
        }

        const worldRow = worldStore.getWorld(db.database, worldId, userId)
        if (!worldRow) {
          res.writeHead(404, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'World not found' }))
          return
        }

        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Content-Disposition': `inline; filename="${worldRow.slug}.gltf"`,
        })
        res.end(worldRow.document || '{}')
        return
      }

      if (method === 'PUT') {
        if (!db) {
          res.writeHead(500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Save subsystem not available' }))
          return
        }

        if (!isOriginAllowed(req)) {
          res.writeHead(403, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Cross-origin request denied' }))
          return
        }

        const userId = resolveUserIdFromCookie(req, db)
        if (!userId) {
          res.writeHead(401, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Not authenticated' }))
          return
        }

        // Row protection (§4B-6): the commons root world has restrictions
        const isRootWorld = getRootWorldId && worldId === getRootWorldId()

        // Server-authoritative save: serialize the live SOM, excluding avatars.
        // The request body is read for optional metadata fields (slug, name)
        // but the document is ALWAYS server-generated.
        let body
        try {
          body = await parseJSONBody(req)
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Invalid request body' }))
          return
        }

        // Determine which live world to serialize: the requested world's host
        // (D4 fix — was always serializing the default world).
        // If the requested world has no live host, skip document serialization
        // but still accept slug/name updates (leave existing document untouched).
        let document, skipDocument
        const worldHost = getWorldForId(worldId)
        if (worldHost) {
          skipDocument = false
          try {
            // L11/K9 — collect, by IDENTITY, the avatar nodes from this host's
            // sessions specifically (not from the default host — fixes
            // avatar-exclusion for multi-world). Only an accepted avatar `add`
            // gives a session an avatarNode.
            const excludeNodes = []
            for (const [, s] of worldHost.sessions) {
              if (s.avatarNode) excludeNodes.push(s.avatarNode)
            }
            document = JSON.stringify(await worldHost.world.serialize({ excludeNodes }))
          } catch (err) {
            console.error('World serialize failed for save:', err.message)
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Failed to serialize world' }))
            return
          }
        } else {
          skipDocument = true
        }

        // Accept slug, name, and visibility from the client; document is always
        // server-authoritative. Never accept owner_user_id or id.
        if (body?.slug?.trim() === 'home') {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Slug "home" is reserved' }))
          return
        }
        // Reject path traversal: 'slug' must not be '.' or '..' (pre-brief #10)
        if (body?.slug?.trim() === '.' || body?.slug?.trim() === '..') {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Invalid slug' }))
          return
        }
        // Row protection: the commons root world cannot be renamed
        if (isRootWorld && body?.slug !== undefined) {
          const current = db.database.prepare(
            "SELECT slug FROM worlds WHERE id = ?"
          ).get(worldId)
          if (current && body.slug.trim() !== current.slug) {
            res.writeHead(403, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Cannot rename the commons world' }))
            return
          }
        }
        // Forbid changing the slug of a world whose current slug is 'home'
        // (the user's home world). Renaming it would orphan the home
        // relationship — next login would create a fresh default home.
        if (body?.slug !== undefined) {
          const current = db.database.prepare(
            "SELECT slug FROM worlds WHERE id = ? AND owner_user_id = ?"
          ).get(worldId, userId)
          if (current && current.slug === 'home') {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Cannot rename home world' }))
            return
          }
        }

        // Route-level validation for visibility
        if (body?.visibility !== undefined) {
          if (body.visibility !== 'private' && body.visibility !== 'public') {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Invalid visibility value' }))
            return
          }
          // Row protection: the commons root world must remain public
          if (isRootWorld && body.visibility !== 'public') {
            res.writeHead(403, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'The commons world must remain public' }))
            return
          }
          // Home worlds ('home' slug) are intentionally allowed to be toggled
          // public. This lets users share their home space via /public/<user>/home
          // — see resolveWorldId in world-registry.js for the routing side.
        }

        const updateParams = {
          slug: body?.slug || undefined,
          name: body?.name || undefined,
          visibility: body?.visibility !== undefined ? body.visibility : undefined,
        }
        if (!skipDocument) {
          updateParams.document = document
        }
        const result = worldStore.updateWorld(db.database, worldId, userId, updateParams)

        if (!result.ok) {
          if (result.code === 'NOT_FOUND') {
            res.writeHead(404, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'World not found' }))
          } else if (result.code === 'SLUG_CONFLICT') {
            res.writeHead(409, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'A world with that slug already exists' }))
          } else {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Internal server error' }))
          }
          return
        }

        // V5: evict non-owners when switching to private
        if (body?.visibility === 'private') {
          const worldHost = getWorldForId(worldId)
          if (worldHost && typeof worldHost.evictNonOwners === 'function') {
            worldHost.evictNonOwners(userId)
          }
        }

        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(result.world))
        return
      }

      if (method === 'DELETE') {
        if (!db) {
          res.writeHead(500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Database not available' }))
          return
        }

        if (!isOriginAllowed(req)) {
          res.writeHead(403, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Cross-origin request denied' }))
          return
        }

        const userId = resolveUserIdFromCookie(req, db)
        if (!userId) {
          res.writeHead(401, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Not authenticated' }))
          return
        }

        // Row protection (§4B-6): the commons root world cannot be deleted
        if (getRootWorldId && worldId === getRootWorldId()) {
          res.writeHead(403, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'The commons world cannot be deleted' }))
          return
        }

        const result = worldStore.deleteWorld(db.database, worldId, userId)
        if (!result.ok) {
          res.writeHead(404, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'World not found' }))
          return
        }

        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ message: 'World deleted' }))
        return
      }
    }

    if (url.pathname === '/api/models' || url.pathname.startsWith('/api/models/')) {
      if (await handleModelFiles(req, res, url, { db, modelFiles, removeModel, uploadLimiter, usesLimiter })) return
    }

    // Catch-all: unknown paths
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not Found')
  }
}

// ---------------------------------------------------------------------------
// Uploaded models (devtasks/PREBRIEF-model-upload.md §3.2)
// ---------------------------------------------------------------------------

function sendJSON(res, status, value, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
  res.end(JSON.stringify(value))
}

/**
 * Refuse an upload whose body may still be arriving. A small one is read to its
 * end and dropped first: a browser that is still sending reports a broken
 * connection instead of the answer. A large or endless one is cut off.
 */
async function refuseUpload(req, res, status, error, maxDrain) {
  const declared = Number(req.headers['content-length'])
  let left = maxDrain
  if (!req.readableEnded && declared <= maxDrain) {
    try {
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        left -= chunk.length
        if (left < 0) break
      }
    } catch { /* it went away */ }
  }
  if (res.destroyed) return
  const whole = req.readableEnded
  if (!whole) res.once('finish', () => req.destroy())
  sendJSON(res, status, { error }, whole ? {} : { Connection: 'close' })
}

/** The `/api/models` routes. False when the path or the method is none of theirs. */
async function handleModelFiles(req, res, url, { db, modelFiles, removeModel, uploadLimiter, usesLimiter }) {
  const { method } = req
  const reading = method === 'GET' || method === 'HEAD'

  const sha256 = modelFileHash(url.pathname)
  if (sha256) {
    if (!reading) return false
    const file = modelFiles?.read(sha256)
    if (!file) { sendJSON(res, 404, { error: 'Model not found' }, { 'Access-Control-Allow-Origin': '*' }); return true }
    // Someone else's bytes on the site's own origin: never a page, never sniffed.
    // Open CORS, as the Library has: a page on another host may show this world.
    res.writeHead(200, {
      'Content-Type': 'model/gltf-binary',
      'Content-Length': file.bytes,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': 'attachment',
    })
    if (method === 'HEAD') { res.end(); return true }
    const stream = file.stream()
    stream.on('error', () => res.destroy())
    res.on('close', () => stream.destroy())
    stream.pipe(res)
    return true
  }

  const own = ownModelFile(url.pathname)
  if (own) {
    if (method !== (own.uses ? 'GET' : 'DELETE')) return false
    if (!db || !modelFiles?.ready) { sendJSON(res, 503, { error: 'Uploads are not available on this server' }); return true }
    if (method === 'DELETE' && !isOriginAllowed(req)) { sendJSON(res, 403, { error: 'Cross-origin request denied' }); return true }
    const userId = resolveUserIdFromCookie(req, db)
    if (!userId) { sendJSON(res, 401, { error: 'Not authenticated' }); return true }
    if (!usesLimiter.check(userId)) { sendJSON(res, 429, { error: 'Too many requests — try again in a minute' }); return true }
    const path = `/api/models/${own.sha256}.glb`
    const addresses = [path, `https://${req.headers.host}${path}`]
    const find = () => modelFiles.uses(userId, own.sha256, addresses)
    const worlds = find()
    if (!worlds) { sendJSON(res, 404, { error: 'Model not found' }); return true }
    if (own.uses) { sendJSON(res, 200, { worlds }); return true }

    // Only from the worlds the question named (`?worlds=`, their ids): one that has
    // come to use the file since is told, so that it can be asked about too.
    const named = new Set((url.searchParams.get('worlds') ?? '').split(','))
    const changed = (now) => now.some((w) => !named.has(w.id))
    const ask = (now) => sendJSON(res, 409, { error: 'It is used in more worlds now', worlds: now })
    if (changed(worlds)) { ask(worlds); return true }
    const release = modelFiles.holdForDelete(userId, own.sha256)
    if (!release) { sendJSON(res, 409, { error: 'This file is already being deleted' }); return true }
    try {
      // Its objects first; the file only when they are all gone.
      for (const world of worlds) {
        let gone = false
        try { gone = await removeModel(world.id, addresses) } catch (error) { console.error(`[models] ${error.message}`) }
        if (!gone) {
          sendJSON(res, 500, { error: `It couldn’t be deleted from ${world.name}, so the file is still here. Try again.` })
          return true
        }
      }
      const left = find()
      if (left?.length > 0) { ask(left); return true }
      modelFiles.remove(userId, own.sha256)
      sendJSON(res, 200, { message: 'Deleted' })
    } finally { release() }
    return true
  }

  if (url.pathname !== '/api/models' || (method !== 'GET' && method !== 'POST')) return false

  const maxDrain = modelFiles?.limits.fileBytes ?? 0
  const no = (status, error) => (method === 'POST' ? refuseUpload(req, res, status, error, maxDrain) : sendJSON(res, status, { error }))
  if (!db || !modelFiles?.ready) { await no(503, 'Uploads are not available on this server'); return true }
  if (method === 'POST' && !isOriginAllowed(req)) { await no(403, 'Cross-origin request denied'); return true }
  const userId = resolveUserIdFromCookie(req, db)
  if (!userId) { await no(401, 'Not authenticated'); return true }

  if (method === 'GET') { sendJSON(res, 200, modelFiles.list(userId)); return true }

  if (!uploadLimiter.check(userId)) { await no(429, 'Too many uploads — try again in a minute'); return true }
  const length = req.headers['content-length']
  const result = await modelFiles.receive(userId, {
    body: req.iterator({ destroyOnReturn: false }),
    name: url.searchParams.get('name'),
    declared: length === undefined ? null : Number(length),
  })
  if (!result.ok) {
    // A stalled body isn't waited for a second time.
    await refuseUpload(req, res, result.status, result.error, result.reason === 'slow' ? 0 : maxDrain)
    return true
  }
  sendJSON(res, result.created ? 201 : 200, result.file)
  return true
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Parse the body of an incoming HTTP request as JSON.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<object|null>}
 */
function parseJSONBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      if (chunks.length === 0) return resolve(null)
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString()))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

/** The sign-in lifetime: 7 days, and the cookie's Max-Age. */
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

/**
 * signin-sync I6 — renew an active sign-in when the page checks it.
 *
 * A session with less than half the FIXED 7-day lifetime left (r2 J4: below
 * 3.5 days remaining) gets `expires_at = now + 7 days` and the cookie is
 * re-set with the same attributes and Max-Age. A session with more left is
 * left alone (no `Set-Cookie`, no write). An expired session never reaches
 * here: the resolver returns null first and the caller answers 401.
 *
 * Exported for the tests.
 *
 * @param {import('node:http').ServerResponse} res
 * @param {{ database: import('better-sqlite3').Database }} db
 * @param {{ authSessionId: string }} sessionInfo
 * @param {string} username — for the I7 line only
 * @returns {boolean} true when the session was renewed
 */
export function renewSessionIfBelowHalfLife(res, db, sessionInfo, username) {
  const row = db.database.prepare(
    'SELECT expires_at FROM auth_sessions WHERE id = ?'
  ).get(sessionInfo.authSessionId)

  if (!row || !row.expires_at) return false

  const expiresMs = new Date(row.expires_at).getTime()
  if (!Number.isFinite(expiresMs)) return false

  // signin-sync r2 J4 — half of the FIXED lifetime, not half of
  // `expires_at - created_at`. A renewal moves `expires_at` but never
  // `created_at`, so the old measure grew with every renewal: once a sign-in
  // was about 7 days old, EVERY check renewed it (a DB write, a Set-Cookie and
  // an `[auth] renewed` line on every visible tab and every connect).
  // `created_at` is no longer read here.
  const remainingMs = expiresMs - Date.now()
  if (remainingMs >= SESSION_LIFETIME_MS / 2) return false

  const newExpiresAt = new Date(Date.now() + SESSION_LIFETIME_MS).toISOString()
  db.database.prepare('UPDATE auth_sessions SET expires_at = ? WHERE id = ?')
    .run(newExpiresAt, sessionInfo.authSessionId)

  // Same attributes and Max-Age as the original sign-in cookie.
  setAuthCookie(res, sessionInfo.authSessionId)

  // signin-sync I7 — no cookie value and no auth session id in the line.
  console.log(`[auth] renewed ${username}`)

  return true
}

/**
 * Set the atrium_auth_session cookie on the response.
 * @param {import('node:http').ServerResponse} res
 * @param {string} authSessionId
 */
function setAuthCookie(res, authSessionId) {
  const cookie = [
    `atrium_auth_session=${authSessionId}`,
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Path=/',
    // Max-Age: 7 days (matching expires_at)
    'Max-Age=604800',
  ].join('; ')
  res.setHeader('Set-Cookie', cookie)
}

/**
 * Clear the auth cookie (for logout).
 * @param {import('node:http').ServerResponse} res
 */
export function clearAuthCookie(res) {
  const cookie = [
    'atrium_auth_session=',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ].join('; ')
  res.setHeader('Set-Cookie', cookie)
}

/**
 * Parse the auth session cookie from a request.
 * @param {import('node:http').IncomingMessage} req
 * @returns {string|null}
 */
export function parseAuthSessionCookie(req) {
  const raw = req.headers['cookie']
  if (!raw) return null
  const cookies = raw.split(';').map(c => c.trim())
  for (const cookie of cookies) {
    const [name, ...rest] = cookie.split('=')
    if (name.trim() === 'atrium_auth_session' && rest.length > 0) {
      return rest.join('=').trim()
    }
  }
  return null
}

/**
 * signin-sync I5 — the one resolver.
 *
 * Resolve the sign-in carried by the request's auth session cookie. Returns
 * `{ userId, authSessionId }` or `null` when there is no usable session: no
 * cookie, no row, or an expired row (which is deleted on the way out).
 *
 * `sameOriginOnly` applies the cross-origin rule: a cross-origin WebSocket
 * upgrade is always anonymous, even when the cookie is valid (decision #2 in
 * the cross-server connect brief), so it resolves to `null`.
 *
 * Both of the older resolvers below are thin wrappers around this one, so the
 * userId and the auth session id can never come from different lookups.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {{ database: import('better-sqlite3').Database }} db
 * @param {{ sameOriginOnly?: boolean }} [opts]
 * @returns {{ userId: string, authSessionId: string }|null}
 */
export function resolveAuthSession(req, db, { sameOriginOnly = false } = {}) {
  if (!db) return null
  if (sameOriginOnly && !isSameOriginUpgrade(req)) return null

  const authSessionId = parseAuthSessionCookie(req)
  if (!authSessionId) return null

  const row = db.database.prepare(
    'SELECT user_id, expires_at FROM auth_sessions WHERE id = ?'
  ).get(authSessionId)

  if (!row) return null

  // Check expiry
  if (row.expires_at && new Date(row.expires_at) <= new Date()) {
    // Session expired — clean up the row
    try {
      db.database.prepare('DELETE FROM auth_sessions WHERE id = ?').run(authSessionId)
    } catch {
      // Swallow cleanup errors
    }
    return null
  }

  return { userId: row.user_id, authSessionId }
}

/**
 * Resolve a userId from the request's auth session cookie.
 * Returns null if the cookie is missing, expired, or the session row
 * doesn't exist (anonymous / unauthenticated).
 * @param {import('node:http').IncomingMessage} req
 * @param {{ database: import('better-sqlite3').Database }} db
 * @returns {string|null}
 */
export function resolveUserIdFromCookie(req, db) {
  return resolveAuthSession(req, db)?.userId ?? null
}

/**
 * Resolve a userId from the request's auth session cookie at WebSocket upgrade
 * time. Semantically identical to resolveUserIdFromCookie but named for use in
 * WebSocket upgrade handlers. Shared across world-registry.js and session.js
 * to avoid code duplication.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {{ database: import('better-sqlite3').Database }} db
 * @returns {string|null}
 */
export function resolveWsUserId(req, db) {
  return resolveAuthSession(req, db)?.userId ?? null
}

/**
 * Determine whether a WebSocket upgrade request is same-origin.
 *
 * A same-origin upgrade means the browser's Origin matches the server's own
 * origin (scheme + hostname + effective port). Uses strict URL parsing for
 * comparison, never string splitting — correct for IPv6, default ports, and
 * case differences.
 *
 * The server's scheme comes from X-Forwarded-Proto (first value, trimmed and
 * lowercased). `http` and `https` are valid; any other value means not
 * same-origin (fail closed). When X-Forwarded-Proto is absent, assumes http
 * (Node serves plain HTTP).
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {boolean}
 */
export function isSameOriginUpgrade(req) {
  const origin = req.headers['origin']
  // No Origin header: treat as same-origin (non-browser clients)
  if (!origin) return true
  // Origin: null — sandboxed iframe, file:// page
  if (origin === 'null') return false

  const host = req.headers['host']
  if (!host) return false

  let parsedOrigin
  try {
    parsedOrigin = new URL(origin)
  } catch {
    return false
  }

  // Scheme: from X-Forwarded-Proto first value, or http
  const forwardedProto = req.headers['x-forwarded-proto']
  let scheme
  if (forwardedProto) {
    const first = forwardedProto.split(',')[0].trim().toLowerCase()
    if (first !== 'http' && first !== 'https') return false // fail closed
    scheme = first
  } else {
    scheme = 'http'
  }

  // Build server origin: scheme://host
  let serverUrl
  try {
    serverUrl = new URL(`${scheme}://${host}`)
  } catch {
    return false
  }

  return parsedOrigin.origin === serverUrl.origin
}

/**
 * Resolve the full sign-in `{ userId, authSessionId }` for a WebSocket
 * upgrade, applying the cross-origin rule: a cross-origin upgrade always
 * resolves to null (anonymous), even with a valid cookie.
 *
 * This is what the upgrade path calls: one resolution gives the userId and the
 * auth session id that the socket records, so they can never disagree.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {{ database: import('better-sqlite3').Database }} db
 * @returns {{ userId: string, authSessionId: string }|null}
 */
export function resolveUpgradeAuth(req, db) {
  return resolveAuthSession(req, db, { sameOriginOnly: true })
}

/**
 * Resolve userId from the request's auth session cookie, but only when
 * the WebSocket upgrade is same-origin. Cross-origin upgrades always
 * return null (anonymous), even when the cookie is valid.
 *
 * This implements decision #2 in the cross-server connect brief:
 * B admits cross-origin browser connections, and they are always
 * anonymous on B.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {{ database: import('better-sqlite3').Database }} db
 * @returns {string|null}
 */
export function resolveUpgradeUserId(req, db) {
  return resolveUpgradeAuth(req, db)?.userId ?? null
}