// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * stored-files.js — "Your files" on the Model card (model-upload MU-D3): what this
 * account has uploaded, to add again or to delete.
 *
 * Delete asks first, in the row, and says which worlds the objects made from it will go from too. Names
 * are other people's text as far as this page knows: `textContent` only.
 */

import { MODELS_PATH, UPLOAD_TEXT } from './model-upload.js'

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`

async function ask(path, { method = 'GET', fetchFn }) {
  try {
    const res = await fetchFn(path, { method, cache: 'no-store' })
    const body = await res.json().catch(() => null)
    if (res.ok) return { ok: true, body }
    return { ok: false, status: res.status, body, message: res.status === 401 ? UPLOAD_TEXT.signedOut : body?.error ?? 'The server didn’t answer. Try again.' }
  } catch { return { ok: false, message: 'The server didn’t answer. Try again.' } }
}

/**
 * What Delete asks. Objects in one's own worlds go with the file. Other people's
 * worlds aren't touched or looked into: a copy there may stop showing, or may not,
 * if someone else has uploaded the same file.
 */
export function deleteQuestion(worlds = []) {
  const names = worlds.map((w) => w.name)
  const places = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more of your worlds`] : names
  const used = places.length === 0 ? 'None of your worlds uses this file.'
    : `Still used in ${places.length === 1 ? places[0] : `${places.slice(0, -1).join(', ')} and ${places.at(-1)}`}. It will be deleted from there.`
  return `${used} Copies in other people’s worlds may stop showing. Delete it? This can’t be undone.`
}

/**
 * @param {object} args
 * @param {{ toggle: object, box: object }} args.elements
 * @param {object} args.deps
 * @param {(file: object) => void} args.deps.use          "Add" on a row
 * @param {(tag: string) => object} [args.deps.createElement]
 * @param {typeof fetch} [args.deps.fetchFn]
 */
export function createStoredFiles({ elements, deps }) {
  const create = deps.createElement ?? ((tag) => document.createElement(tag))
  const fetchFn = deps.fetchFn ?? ((...args) => globalThis.fetch(...args))
  const state = { shown: false, open: false, busy: false, list: null, message: '', asking: null }
  let turn = 0   // a late answer to a closed or reloaded list changes nothing

  function el(tag, text, className, onClick) {
    const e = create(tag)
    if (text) e.textContent = text
    if (className) e.className = className
    if (onClick) { e.type = 'button'; e.addEventListener('click', onClick); e.disabled = state.busy }
    return e
  }

  function row(file) {
    const r = el('div', '', 'sf-row')
    const said = el('span', '', 'sf-name')
    said.append(el('span', file.name), el('span', ` ${mb(file.bytes)}`, 'sf-size'))
    if (state.asking?.sha256 !== file.sha256) {
      if (file.there === false) {   // its row came back from a backup without the file itself
        said.append(el('div', 'The file itself is missing. Choose it from your device again to put it back.', 'sf-gone'))
        r.append(said)
      } else r.append(said, el('button', 'Use', 'sf-use', () => { shut(); deps.use(file) }))
      r.append(el('button', 'Delete…', 'sf-delete', () => askDelete(file)))
      return r
    }
    r.append(said)
    r.append(el('div', state.asking.question, 'sf-ask'))
    if (state.asking.ready) r.append(el('button', 'Delete', 'sf-yes', () => remove(file)))
    if (!state.asking.deleting) r.append(el('button', 'Keep', 'sf-no', () => { turn += 1; state.asking = null; render() }))
    return r
  }

  function render() {
    elements.toggle.style.display = state.shown ? '' : 'none'
    elements.toggle.disabled = state.busy
    elements.toggle.textContent = state.open ? 'Hide your files' : 'Your files…'
    elements.toggle.setAttribute('aria-expanded', String(state.open))
    elements.box.style.display = state.open ? '' : 'none'
    if (!state.open) { elements.box.replaceChildren(); return }
    const parts = []
    if (state.message) parts.push(el('div', state.message, 'sf-message'))
    if (state.list) {
      parts.push(el('div', state.list.files.length === 0 ? 'Nothing uploaded yet.' : `${mb(state.list.usedBytes)} of ${Math.round(state.list.limitBytes / (1024 * 1024))} MB used`, 'sf-total'))
      const rows = el('div', '', 'sf-rows')
      rows.append(...state.list.files.map(row))
      parts.push(rows)
    }
    elements.box.replaceChildren(...parts)
  }

  async function load() {
    const mine = ++turn
    if (!state.list) state.message = 'Loading…'
    render()
    const got = await ask(MODELS_PATH, { fetchFn })
    if (mine !== turn) return
    state.message = got.ok ? '' : got.message
    if (got.ok) state.list = got.body
    render()
  }

  async function askDelete(file) {
    const mine = ++turn
    state.message = ''
    state.asking = { sha256: file.sha256, question: 'Looking for worlds that use it…', ready: false }
    render()
    const got = await ask(`${MODELS_PATH}/${file.sha256}/uses`, { fetchFn })
    if (mine !== turn) return
    state.asking = got.ok
      ? { sha256: file.sha256, worlds: got.body.worlds, question: deleteQuestion(got.body.worlds), ready: true }
      : { sha256: file.sha256, question: got.message, ready: false }
    render()
  }

  async function remove(file) {
    const mine = ++turn
    const named = (state.asking.worlds ?? []).map((w) => w.id).join(',')
    state.asking = { ...state.asking, question: 'Deleting…', ready: false, deleting: true }
    render()
    const got = await ask(`${MODELS_PATH}/${file.sha256}?worlds=${named}`, { method: 'DELETE', fetchFn })
    if (mine !== turn) return
    if (got.status === 409 && got.body?.worlds) {   // it is used in more worlds than the question said: ask again
      state.asking = { sha256: file.sha256, worlds: got.body.worlds, question: deleteQuestion(got.body.worlds), ready: true }
      render()
      return
    }
    state.asking = null
    await load()
    if (!got.ok && got.status !== 404) { state.message = got.message; render() }
  }

  function shut() {
    turn += 1
    Object.assign(state, { open: false, list: null, message: '', asking: null })
    render()
  }

  elements.toggle.addEventListener('click', () => {
    if (state.open) { shut(); return }
    state.open = true
    load()
  })
  render()

  return {
    /** The Model form's say, at each of its renders: is there a list to offer, and is it busy? */
    sync({ shown, busy }) {
      if (shown === state.shown && busy === state.busy) return
      state.shown = shown
      state.busy = busy
      if (!shown) shut()
      else render()
    },
    get isOpen() { return state.open },
  }
}
