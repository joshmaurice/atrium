// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * model-form.js — the Model form's logic, with no DOM of its own (Phase 3
 * step 3a: Z7).
 *
 * `app.js` is wiring only: it hands this module the elements (real ones in the
 * page, fake ones in the tests), the client calls (`addNode`, `structure`,
 * `undo`), the placement and the name rules, and the panel refreshers. Every
 * decision — when Save is enabled, what a Check leaves behind, what the
 * descriptor holds, what a rejection does — lives here and is tested without a
 * browser.
 *
 * The save path is exactly the palette's (P8/Z7): a structural request through
 * `structure.begin('add', seq, { name, descriptor, model: true })`, recorded in
 * the undo engine by `undo.registerAdd(seq, { name, duplicate: false })`, and
 * answered through `onStructureAnswer`. The Model button has no `data-kind`:
 * the palette handler would throw on an unknown kind.
 */

import { modelUrlProblem, modelReasonText, MODEL_URL_MAX } from '@atrium/client/model-spec'
import { hangPicture } from './picture.js'

/** The default name when the URL has no file name of its own (Z7). */
export const DEFAULT_MODEL_NAME = 'Model'

/** How much of the URL the panel row shows (Z7: middle-truncated). */
export const URL_DISPLAY_CHARS = 44

/** The privacy note (L12) — kept here so both the page and its test use one copy. */
export const PRIVACY_NOTE = "Visitors' browsers download this file from its host, which sees their IP addresses."

/** model-upload §3.1 — what takes the privacy note's place for a file. */
export const FILE_NOTE = 'Upload only what you may share. Anyone who has the file’s address can download it.'

/** pictures-notes P3 — before anything is chosen or typed: what the card takes. */
export const KINDS_NOTE = 'A picture (such as a JPEG or PNG), a 3D model (a .glb, or a .zip with a glTF in it), or a text file (.txt or .md), which becomes a note.'
export const KINDS_NOTE_CLASSIC = 'A picture (such as a JPEG or PNG), or a 3D model (a .glb, or a .zip with a glTF in it).'

/** A file's name without its extension, `Model` if there is none. */
export function modelNameFromFile(name) {
  return String(name ?? '').replace(/\.[^.]*$/, '').trim() || DEFAULT_MODEL_NAME
}

/**
 * The name a URL suggests: its file name without the extension, `Model` if
 * there is none (Z7). The caller makes it free and cuts it to the name rules.
 */
export function modelNameFromUrl(url) {
  let path = String(url ?? '').split('?')[0].split('#')[0]
  const cut = path.lastIndexOf('/')
  if (cut >= 0) path = path.slice(cut + 1)
  const dot = path.lastIndexOf('.')
  if (dot > 0) path = path.slice(0, dot)
  const name = path.trim()
  return name || DEFAULT_MODEL_NAME
}

/** `abcdef…wxyz`, keeping both ends visible (Z7's panel row). */
export function middleTruncate(text, max = URL_DISPLAY_CHARS) {
  const value = String(text ?? '')
  if (value.length <= max) return value
  const front = Math.ceil((max - 1) / 2)
  const back = Math.floor((max - 1) / 2)
  return `${value.slice(0, front)}…${value.slice(value.length - back)}`
}

/** A successful Check's result, as the form holds it. `picture`: the file says it is one; `preview`: its image. */
export function checkResult({ vertices = 0, bytes = 0, bounds = null, sha256 = null, kind = 'glb', picture = false, preview = null } = {}) {
  return { vertices, bytes, bounds, sha256, kind, picture, preview }
}

/** “Loaded: 12,400 vertices, 3.1 MB” (L9); a picture's own size (`size`), if the file is one. */
export function checkSummary(result, was = null, size = null) {
  const vertices = Number(result?.vertices ?? 0).toLocaleString('en-US')
  const mb = (Number(result?.bytes ?? 0) / (1024 * 1024)).toFixed(1)
  if (result?.picture) return `Picture${size ? `, ${size.width} × ${size.height}` : ''}. It takes ${mb} MB here`
  const before = was === null ? '' : ` (made smaller from ${(was / (1024 * 1024)).toFixed(1)} MB)`
  return `Loaded: ${vertices} vertices, ${mb} MB${before}`
}

/**
 * Z7 — the descriptor Save sends. Position and yaw come from the palette's
 * placement; the spec carries the URL, the measured `bounds` and, only when the
 * pin box was on for a checked `.glb`, the `sha256` of the bytes that loaded.
 * A picture is marked as one, opens large at a tap, and hangs above the floor.
 */
export function buildModelDescriptor({ name, position, rotation, url, bounds, sha256 = null, picture = false }) {
  const model = { url, bounds }
  if (sha256) model.sha256 = sha256
  if (picture) return { name, translation: hangPicture(position, bounds), rotation, extras: { atrium: { model, picture: { opens: true } } } }
  return { name, translation: position, rotation, extras: { atrium: { model } } }
}

/**
 * The gate that keeps one form open at a time (Z7). Both forms register a
 * closer; claiming closes whichever form held the gate.
 *
 * Z2 (edit-polish-3, S1) — `closeCurrent()` closes whatever holds the gate, for
 * turning Edit mode off: the panel's forms (the destination form, the Model form
 * and the Library grid) all live in it, and whichever one is open is the one
 * that has to close. The holder is emptied BEFORE its closer runs, so a closer
 * that releases the gate itself (every `close()` does) cannot leave a stale
 * entry behind, and the gate ends up empty either way.
 */
export function createFormGate() {
  const closers = new Map()
  let current = null
  return {
    register(name, close) { closers.set(name, close) },
    claim(name) {
      if (current && current !== name) closers.get(current)?.()
      current = name
    },
    release(name) { if (current === name) current = null },
    /** Z2 — close the form holding the gate, if any; the gate ends empty. */
    closeCurrent() {
      if (current === null) return null
      const name = current
      current = null
      closers.get(name)?.()
      return name
    },
    get current() { return current },
    isOpen: (name) => current === name,
  }
}

/**
 * The Model form (Z7).
 *
 * @param {object} args
 * @param {object} args.elements  `{ form, url, privacy, check, status, pinRow, pin, error, save, cancel }`,
 *   and for a file `{ choose, fileInput, fileName, shrinkRow, shrink }` (model-upload)
 * @param {object} [args.deps]
 * @param {(args: {url: string, worldBaseUrl: string|null}) => Promise<object>} [args.deps.checkModel]
 * @param {() => string|null} [args.deps.worldBaseUrl]
 * @param {() => {position: number[], rotation: number[]}} [args.deps.placement]
 * @param {(text: string) => boolean} [args.deps.isNameFree]
 * @param {(text: string) => string} [args.deps.firstFreeName]
 * @param {(descriptor: object) => number} [args.deps.addNode]
 * @param {(seq: number, pending: object) => void} [args.deps.structureBegin]
 * @param {(seq: number, entry: object) => void} [args.deps.undoRegisterAdd]
 * @param {() => void} [args.deps.refreshActions]
 * @param {(name: string) => void} [args.deps.selectNode]
 * @param {() => boolean} [args.deps.dispatchAllowed]  Edit is on and no edit is
 *   waiting for the server (an undo, a redo, a pending structural request): Save
 *   is offered only then, as the teleporter form and the Library grid do
 *   (grouping, the code check's finding 1). Absent: allowed.
 * @param {() => string|null} [args.deps.uploadProblem]  why no file can be uploaded here, or null
 * @param {(file: File, opts: { shrink: boolean }) => Promise<object>} [args.deps.readFile]      `readModelFile`
 * @param {(read: { name: string, note: { text: string } }) => void} [args.deps.openNote]  a text file's words go to the Note card
 * @param {(image: object|null) => void} [args.deps.showPreview]  a picture's image, before it is added
 * @param {(now: { shown: boolean, busy: boolean }) => void} [args.deps.syncStored]  "Your files" beside it
 * @param {(file: object, opts: object) => Promise<object>} [args.deps.uploadFile]  `uploadModelFile`
 * @param {object} [args.gate]     `createFormGate()`'s object
 * @param {string} [args.name]     this form's name in the gate
 * @param {{ save: string, saving: string, noAnswer: string }} [args.words]  its button's (object-sections §22: "Add")
 */
export function createModelForm({ elements, deps = {}, gate = null, name = 'model', words = { save: 'Save', saving: 'Saving...', noAnswer: 'The world did not answer; try again' } } = {}) {
  const state = {
    open: false,
    url: '',
    checking: false,
    result: null,      // a successful Check
    problem: null,     // `{ reason, message }` from a refused Check
    saving: false,
    waitSeq: null,
    error: null,
    pinned: false,
    // S3 (round 6) — the Check's generation. Editing the URL, Cancel, closing
    // the form and a world change all end the check in flight; a result that
    // arrives afterwards is ignored (round 5 let a late `old.glb` result land
    // on `new.glb` — Save stayed enabled for a URL that had never been checked).
    generation: 0,
    // model-upload — a file in the address's place: `readModelFile`'s result, and
    // `sent` once the server has it. Nothing is sent before Save.
    file: null,
    chosen: null,      // { source, shrink, canShrink }: what was picked, and the box for smaller textures
    uploading: null,   // { controller, fraction } while it is on its way
  }

  const show = (element, visible) => { if (element) element.style.display = visible ? '' : 'none' }
  const text = (element, value) => { if (element) element.textContent = value ?? '' }

  /**
   * Z2 — is the URL box the focused element? The box mirrors `state.url` on every
   * render EXCEPT while the owner is typing in it (a render that overwrote a
   * half-typed URL would move the caret). Read through the element's own
   * `ownerDocument`, so the page's element and a test's fake one both work.
   */
  function urlHasFocus() {
    const element = elements.url
    if (!element) return false
    const doc = element.ownerDocument ?? (typeof document === 'undefined' ? null : document)
    return doc?.activeElement === element
  }

  function problemText(problem) {
    if (!problem) return ''
    return problem.message || problem.reason || 'the model could not be loaded'
  }

  /** Everything the elements show is decided here, once. */
  function render() {
    show(elements.form, state.open)
    if (elements.privacy) text(elements.privacy, state.file ? FILE_NOTE : state.url.trim() ? PRIVACY_NOTE : deps.openNote ? KINDS_NOTE : KINDS_NOTE_CLASSIC)
    show(elements.error, Boolean(state.error))
    text(elements.error, state.error ?? '')
    // Z2 — the box always shows the form's URL. Nothing wrote it before, so a
    // reset (Edit off, a reconnect, a world load) left the old URL on screen
    // while the form's state was empty.
    if (elements.url && !urlHasFocus()) elements.url.value = state.url

    const noUpload = deps.uploadProblem?.() ?? null
    if (elements.choose) {
      elements.choose.disabled = !state.open || state.saving || Boolean(state.uploading) || noUpload !== null
    }
    deps.syncStored?.({ shown: state.open && noUpload === null, busy: state.checking || state.saving || Boolean(state.uploading) })
    show(elements.fileName, Boolean(state.file || noUpload))
    text(elements.fileName, state.file ? state.file.name : noUpload ?? '')

    const status = state.uploading ? `Uploading… ${Math.floor(state.uploading.fraction * 100)}%`
      : state.checking ? 'Checking…'
        : state.result ? [checkSummary(state.result, state.file?.was ?? null, state.file?.picture ?? null), state.file?.note].filter(Boolean).join('. ')
          : state.problem ? problemText(state.problem)
            : ''
    show(elements.status, Boolean(status))
    text(elements.status, status)

    deps.showPreview?.(state.result?.preview ?? null)

    // The pin box shows only after a `.glb` has checked out (L9/Z7).
    const canPin = Boolean(state.result) && state.result.kind === 'glb' && !state.file   // a file is always pinned
    show(elements.pinRow, canPin)
    if (elements.pin) {
      elements.pin.checked = canPin ? state.pinned : false
      elements.pin.disabled = !canPin
    }

    show(elements.shrinkRow, Boolean(state.chosen?.canShrink))
    if (elements.shrink) {
      elements.shrink.checked = state.chosen?.shrink ?? true
      elements.shrink.disabled = state.checking || state.saving || Boolean(state.uploading)
    }
    show(elements.check, !state.file)   // choosing a file checks it
    if (elements.check) elements.check.disabled = !state.open || state.checking || state.saving
    if (elements.save) {
      elements.save.disabled = !canSave()
      elements.save.textContent = state.saving ? words.saving : words.save
      elements.save.title = state.open && !state.saving && !state.uploading && !dispatchAllowed() ? 'Wait for the edit in progress to finish' : ''
    }
    if (elements.cancel) elements.cancel.disabled = Boolean(state.saving)
    if (elements.url) elements.url.disabled = Boolean(state.saving || state.uploading)
  }

  function dispatchAllowed() {
    return deps.dispatchAllowed ? deps.dispatchAllowed() === true : true
  }

  function canSave() {
    return state.open && Boolean(state.result) && !state.checking && !state.saving && !state.uploading && dispatchAllowed()
  }

  /** The spec Check holds: what Save stores and what the cache is seeded with. */
  function specForSave() {
    if (!state.result) return null
    if (state.file) return { url: state.file.url, bounds: state.result.bounds, sha256: state.file.sha256 }
    return {
      url: state.url,
      bounds: state.result.bounds,
      sha256: state.pinned && state.result.kind === 'glb' ? state.result.sha256 : null,
    }
  }

  /** The file goes, and its upload with it. */
  function dropFile() {
    const upload = state.uploading
    state.uploading = null
    state.file = null
    state.chosen?.reading.abort()
    state.chosen = null
    upload?.controller.abort()
  }

  /**
   * model-upload — a file was chosen: it takes the address's place, is read here,
   * and goes through the same Check. A second choice, an address typed, or the
   * form closing leaves a late answer with nothing to change (the generation).
   */
  async function chooseFile(chosen, { shrink = true, canShrink = false } = {}) {
    if (!chosen || !state.open || state.saving || state.uploading) return false
    if (elements.url) elements.url.value = ''
    onUrlInput('')
    const generation = state.generation
    const reading = new AbortController()   // stops the reading when the card moves on
    state.chosen = { source: chosen, shrink, canShrink, reading }
    state.checking = true
    render()
    let read
    try { read = await deps.readFile(chosen, { shrink, signal: reading.signal }) } catch { read = { ok: false, message: 'The file couldn’t be read.' } }
    if (state.generation !== generation) return false
    state.checking = false
    state.chosen.canShrink = read.canShrink === true
    if (!read.ok) {
      state.error = read.message
      render()
      return false
    }
    if (read.note) {   // pictures-notes N5 — its words are looked over, and added, on the Note card
      if (!deps.openNote) { state.error = 'A text file can’t be added from here.'; render(); return false }
      close()
      deps.openNote(read)
      return true
    }
    state.file = { ...read, sent: false }
    return check()
  }

  /** One of "Your files": the server has it, so it is checked from there and not sent. */
  function chooseStored({ name, url, sha256 }) {
    if (!state.open || state.saving || state.uploading) return false
    if (elements.url) elements.url.value = ''
    onUrlInput('')
    state.file = { name, url, sha256, bytes: null, was: null, sent: true }
    return check()
  }

  function onUrlInput(value) {
    state.url = value ?? ''
    dropFile()
    // S3/Z5 — editing the URL ends a Check that is in flight: this Check no
    // longer owns `checking` (the generation moved), so nothing else would ever
    // clear it.
    state.generation += 1
    state.checking = false
    // Editing the URL clears the result and disables Save (Z7).
    state.result = null
    state.problem = null
    state.error = null
    state.pinned = false
    // A8 — the held template ends with the result it was measured on.
    deps.onDropResult?.()
    render()
  }

  function urlProblem() {
    if (state.file) return null
    const url = state.url.trim()
    if (!url) return { reason: 'bad-spec', message: 'Enter a model URL' }
    const problem = modelUrlProblem(url)
    // V5 — the raw code (`url-scheme`, `url-chars`) used to be shown in
    // `#model-status`; the owner reads the same plain text the rest of the
    // model rules use.
    if (problem) return { reason: 'bad-spec', message: modelReasonText(problem) }
    if (url.length > MODEL_URL_MAX) return { reason: 'bad-spec', message: modelReasonText('url-length') }
    return null
  }

  /** Z7/L9 — Check runs the client's spec rules first, then the real loader. */
  async function check() {
    if (!state.open || state.checking || state.saving) return
    const problem = urlProblem()
    state.result = null
    state.pinned = false
    if (problem) {
      state.problem = problem
      state.error = problem.message
      render()
      return false
    }

    state.problem = null
    state.error = null
    state.checking = true
    // S3 — this Check's generation: a result that arrives after the URL was
    // edited, Cancel, a close or a world change is ignored, and the reference it
    // took is given back (`onDropResult`).
    const generation = ++state.generation
    render()
    try {
      const result = await deps.checkModel?.({
        url: state.file ? state.file.url : state.url.trim(),
        worldBaseUrl: deps.worldBaseUrl?.() ?? null,
        ...(state.file?.bytes ? { bytes: state.file.bytes } : {}),
      })
      // Z5/L6a — a result whose generation is no longer current changes NOTHING:
      // no `onDropResult` (the reference was already given back when the
      // generation moved — an edit, Cancel, a close or the world), no `checking`,
      // no render. Round 6 called `onDropResult` again here and then cleared
      // `checking` in `finally`, so a stale result could release a reference a
      // NEWER Check was still holding.
      if (state.generation !== generation) return false
      if (result?.ok) {
        state.result = checkResult(result)
      } else {
        state.problem = { reason: result?.reason ?? 'network', message: result?.message ?? null }
      }
    } catch (error) {
      // Z5 — a stale ERROR changes nothing either.
      if (state.generation !== generation) return false
      state.problem = { reason: 'network', message: error?.message ?? null }
    } finally {
      // Z5 — `finally` resets `checking` and renders only while this Check is
      // still the current one; a newer Check owns both.
      if (state.generation === generation) {
        state.checking = false
        render()
      }
    }
    return Boolean(state.result)
  }

  /** Z7 — Save adds the node through the structural path, exactly as a pad does. */
  function save() {
    if (!canSave()) return null
    if (state.file && !state.file.sent) return sendThenAdd()
    return addNow()
  }

  /** model-upload — the server has the file before the world has the object. */
  async function sendThenAdd() {
    const { file } = state
    const upload = { controller: new AbortController(), fraction: 0 }
    state.uploading = upload
    state.error = null
    render()
    let sent
    try {
      sent = await deps.uploadFile(file, {
        signal: upload.controller.signal,
        onProgress: (fraction) => {
          if (state.uploading !== upload) return
          upload.fraction = Math.min(1, Math.max(0, fraction))
          render()
        },
      })
    } catch { sent = { ok: false, message: 'The upload didn’t get through. Try again.' } }
    if (state.uploading !== upload) return null   // cancelled, closed, or another world
    state.uploading = null
    if (!sent.ok) {
      state.error = sent.message
      render()
      return null
    }
    file.sent = true
    if (!canSave()) {   // another edit began meanwhile
      state.error = `The file is uploaded. Press ${words.save} again in a moment.`
      render()
      return null
    }
    return addNow()
  }

  function addNow() {
    const spec = specForSave()
    const suggested = state.file ? modelNameFromFile(state.file.name) : modelNameFromUrl(spec.url)
    const named = deps.firstFreeName?.(suggested) ?? suggested
    if (deps.isNameFree && !deps.isNameFree(named)) {
      state.error = 'No free name for a new model'
      render()
      return null
    }
    const { position, rotation } = deps.placement?.() ?? { position: [0, 0, 0], rotation: [0, 0, 0] }
    const descriptor = buildModelDescriptor({
      name: named, position, rotation, url: spec.url, bounds: spec.bounds, sha256: spec.sha256, picture: state.result.picture,
    })

    let seq
    try {
      seq = deps.addNode?.(descriptor)
    } catch (error) {
      state.error = `Failed to add model: ${error?.message ?? error}`
      state.saving = false
      render()
      return null
    }
    // The answer can't arrive before this returns (one thread).
    deps.structureBegin?.(seq, { name: named, descriptor, model: true })
    deps.undoRegisterAdd?.(seq, { name: named, duplicate: false })
    state.saving = true
    state.waitSeq = seq
    state.error = null
    state.pendingName = named
    render()
    deps.refreshActions?.()
    return { seq, name: named, descriptor }
  }

  /** `onStructureAnswer` for this form's own request (Z7). */
  function onAnswer(seq, status, message) {
    if (state.waitSeq !== seq) return false
    if (status === 'accepted') {
      const name = state.pendingName
      close()
      deps.selectNode?.(name)
      return true
    }
    if (status === 'rejected') {
      // A rejection waiting on this form shows in it. A taken name gets no
      // automatic retry (as for pads).
      state.error = message || 'the model was refused'
    } else {
      state.error = words.noAnswer
    }
    state.saving = false
    state.waitSeq = null
    render()
    deps.refreshActions?.()
    return true
  }

  function open() {
    state.open = true
    state.error = null
    state.saving = false
    state.waitSeq = null
    gate?.claim(name)
    render()
    deps.refreshActions?.()
    return true
  }

  /** Closing while saving forgets the form's wait only: undo still records it. */
  function close() {
    state.open = false
    state.saving = false
    state.waitSeq = null
    state.error = null
    // S3/Z5 — closing the form ends a Check that is in flight, and the form owns
    // `checking` again: the stale Check's `finally` will not touch it.
    state.generation += 1
    state.checking = false
    dropFile()
    // A8 — the Check's held template and its hash end with the form.
    state.result = null
    state.problem = null
    state.pinned = false
    // A8 — the Check's held template ends with the form.
    deps.onDropResult?.()
    gate?.release(name)
    render()
    deps.refreshActions?.()
  }

  function isOpen() { return state.open }

  /** The `world:loaded`/reconnect path: a closed form, nothing half-typed kept. */
  function reset() {
    // V2 (round 2) — the box is cleared HERE, whether or not it holds focus.
    // `render()`'s focus exception guards ordinary renders (a half-typed URL
    // during a Check); a reset that empties the state must not leave the old
    // text on screen, which is what a reset while the owner typed (Edit off, a
    // reconnect, a world change) used to do.
    if (elements.url) elements.url.value = ''
    state.url = ''
    state.result = null
    state.problem = null
    state.error = null
    state.pinned = false
    state.checking = false
    close()
  }

  function wire() {
    elements.url?.addEventListener('input', () => onUrlInput(elements.url.value))
    elements.check?.addEventListener('click', () => { check() })
    elements.save?.addEventListener('click', () => { save() })
    elements.cancel?.addEventListener('click', () => close())
    elements.choose?.addEventListener('click', () => elements.fileInput?.click())
    elements.fileInput?.addEventListener('change', () => {
      const chosen = elements.fileInput.files?.[0] ?? null
      elements.fileInput.value = ''   // so that the same file can be chosen again
      chooseFile(chosen)
    })
    // The box: the same file again, the other way
    elements.shrink?.addEventListener('change', () => {
      if (state.chosen) chooseFile(state.chosen.source, { shrink: Boolean(elements.shrink.checked), canShrink: true })
    })
    elements.pin?.addEventListener('change', () => {
      state.pinned = Boolean(elements.pin.checked)
      render()
    })
    return api
  }

  const api = {
    wire, open, close, isOpen, reset, render,
    check, save, onAnswer, onUrlInput, chooseFile, chooseStored, canSave, specForSave,
    get state() { return state },
    get seq() { return state.waitSeq },
  }

  render()
  return api
}
