// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

import { WebSocketServer } from 'ws'
import { createPresence } from './presence.js'
import { attachSessionHandlers, MAX_PAYLOAD_BYTES } from './session.js'

/**
 * Create a per-world host that owns its own WebSocketServer, sessions map,
 * and presence. The host's wss handles the connection semantics, but the
 * upgrade routing is done externally by a WorldRegistry so that a single
 * httpServer can route to many worlds.
 *
 * @param {object} opts
 * @param {string}          opts.id                  - Stable identifier for this world (e.g. 'default')
 * @param {object}          opts.world               - The world instance from createWorld()
 * @param {object|null}     opts.db                 - Database handle
 * @param {string|null}     opts.ownerUserId        - The userId that owns this world; null for the
 *                                                     default world (no-owner, backward compat behavior)
 * @param {string}          opts.mutationPolicy     - 'owner', 'read-only', or 'open'; defaults based
 *                                                     on ownerUserId if absent
 * @param {function|null}   opts.onSessionRemoved   - Called with the session object when a session is
 *                                                     cleaned up. Used by the registry for refcounting.
 * @param {function|null}   opts.onSaveableMutation - Called when a saveable mutation occurs on this
 *                                                     world. Used by the autosave coordinator.
 * @returns {{ id, world, wss, sessions, presence, ownerUserId, handleUpgrade, close }}
 */
export function createWorldHost(opts = {}) {
  if (!opts.id || !opts.world) {
    throw new Error('createWorldHost requires id and world')
  }

  const {
    id,
    world,
    db = null,
    ownerUserId = null,
    mutationPolicy,
    onSessionRemoved = null,
    onSaveableMutation = null,
    onPreHelloClosed = null,
  } = opts

  const sessions = new Map()
  const presence = createPresence()
  // copy-objects K0: the 1 MiB cap, as on createSessionServer. Every world the
  // registry hosts comes through here; without it `ws`'s 100 MiB default applies.
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES })

  // Wire up the session handlers for this host's wss
  const { closeKeepalive, evictNonOwners, getPreHelloSocketCount, closeAuthSessionSockets, removeWhere } = attachSessionHandlers({
    wss,
    world,
    db,
    sessions,
    presence,
    maxUsers: 100,
    worldOwnerUserId: ownerUserId,
    mutationPolicy,
    onSessionRemoved,
    onSaveableMutation,
    onPreHelloClosed,
    worldId: id,
  })

  /**
   * Route an upgraded incoming request into this host's wss.
   * Called from the registry-upgrade handler after worldId resolution.
   *
   * `upgradeAuthSessionId` is the auth session the userId came from
   * (signin-sync I5), recorded on the socket so a logout can find it.
   */
  function handleUpgrade(request, socket, head, upgradeUserId, upgradeAuthSessionId = null) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      // The wss.emit('connection', ...) call inside attachSessionHandlers
      // expects (ws, req, upgradeUserId, authSessionId).
      wss.emit('connection', ws, request, upgradeUserId, upgradeAuthSessionId)
    })
  }

  function close() {
    // Terminate all live WebSocket connections first
    for (const [, s] of sessions) {
      s.ws.terminate()
      s.tickStop?.()
    }
    sessions.clear()

    // Terminate pre-hello sockets (those that completed upgrade but never sent hello)
    for (const ws of wss.clients) ws.terminate()

    // Stop the keepalive interval
    closeKeepalive()

    // Close the WebSocket server
    wss.close()
  }

  return {
    id,
    world,
    wss,
    sessions,
    presence,
    ownerUserId,
    mutationPolicy,
    handleUpgrade,
    evictNonOwners,
    getPreHelloSocketCount,
    closeAuthSessionSockets,
    removeWhere,
    close,
  }
}