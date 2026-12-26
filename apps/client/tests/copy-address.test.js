// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// copy-address.test.js — halo-small B: copying a world's address.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { copyText } from '../src/copy-address.js'

const URL_ = 'wss://ewwb.dev/worlds/me/%E6%9D%B1'

describe('copyText', () => {
  const how = ({ refuses = false, older = true } = {}) => {
    const log = []
    return { log, clipboard: { writeText: async (t) => { if (refuses) throw new Error('no'); log.push(['new', t]) } }, older: (t) => { log.push(['old', t]); return older } }
  }
  test('the browser’s own way, with the address as it is', async () => {
    const h = how(); assert.equal(await copyText(URL_, h), true); assert.deepEqual(h.log, [['new', URL_]])
  })
  test('refused, or not there: the older way', async () => {
    const h = how({ refuses: true }); assert.equal(await copyText(URL_, h), true); assert.deepEqual(h.log, [['old', URL_]])
    const g = how(); assert.equal(await copyText(URL_, { ...g, clipboard: null }), true); assert.deepEqual(g.log, [['old', URL_]])
  })
  test('neither: said so, never a false "Copied"', async () => {
    assert.equal(await copyText(URL_, how({ refuses: true, older: false })), false)
    assert.equal(await copyText(URL_, { clipboard: null, older: () => { throw new Error('no') } }), false)
  })
  test('nothing to copy', async () => { const h = how(); assert.equal(await copyText('', h), false); assert.deepEqual(h.log, []) })
})
