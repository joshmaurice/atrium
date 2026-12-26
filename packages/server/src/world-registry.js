// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

import { isOriginAllowed, resolveUpgradeAuth } from './http-routes.js'
import { createWorldHost } from './world-host.js'
import { MAX_PAYLOAD_BYTES } from './session.js'
import { createWorld, createWorldFromDocument } from './world.js'
import { createAutoSaveCoordinator } from './autosave.js'
import { WebSocketServer } from 'ws'

/**
 * UUID regex for hygiene check on /home/<userId>/home path segments.
 * Simple check: hex chars with hyphens in 8-4-4-4-12 pattern.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Safe slug: must not be exactly '.' or '..' (path traversal).
 * Any other valid decoded string is accepted — usernames/slugs with
 * spaces or special characters are valid after decodeURIComponent
 * (pre-brief #10).
 */
function isSafeSegment(name) {
  return name !== '.' && name !== '..'
}

/**
 * WorldRegistry manages the lifetime cycle of per-world hosts and routes
 * WebSocket upgrades to the correct world by URL path.
 *
 * Path resolution:
 *   - `/` or ``      → 'default' (the common, boot-loaded)
 *   - `/home/<uid>/home`  → { kind: 'home', homeUserId, slug }
 *   - `/worlds/<user>/<slug>` → { kind: 'public', username, slug } (canonical, pre-brief #1+#13)
 *   - `/public/<user>/<slug>` → { kind: 'public', username, slug } (legacy alias)
 *   - `/ws/<id>`     → world with that id (reserved for future multi-world routing)
 *   - anything else  → 404 at upgrade
 */
export function createWorldRegistry(opts = {}) {
  const { httpServer, db = null, beforeWorldLoad = null } = opts

  if (!httpServer) {
    throw new Error('createWorldRegistry requires httpServer option')
  }

  /** @type {Map<string, object>} worldId → WorldHost */
  const hosts = new Map()

  // In-flight promise map for lazy register-while-first-join races
  /** @type {Map<string, Promise<object>>} */
  const pendingCreations = new Map()

  // Auto-save coordinator — manages debounced, periodic, and disconnect-flush saves
  const coordinator = createAutoSaveCoordinator({ db })

  // Root world id — the world at '/'. Set by setupCommons after the commons
  // host is registered. COMPAT RULE: until setRootWorldId is called,
  // getRootWorldId returns 'default', keeping existing tests working unchanged.
  let rootWorldId = null
  function setRootWorldId(id) { rootWorldId = id }
  function getRootWorldId() { return rootWorldId ?? 'default' }

  // ---------------------------------------------------------------------------
  // Refusal WebSocketServer — completes the upgrade and sends WORLD_UNAVAILABLE
  // for admission refusals (V2/V3). Never becomes a session.
  // ---------------------------------------------------------------------------
  const REFUSAL_TIMEOUT = 5000
  // copy-objects K0: the same 1 MiB cap; the socket reads frames until the
  // close handshake completes or the timer below terminates it.
  const refusalWss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES })

  function sendRefusal(request, socket, head) {
    refusalWss.handleUpgrade(request, socket, head, (ws) => {
      // Log WS errors without rethrowing (pre-brief security: prevent
      // uncaught WS_ERR_EXPECTED_MASK from killing the server)
      ws.on('error', (err) => {
        console.error(`[world-registry] refusal socket error: ${err.message}`)
      })
      ws.send(JSON.stringify({
        type: 'error',
        code: 'WORLD_UNAVAILABLE',
        message: 'World not available',
      }))
      ws.close(1008)
      // Terminate if the peer doesn't complete the close handshake
      const timer = setTimeout(() => {
        ws.terminate()
      }, REFUSAL_TIMEOUT)
      if (timer.unref) timer.unref()
      ws.once('close', () => clearTimeout(timer))
    })
  }

  // ---------------------------------------------------------------------------
  // URL path → resolution descriptor
  // ---------------------------------------------------------------------------
  function resolveWorldId(pathname) {
    // Strip trailing slash (keep bare `/` which maps to default)
    let cleaned = pathname
    if (cleaned !== '/' && cleaned.endsWith('/')) {
      cleaned = cleaned.slice(0, -1)
    }
    // Root path → default world
    if (cleaned === '/' || cleaned === '') return { kind: 'default' }

    // Client is served under /apps/client/ — Caddy redirects bare `/`
    if (cleaned === '/apps/client') return { kind: 'default' }

    // `/ws/<worldId>` — world-by-id routing
    if (cleaned.startsWith('/ws/')) {
      const worldRowId = cleaned.slice(4)
      if (!worldRowId) return null
      return { kind: 'byWorldRowId', worldRowId }
    }

    // `/home/<userId>/home` — home world auto-load (Step 2)
    if (cleaned.startsWith('/home/')) {
      const segments = cleaned.slice(6).split('/')
      // Must be exactly /home/<userId>/home (two segments beyond /home/)
      if (segments.length !== 2) return null
      // Reject if the second segment is not 'home'
      if (segments[1] !== 'home') return null
      const userId = segments[0]
      // Hygiene: userId must be valid UUID
      if (!UUID_RE.test(userId)) return null
      return { kind: 'home', homeUserId: userId, slug: 'home' }
    }

    // `/worlds/<username>/<slug>` — canonical public world routing (pre-brief #1+#13)
    if (cleaned.startsWith('/worlds/')) {
      // Decode URI-encoded segments (the client encodes with encodeURIComponent)
      const rawSegments = cleaned.slice(8).split('/')
      if (rawSegments.length !== 2) return null
      const decodedSegments = rawSegments.map(s => {
        try { return decodeURIComponent(s) } catch { return null }
      })
      if (decodedSegments[0] === null || decodedSegments[1] === null) return null
      let [username, slug] = decodedSegments
      if (!username || !slug) return null
      // Reject path traversal: only exact '.' and '..' are forbidden (pre-brief #10)
      if (!isSafeSegment(username) || !isSafeSegment(slug)) return null
      // 'home' slug IS allowed — home worlds can be addressed via /worlds/ as well
      return { kind: 'public', username, slug }
    }

    // `/public/<username>/<slug>` — legacy public world routing (backward compat)
    if (cleaned.startsWith('/public/')) {
      // Decode URI-encoded segments (the client encodes with encodeURIComponent)
      const rawSegments = cleaned.slice(8).split('/')
      if (rawSegments.length !== 2) return null
      const decodedSegments = rawSegments.map(s => {
        try { return decodeURIComponent(s) } catch { return null }
      })
      if (decodedSegments[0] === null || decodedSegments[1] === null) return null
      let [username, slug] = decodedSegments
      if (!username || !slug) return null
      // Reject path traversal: only exact '.' and '..' are forbidden (pre-brief #10)
      if (!isSafeSegment(username) || !isSafeSegment(slug)) return null
      // 'home' slug IS allowed — home worlds can be public too
      return { kind: 'public', username, slug }
    }

    // Everything else is unknown
    return null
  }

  // ---------------------------------------------------------------------------
  // Guard helpers for sendHttpResponse (same as before)
  // ---------------------------------------------------------------------------
  function sendHttpResponse(socket, status, body) {
      const buf = Buffer.from(body, 'utf-8')
      let reason
      if (status === 404) reason = 'Not Found'
      else if (status === 503) reason = 'Service Unavailable'
      else reason = 'Bad Request'
      socket.write([
        `HTTP/1.1 ${status} ${reason}`,
        'Content-Type: text/plain',
        `Content-Length: ${buf.length}`,
        'Connection: close',
        '',
        body,
      ].join('\r\n'))
      socket.destroy()
    }

  // ---------------------------------------------------------------------------
  // Single upgrade handler — routes to the correct WorldHost
  // ---------------------------------------------------------------------------
  httpServer.on('upgrade', (request, socket, head) => {
    // Only handle WebSocket upgrade requests
    const upgrade = request.headers['upgrade']
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      socket.destroy()
      return
    }

    // Parse URL path
    let pathname
    try {
      pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname
    } catch {
      socket.destroy()
      return
    }

    const descriptor = resolveWorldId(pathname)
    if (!descriptor) {
      sendRefusal(request, socket, head)
      return
    }

    // ── Default world (root path, /apps/client) ──
    if (descriptor.kind === 'default') {
      const host = hosts.get(getRootWorldId())
      if (!host) {
        sendHttpResponse(socket, 404, 'World Not Found')
        return
      }
      // Resolve the sign-in — userId AND auth session id from one lookup
      // (signin-sync I5). The auth session id rides to the socket so a logout
      // can find it later.
      let upgradeAuth = null
      if (db) {
        try { upgradeAuth = resolveUpgradeAuth(request, db) } catch { upgradeAuth = null }
      }
      const upgradeUserId = upgradeAuth?.userId ?? null
      host.handleUpgrade(request, socket, head, upgradeUserId, upgradeAuth?.authSessionId ?? null)
      return
    }

    // ── By world row id (/ws/<id>) ──
    if (descriptor.kind === 'byWorldRowId') {
      const host = hosts.get(descriptor.worldRowId)
      if (!host) {
        sendRefusal(request, socket, head)
        return
      }
      let upgradeAuth = null
      if (db) {
        try { upgradeAuth = resolveUpgradeAuth(request, db) } catch { upgradeAuth = null }
      }
      const upgradeUserId = upgradeAuth?.userId ?? null
      // Admission: check DB visibility to allow public worlds for non-owners.
      // Public worlds reachable via /ws/<id> by anyone; private worlds require
      // ownership (prevents /ws/<homeWorldRowId> bypassing /home/<userId>/home auth).
      if (db) {
        const worldRow = db.database.prepare(
          'SELECT visibility FROM worlds WHERE id = ?'
        ).get(descriptor.worldRowId)
        if (worldRow && worldRow.visibility === 'public') {
          // Public world: admit anyone (including anonymous)
        } else if (host.ownerUserId && upgradeUserId !== host.ownerUserId) {
          sendRefusal(request, socket, head)
          return
        }
      } else {
        // No DB — fall back to owner-only check (legacy behavior)
        if (host.ownerUserId && upgradeUserId !== host.ownerUserId) {
          sendRefusal(request, socket, head)
          return
        }
      }
      // Cancel any pending teardown — a new connection arrived
      cancelTeardown(descriptor.worldRowId)
      host.handleUpgrade(request, socket, head, upgradeUserId, upgradeAuth?.authSessionId ?? null)
      return
    }

    // ── Home world (/home/<userId>/home) ──
    if (descriptor.kind === 'home') {
      // 1. Resolve user identity from session cookie
      let upgradeAuth = null
      if (db) {
        try { upgradeAuth = resolveUpgradeAuth(request, db) } catch { upgradeAuth = null }
      }
      const upgradeUserId = upgradeAuth?.userId ?? null

      // 2. Admission: anonymous → refusal
      if (!upgradeUserId) {
        sendRefusal(request, socket, head)
        return
      }

      // 3. Admission: path userId must match cookie identity
      if (upgradeUserId !== descriptor.homeUserId) {
        sendRefusal(request, socket, head)
        return
      }

      // 4. DB lookup for the home world row
      let row
      try {
        row = db.database.prepare(
          "SELECT id, owner_user_id, document FROM worlds WHERE owner_user_id = ? AND slug = 'home'"
        ).get(upgradeUserId)
      } catch {
        sendRefusal(request, socket, head)
        return
      }

      // 5. No row → refusal (auto-create happens at login HTTP route, not upgrade)
      if (!row) {
        sendRefusal(request, socket, head)
        return
      }

      // 6. Verify owner matches (redundant with WHERE clause but explicit for clarity)
      if (row.owner_user_id !== upgradeUserId) {
        sendRefusal(request, socket, head)
        return
      }

      // 7. Host key is row UUID, same /ws/<id> space
      const hostId = row.id

      // 8. Lazy create host on first join (with concurrency guard)
      //
      // signin-sync Rev 1 M1 — the identity is NOT captured from before the
      // wait. `doUpgrade` re-resolves the cookie at the moment of admission and
      // uses that result for both the admission check and the socket. The
      // resolution and `handleUpgrade` are in the same synchronous turn, so
      // there is no await or callback boundary between them and the socket
      // becoming findable by the logout sweep.
      const doUpgrade = () => {
        const host = hosts.get(hostId)
        if (!host) {
          sendHttpResponse(socket, 404, 'World Not Found')
          return
        }
        let auth = null
        if (db) {
          try { auth = resolveUpgradeAuth(request, db) } catch { auth = null }
        }
        if (!auth || auth.userId !== descriptor.homeUserId) {
          sendRefusal(request, socket, head)
          return
        }
        host.handleUpgrade(request, socket, head, auth.userId, auth.authSessionId)
      }

      if (hosts.has(hostId)) {
        cancelTeardown(hostId)
        doUpgrade()
        return
      }

      // First join — register from document, with in-flight guard for races
      if (pendingCreations.has(hostId)) {
        // Another upgrade is already creating this host — await it
        pendingCreations.get(hostId).then(doUpgrade, doUpgrade)
        return
      }

      const createPromise = (async () => {
        try {
          // Test seam (signin-sync §6.2(f)): `beforeWorldLoad` lets a test hold
          // a world's load until it releases it, so the "admission after a
          // wait" rule can be exercised. Production passes nothing, and the
          // hook is never awaited between the final resolution and admission.
          if (typeof beforeWorldLoad === 'function') await beforeWorldLoad(row)
          const host = await registerWorldFromDocument(row)
          return host
        } catch (err) {
          console.error(`[world-registry] Failed to register home world ${hostId}:`, err.message)
          pendingCreations.delete(hostId)
          throw err
        }
      })()

      pendingCreations.set(hostId, createPromise)
      createPromise.then(
        () => { pendingCreations.delete(hostId); cancelTeardown(hostId); doUpgrade() },
        () => { pendingCreations.delete(hostId); sendHttpResponse(socket, 404, 'Not Found') }
      )
      return
    }

    // ── Public world (/public/<username>/<slug> or /worlds/<username>/<slug>) ──
    if (descriptor.kind === 'public') {
      // 1. Resolve username → userId (case-insensitive, COLLATE NOCASE)
      let userRow
      try {
        userRow = db.database.prepare(
          'SELECT id FROM users WHERE username = ? COLLATE NOCASE'
        ).get(descriptor.username)
      } catch {
        sendRefusal(request, socket, head)
        return
      }

      if (!userRow) {
        sendRefusal(request, socket, head)
        return
      }

      // 2. Look up world by (owner_user_id, slug)
      let row
      try {
        row = db.database.prepare(
          'SELECT id, owner_user_id, document, visibility FROM worlds WHERE owner_user_id = ? AND slug = ?'
        ).get(userRow.id, descriptor.slug)
      } catch {
        sendRefusal(request, socket, head)
        return
      }

      if (!row) {
        sendRefusal(request, socket, head)
        return
      }

      // 3. Admission: visibility + ownership check
      let upgradeAuth = null
      try { upgradeAuth = resolveUpgradeAuth(request, db) } catch { upgradeAuth = null }
      const upgradeUserId = upgradeAuth?.userId ?? null

      if (row.visibility === 'private') {
        // Private world: only the owner may connect via /public/ or /worlds/ path
        if (!upgradeUserId || upgradeUserId !== row.owner_user_id) {
          sendRefusal(request, socket, head)
          return
        }
      }
      // Public world: admit anyone (including anonymous/unauthenticated)

      // 3b. Convergence check: degraded mode + commons slug reservation
      const commonsSlug = (process.env.ATRIUM_COMMONS_SLUG || 'commons').trim()
      const rootId = getRootWorldId()
      const rootHost = hosts.get(rootId)

      if (rootHost && rootHost._degradedOperatorUserId !== undefined &&
          descriptor.slug === commonsSlug) {
        // Another user's world with the commons slug — reject in degraded mode
        if (row.owner_user_id !== rootHost._degradedOperatorUserId) {
          sendHttpResponse(socket, 503, 'Service Unavailable: Commons slug is reserved in degraded mode')
          return
        }
        // Owner matches operator — route to the degraded root host
        cancelTeardown(rootId)
        rootHost.handleUpgrade(request, socket, head, upgradeUserId, upgradeAuth?.authSessionId ?? null)
        return
      }

      // 4. Host key is row UUID, same /ws/<id> space
      const hostId = row.id

      // 5. Lazy create host on first join (with concurrency guard)
      //
      // signin-sync Rev 1 M1 — re-resolve at the moment of admission (see the
      // home route). For a public world the socket is admitted as the identity
      // resolved then: anonymous when the session is gone, and its hello says
      // signedIn: false.
      const doUpgrade = () => {
        const host = hosts.get(hostId)
        if (!host) {
          sendHttpResponse(socket, 404, 'World Not Found')
          return
        }
        let auth = null
        if (db) {
          try { auth = resolveUpgradeAuth(request, db) } catch { auth = null }
        }
        const currentUserId = auth?.userId ?? null
        // TOCTOU re-check: re-fetch row to verify visibility hasn't changed
        // between the initial admission check and now (owner could flip
        // public↔private while we were creating the host).
        if (db) {
          const currentRow = db.database.prepare(
            'SELECT visibility FROM worlds WHERE id = ?'
          ).get(hostId)
          if (currentRow && currentRow.visibility === 'private') {
            if (!currentUserId || currentUserId !== row.owner_user_id) {
              sendRefusal(request, socket, head)
              return
            }
          }
        }
        host.handleUpgrade(request, socket, head, currentUserId, auth?.authSessionId ?? null)
      }

      if (hosts.has(hostId)) {
        cancelTeardown(hostId)
        doUpgrade()
        return
      }

      // First join — register from document, with in-flight guard for races
      if (pendingCreations.has(hostId)) {
        pendingCreations.get(hostId).then(doUpgrade, doUpgrade)
        return
      }

      const createPromise = (async () => {
        try {
          // Test seam — see the home route (signin-sync §6.2(f)).
          if (typeof beforeWorldLoad === 'function') await beforeWorldLoad(row)
          const host = await registerWorldFromDocument(row)
          return host
        } catch (err) {
          console.error(`[world-registry] Failed to register public world ${hostId}:`, err.message)
          pendingCreations.delete(hostId)
          throw err
        }
      })()

      pendingCreations.set(hostId, createPromise)
      createPromise.then(
        () => { pendingCreations.delete(hostId); cancelTeardown(hostId); doUpgrade() },
        () => { pendingCreations.delete(hostId); sendHttpResponse(socket, 404, 'Not Found') }
      )
      return
    }

    // Fallback: unknown descriptor
    sendRefusal(request, socket, head)
  })

  // ---------------------------------------------------------------------------
  // resolveWsUserId — imported from http-routes.js (shared to avoid duplication
  // with session.js)
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // signin-sync I5 — close every socket admitted with one auth session
  // ---------------------------------------------------------------------------
  /**
   * Ask every world host to close the sockets it admitted with
   * `authSessionId`: the default/commons host and every lazily-created world
   * host, pre-hello sockets included. Returns the total number closed, which
   * is what the I7 log line reports.
   *
   * Only that auth session's sockets: the same user signed in elsewhere keeps
   * their sockets.
   *
   * @param {string} authSessionId
   * @returns {number}
   */
  function closeAuthSessions(authSessionId) {
    if (!authSessionId) return 0
    let closed = 0
    for (const [, host] of hosts) {
      if (typeof host.closeAuthSessionSockets === 'function') {
        closed += host.closeAuthSessionSockets(authSessionId)
      }
    }
    return closed
  }

  // ---------------------------------------------------------------------------
  // Session lifecycle — called from WorldHost when a session is removed
  // ---------------------------------------------------------------------------
  function onSessionRemoved(worldId, session) {
    const host = hosts.get(worldId)
    if (!host) return

    if (host.sessions.size === 0) {
      // The root world (commons) is never torn down — flush immediately
      // when the last session leaves (§4B-7 / §6C)
      if (worldId === getRootWorldId()) {
        coordinator.flushWorld(worldId, host).catch(err => {
          console.error(`[world-registry] Flush failed for root world: ${err.message}`)
        })
      } else {
        scheduleTeardown(worldId)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Teardown scheduling (debounced, reversible on reconnect)
  // ---------------------------------------------------------------------------
  const TEARDOWN_DELAY = 3000
  const teardownTimers = new Map()

  function scheduleTeardown(worldId) {
    // The root world is never torn down (see §4B-7).
    if (worldId === getRootWorldId()) return
    if (teardownTimers.has(worldId)) return
    const timer = setTimeout(() => {
      teardownTimers.delete(worldId)
      performTeardown(worldId)
    }, TEARDOWN_DELAY)
    if (timer.unref) timer.unref()
    teardownTimers.set(worldId, timer)
  }

  function cancelTeardown(worldId) {
    const timer = teardownTimers.get(worldId)
    if (timer) {
      clearTimeout(timer)
      teardownTimers.delete(worldId)
    }
  }

  async function performTeardown(worldId) {
    if (worldId === getRootWorldId()) return
    const host = hosts.get(worldId)
    if (!host) return
    if (host.sessions.size > 0 || host.getPreHelloSocketCount() > 0) return // reconnected or pre-hello present, skip

    console.log(`[world-registry] Tearing down world "${worldId}" (no sessions left)`)

    // Flush-and-save before teardown (immediate, no debounce reliance)
    // Must complete before host.close() to avoid persistence/teardown race
    await coordinator.flushAndTeardown(worldId, host)

    host.close()
    coordinator.stop(worldId)
    hosts.delete(worldId)
  }

  // ---------------------------------------------------------------------------
  // Registration — create a new world and its host from a file path
  // ---------------------------------------------------------------------------
  async function registerWorld(worldId = 'default', gltfPath, ownerUserId = null, mutationPolicy) {
    if (hosts.has(worldId)) {
      throw new Error(`World "${worldId}" is already registered`)
    }

    const world = await createWorld(gltfPath)
    await world.resolveExternalReferences()

    const nodeCount = world.listNodeNames().length
    console.log(`Atrium world loaded: "${worldId}" — ${nodeCount} nodes`)

    const host = createWorldHost({
      id: worldId,
      world,
      db,
      ownerUserId,
      mutationPolicy,
      onSessionRemoved: (session) => onSessionRemoved(worldId, session),
      onSaveableMutation: () => coordinator.markDirty(worldId, host),
      onPreHelloClosed: () => {
        if (hosts.get(worldId) !== host) return
        if (worldId === getRootWorldId()) return
        if (host.sessions.size === 0 && host.getPreHelloSocketCount() === 0) {
          scheduleTeardown(worldId)
        }
      },
    })

    hosts.set(worldId, host)
    return host
  }

  // ---------------------------------------------------------------------------
  // Registration from DB document — create a new world host from a row's
  // serialized glTF document column. Used for home worlds and other
  // document-stored worlds whose live instance is created on first join.
  // ---------------------------------------------------------------------------
  async function registerWorldFromDocument(worldRow, mutationPolicy) {
    const worldId = worldRow.id

    if (hosts.has(worldId)) {
      throw new Error(`World "${worldId}" is already registered`)
    }

    const documentJson = worldRow.document || '{"asset":{"version":"2.0","generator":"Atrium"}}'
    // R14 (round 3) — the world's own id goes to the loader as its `logId`, so
    // the load line reads `[world] healed <8 hex> in <ms> ms` on the database
    // path too, and carries no id beyond that one.
    const world = await createWorldFromDocument(documentJson, { logId: worldId })

    // Home worlds typically have no external refs, but resolve if present
    await world.resolveExternalReferences()

    const nodeCount = world.listNodeNames().length
    console.log(`[world-registry] World loaded from document: "${worldId}" — ${nodeCount} nodes`)

    const host = createWorldHost({
      id: worldId,
      world,
      db,
      ownerUserId: worldRow.owner_user_id,
      mutationPolicy,
      onSessionRemoved: (session) => onSessionRemoved(worldId, session),
      onSaveableMutation: () => coordinator.markDirty(worldId, host),
      onPreHelloClosed: () => {
        if (hosts.get(worldId) !== host) return
        if (worldId === getRootWorldId()) return
        if (host.sessions.size === 0 && host.getPreHelloSocketCount() === 0) {
          scheduleTeardown(worldId)
        }
      },
    })

    hosts.set(worldId, host)
    return host
  }

  // ---------------------------------------------------------------------------
  // Lookup
  // ---------------------------------------------------------------------------
  function getWorldHost(worldId) {
    return hosts.get(worldId) || null
  }

  /**
   * model-upload §10.1 — take every object showing one of `urls` out of a world, open or
   * not, and see it saved. A closed world is opened for it through the same
   * in-flight guard a join uses, so there is never a second copy of a world; it is
   * torn down again as usual. Tried again if the world was closing meanwhile.
   *
   * @returns {Promise<boolean>}  true once the saved world no longer names it
   */
  async function removeModel(worldId, urls) {
    const quoted = urls.map((u) => JSON.stringify(u))
    const read = () => {
      const row = db.database.prepare('SELECT id, owner_user_id, document FROM worlds WHERE id = ?').get(worldId)
      return row && { ...row, names: quoted.some((u) => row.document.includes(u)) }
    }
    for (let tries = 0; tries < 3; tries += 1) {
      const row = read()
      if (!row) return true   // the world itself is gone
      let host = hosts.get(worldId)
      if (!host) {
        if (!row.names && !pendingCreations.has(worldId)) return true
        if (!pendingCreations.has(worldId)) {
          const creating = registerWorldFromDocument(row)
          pendingCreations.set(worldId, creating)
          const done = () => { if (pendingCreations.get(worldId) === creating) pendingCreations.delete(worldId) }
          creating.then(done, done)
        }
        try { await pendingCreations.get(worldId) } catch (err) {
          console.error(`[world-registry] Could not open a world to take a model out: ${err.message}`)
          return false
        }
        host = hosts.get(worldId)
        if (!host) continue
      }
      if (host.mutationPolicy === 'read-only') return false   // never saved, so nothing may go from it
      try {
        host.removeWhere((node) => urls.includes(node.extras?.atrium?.model?.url))
        await coordinator.flushWorld(worldId, host)
      } finally {
        if (host.sessions.size === 0 && host.getPreHelloSocketCount() === 0) scheduleTeardown(worldId)
      }
      const after = read()
      if (!after || !after.names) return true
    }
    return false
  }

  function getDefaultHost() {
    return hosts.get(getRootWorldId()) || null
  }

  // ---------------------------------------------------------------------------
  // Close all
  // ---------------------------------------------------------------------------
  function close() {
    coordinator.close()

    for (const timer of teardownTimers.values()) {
      clearTimeout(timer)
    }
    teardownTimers.clear()

    // Terminate all existing refusal connections before close() (ws 8 compat)
    for (const client of refusalWss.clients) {
      client.terminate()
    }
    // Close the refusal WebSocketServer — terminates any lingering refusal sockets
    refusalWss.close()

    for (const [, host] of hosts) {
      host.close()
    }
    hosts.clear()
    pendingCreations.clear()
  }

  return {
    hosts,
    registerWorld,
    registerWorldFromDocument,
    getWorldHost,
    removeModel,
    getDefaultHost,
    getRootWorldId,
    setRootWorldId,
    onSessionRemoved,
    closeAuthSessions,
    scheduleTeardown,
    cancelTeardown,
    performTeardown,
    close,
  }
}
