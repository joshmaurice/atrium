// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// probe.test.js — reconnect RC3 (devtasks/PREBRIEF-reconnect.md RC-L6):
// `client.probe()` answers whether a connection that looks open is alive.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'http'
import WebSocket, { WebSocketServer } from 'ws'
import { AtriumClient } from '../src/AtriumClient.js'

let http, wss, port
let onSocket = null
before(async () => {
  http = createServer()
  wss = new WebSocketServer({ noServer: true })
  http.on('upgrade', (req, socket, head) => wss.handleUpgrade(req, socket, head, (ws) => onSocket?.(ws)))
  await new Promise((r) => http.listen(0, r))
  port = http.address().port
})
after(() => { for (const c of wss.clients) c.terminate(); wss.close(); http.close() })

/** A server that says hello and then answers pings, unless told to go quiet;
 *  `chatter` sends it something else meanwhile (a tick, say). */
function serve({ answerPings, chatter = false }) {
  onSocket = (ws) => {
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw))
      if (msg.type === 'hello') ws.send(JSON.stringify({ type: 'hello', serverTime: Date.now() }))
      else if (msg.type === 'ping') {
        if (chatter) ws.send(JSON.stringify({ type: 'tick', serverTime: Date.now() }))
        if (answerPings()) ws.send(JSON.stringify({ type: 'pong', clientTime: msg.clientTime, serverTime: Date.now() }))
      }
    })
  }
}

async function connected(client) {
  client.connect(`ws://127.0.0.1:${port}`)
  // wait for the hello that sets `connected`
  for (let i = 0; i < 200 && !client.connected; i++) await new Promise((r) => setTimeout(r, 10))
  assert.equal(client.connected, true)
}

test('RC3: a live connection answers the probe', async () => {
  serve({ answerPings: () => true })
  const client = new AtriumClient({ WebSocket, connectTimeout: 0 })
  await connected(client)
  assert.equal(await client.probe(2000), true)
  client.disconnect()
})

test('RC3: a connection that only looks open fails the probe, and nothing is closed', async () => {
  let answering = true
  serve({ answerPings: () => answering })
  const client = new AtriumClient({ WebSocket, connectTimeout: 0 })
  await connected(client)
  await new Promise((r) => setTimeout(r, 1300))   // let the hello's ping burst finish
  answering = false
  const t0 = Date.now()
  assert.equal(await client.probe(300), false)
  assert.ok(Date.now() - t0 >= 280, 'it waits out its time')
  assert.equal(client.connected, true, 'the probe closes nothing: the caller decides')
  client.disconnect()
})

test('RC3: no connection: null (nothing to ask) at once', async () => {
  const client = new AtriumClient({ WebSocket, connectTimeout: 0 })
  assert.equal(await client.probe(5000), null)
})

test('S-6 (fresh check): only the pong to the probe\'s own ping counts, not other messages', async () => {
  let answering = true
  serve({ answerPings: () => answering, chatter: true })
  const client = new AtriumClient({ WebSocket, connectTimeout: 0 })
  await connected(client)
  await new Promise((r) => setTimeout(r, 1300))
  answering = false
  assert.equal(await client.probe(400), false, 'a tick after the ping is not an answer')
  client.disconnect()
})

test('M-1 (fresh check): a connection replaced mid-probe answers null, not false', async () => {
  let answering = true
  serve({ answerPings: () => answering })
  const client = new AtriumClient({ WebSocket, connectTimeout: 0 })
  await connected(client)
  await new Promise((r) => setTimeout(r, 1300))
  answering = false
  const pending = client.probe(400)
  client.connect(`ws://127.0.0.1:${port}`)   // replaced (a teleport, a reconnect)
  assert.equal(await pending, null)
  client.disconnect()
})
