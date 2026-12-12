// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slugFromName } from '../src/world-names.js'

test('slugFromName: words become lower case, joined by one dash', () => {
  assert.equal(slugFromName('My Garden'), 'my-garden')
  assert.equal(slugFromName('  The   Big  Room  '), 'the-big-room')
  assert.equal(slugFromName("Josh's world #2!"), 'josh-s-world-2')
})

test('slugFromName: accents go, other alphabets stay', () => {
  assert.equal(slugFromName('Café Région'), 'cafe-region')
  assert.equal(slugFromName('東京 タワー'), '東京-タワー')
  assert.equal(slugFromName('Мой мир'), 'мой-мир')
})

test('slugFromName: nothing usable gives empty; home is reserved', () => {
  assert.equal(slugFromName(''), '')
  assert.equal(slugFromName('!!!'), '')
  assert.equal(slugFromName(undefined), '')
  assert.equal(slugFromName('Home'), 'home-world')
  assert.equal(slugFromName('home sweet home'), 'home-sweet-home')
})

test('slugFromName: at most 48 characters, never ending in a dash', () => {
  const s = slugFromName('a'.repeat(47) + ' bcd')
  assert.ok(s.length <= 48 && !s.endsWith('-'), s)
  assert.equal(s, 'a'.repeat(47))
})

test('slugFromName: the limit never cuts a character in half (the fresh check)', () => {
  const s = slugFromName('a'.repeat(47) + '𠀀𠀀')
  assert.equal(Array.from(s).length, 48)
  assert.doesNotThrow(() => encodeURIComponent(s))
})
