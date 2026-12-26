// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
//
// stored-files.test.js — "Your files" (devtasks/PREBRIEF-model-upload.md MU-D3).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStoredFiles, deleteQuestion } from '../src/stored-files.js'

function el() {
  const on = {}
  return { textContent: '', className: '', style: {}, disabled: false, kids: [], attrs: {},
    append(...k) { this.kids.push(...k) }, replaceChildren(...k) { this.kids = k }, setAttribute(k, v) { this.attrs[k] = v },
    addEventListener: (t, f) => { on[t] = f }, click() { if (!this.disabled) return on.click?.() } }
}
const all = (e) => [e, ...e.kids.flatMap(all)]
const settle = () => new Promise((r) => setTimeout(r, 5))
const A = { sha256: 'a'.repeat(64), name: 'Fox.glb', bytes: 1048576, url: '/api/models/a.glb' }
const B = { sha256: 'b'.repeat(64), name: '<b>Man</b>.glb', bytes: 2097152, url: '/api/models/b.glb' }

function harness({ answers = {} } = {}) {
  let files = [A, B]
  const calls = [], used = [], toggle = el(), box = el()
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body })
  const fetchFn = async (path, { method }) => {
    calls.push(`${method} ${path}`)
    const own = answers[`${method} ${path}`]
    if (own) return own()
    if (method === 'DELETE') { files = files.filter((f) => !path.endsWith(f.sha256)); return reply(200, {}) }
    if (path.endsWith('/uses')) return reply(200, { worlds: ['Shed'], others: 0 })
    return reply(200, { files, usedBytes: files.reduce((n, f) => n + f.bytes, 0), limitBytes: 262144000 })
  }
  const list = createStoredFiles({ elements: { toggle, box }, deps: { createElement: el, fetchFn, use: (f) => used.push(f) } })
  list.sync({ shown: true, busy: false })
  return { list, toggle, box, calls, used, reply, text: () => all(box).map((e) => e.textContent).filter(Boolean).join('|'),
    button: (cls, i = 0) => all(box).filter((e) => e.className === cls)[i] }
}

test('nothing is asked of the server until it is opened; then names, sizes and the space used', async () => {
  const h = harness()
  assert.equal(h.calls.length, 0)
  h.toggle.click(); await settle()
  assert.match(h.text(), /3\.0 MB of 250 MB used\|Fox\.glb\| 1\.0 MB/)
  assert.match(h.text(), /<b>Man<\/b>\.glb/, 'a name is text')
  h.button('sf-use', 0).click()
  assert.deepEqual(h.used, [A])
  assert.equal(h.list.isOpen, false)
})

test('Delete asks first and says where it is used; Keep keeps it; Delete deletes that one', async () => {
  const h = harness()
  h.toggle.click(); await settle()
  h.button('sf-delete', 0).click()
  assert.equal(h.button('sf-yes'), undefined, 'no Delete before the answer')
  await settle()
  assert.match(h.text(), /Still used in Shed/)
  h.button('sf-no').click()
  assert.ok(!h.calls.some((c) => c.startsWith('DELETE')))
  h.button('sf-delete', 1).click(); await settle()
  h.button('sf-yes').click(); await settle()
  assert.ok(h.calls.includes(`DELETE /api/models/${B.sha256}`))
  assert.match(h.text(), /1\.0 MB of/)
  assert.doesNotMatch(h.text(), /Man/)
})

test('where it is used can’t be found out: said, and no Delete is offered', async () => {
  const h = harness({ answers: { [`GET /api/models/${A.sha256}/uses`]: () => { throw new Error('off') } } })
  h.toggle.click(); await settle()
  h.button('sf-delete', 0).click(); await settle()
  assert.match(h.text(), /didn’t answer/)
  assert.equal(h.button('sf-yes'), undefined)
})

test('the card closing shuts it, and a late answer opens nothing; busy turns its buttons off', async () => {
  const h = harness()
  h.toggle.click(); h.list.sync({ shown: false, busy: false }); await settle()
  assert.equal(h.box.kids.length, 0)
  h.list.sync({ shown: true, busy: false }); h.toggle.click(); await settle()
  h.list.sync({ shown: true, busy: true })
  assert.equal(h.button('sf-use').disabled, true)
})

test('deleteQuestion: deleted from one’s own worlds, only stops showing in others’', () => {
  assert.equal(deleteQuestion({ worlds: ['Shed'], others: 0 }), 'Still used in Shed. It will be deleted from there. Delete it? This can’t be undone.')
  assert.match(deleteQuestion({ worlds: [], others: 0 }), /^No world uses this file\. Delete it\?/)
  assert.match(deleteQuestion({ worlds: ['A', 'B'], others: 1 }), /in A and B\. It will be deleted from there\. Someone else’s world uses it too\. It will stop showing there\./)
  assert.match(deleteQuestion({ worlds: ['A', 'B', 'C', 'D'], others: 2 }), /in A, B and 2 more of your worlds\..*2 other people’s worlds use it too/)
})
