// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.

/**
 * model-files.js — uploaded model files (devtasks/PREBRIEF-model-upload.md §3.2).
 *
 * One copy per distinct file, named by its SHA-256, in `models/` beside the
 * database; the `model_files` table says whose each one is. Only `.glb` is
 * stored. A file's address is `/api/models/<sha256>.glb`, an ordinary
 * root-relative model URL, so nothing in the protocol knows about uploads.
 *
 * The limits hold with several uploads under way: each reserves its bytes
 * before any are read (one process owns the database, `server-lock.js`), and
 * the last check, the rename and the row happen in one synchronous step.
 */

import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, mkdirSync, readdirSync, renameSync, rmSync, statSync, statfsSync } from 'node:fs'
import { open, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const MiB = 1024 * 1024

/** MU-D2. `fileBytes` is the loader's own per-model limit (`MODEL_LIMITS.modelBytes`). */
export const MODEL_FILE_LIMITS = Object.freeze({
  fileBytes: 25 * MiB,
  userBytes: 250 * MiB,
  totalBytes: 10 * 1024 * MiB,
  minFreeBytes: 2 * 1024 * MiB,   // what is always left free on the disk
  userUploads: 2,                 // under way at once, for one account
  jsonBytes: 10 * MiB,            // a file's JSON is read whole, in the process that runs the worlds
  idleMs: 20_000,                 // an upload may be silent this long,
  bytesPerSecond: 32 * 1024,      // and after that long must have come at least this fast
  orphanMs: 30 * 24 * 3600_000,   // a file on no account is cleared at start once this old
})

export const MODEL_FILE_NAME_MAX = 200

const SLOW = Symbol('slow')
const PART = '.part'
const FILE_PATH = /^\/api\/models\/([0-9a-f]{64})\.glb$/

/** The hash a file's address names, or null. */
export function modelFileHash(pathname) {
  return FILE_PATH.exec(pathname)?.[1] ?? null
}

const OWN_PATH = /^\/api\/models\/([0-9a-f]{64})(\/uses)?$/

/** `/api/models/<sha256>` and `…/uses`, the owner's own routes: `{ sha256, uses }`, or null. */
export function ownModelFile(pathname) {
  const m = OWN_PATH.exec(pathname)
  return m && { sha256: m[1], uses: m[2] !== undefined }
}

/** Where the files go for a database file. */
export function modelFilesDir(dbPath) {
  return join(dirname(dbPath), 'models')
}

const REFUSALS = {
  'too-large':    [413, 'The file is larger than 25 MB'],
  'user-full':    [409, 'Your space for uploaded models is full'],
  'server-full':  [507, 'The server has no room for more models just now'],
  'busy':         [429, 'Two of your uploads are already under way'],
  'not-glb':      [400, 'The file is not a .glb model, or is damaged'],
  'no-length':    [411, 'The upload didn’t say how large it is'],
  'slow':         [408, 'The upload was too slow. Try again on a better connection'],
  'deleting':     [409, 'This file is being deleted. Try again in a moment'],
  'incomplete':   [400, 'The upload was cut off'],
  'failed':       [500, 'The file could not be saved'],
}

function refuse(reason) {
  const [status, error] = REFUSALS[reason]
  return { ok: false, reason, status, error }
}

/** A name to show: one line, no control characters, not too long. */
export function cleanFileName(name) {
  const text = String(name ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, '').trim()
  return [...text].slice(0, MODEL_FILE_NAME_MAX).join('') || 'model.glb'
}

/** Are these the first 20 bytes of a `total`-byte GLB 2 whose JSON chunk fits? */
export function glbHeaderOk(head, total) {
  if (head.length < 20 || total < 20) return false
  return head.readUInt32LE(0) === 0x46546c67 &&      // 'glTF'
    head.readUInt32LE(4) === 2 &&
    head.readUInt32LE(8) === total &&
    head.readUInt32LE(16) === 0x4e4f534a &&          // 'JSON'
    head.readUInt32LE(12) <= total - 20
}

/**
 * Is this a whole GLB: its chunks exactly fill it, the first is JSON for glTF 2, at
 * most one BIN follows, and its own buffer fits in that? (Duet's S-6: a header
 * alone let the site keep any bytes at all.)
 */
export function glbLayoutOk(bytes, { jsonBytes = MODEL_FILE_LIMITS.jsonBytes } = {}) {
  if (!glbHeaderOk(bytes, bytes.length)) return false
  const jsonLength = bytes.readUInt32LE(12)
  if (jsonLength > jsonBytes) return false
  let at = 20 + jsonLength, bin = -1
  while (at < bytes.length) {
    if (at + 8 > bytes.length || bin !== -1 || bytes.readUInt32LE(at + 4) !== 0x004e4942) return false
    bin = bytes.readUInt32LE(at)
    at += 8 + bin
  }
  if (at !== bytes.length) return false
  let json
  try { json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)) } catch { return false }
  if (typeof json?.asset?.version !== 'string' || !json.asset.version.startsWith('2')) return false
  const buffers = json.buffers ?? []
  if (!Array.isArray(buffers)) return false
  return buffers.every((b, i) => typeof b?.uri === 'string' || (i === 0 && Number.isSafeInteger(b?.byteLength) && b.byteLength <= Math.max(bin, 0)))
}

/**
 * @param {object} args
 * @param {{ database: import('better-sqlite3').Database }} args.db
 * @param {string} args.dir
 * @param {(worldId: string) => object|null} [args.getWorldHost]  an open world, which may be ahead of its saved copy
 * @param {Partial<typeof MODEL_FILE_LIMITS>} [args.limits]
 * @param {(line: string) => void} [args.log]
 */
export function createModelFiles({ db, dir, getWorldHost = () => null, limits: given = {}, log = (line) => console.error(line) }) {
  const limits = { ...MODEL_FILE_LIMITS, ...given }
  const { database } = db
  const pending = new Map()   // userId → { bytes, count }
  let pendingTotal = 0
  const deleting = new Set()  // `userId sha256` while its objects are being taken out
  let ready = false

  // A folder that can't be made stops uploads, not the world server.
  try {
    mkdirSync(dir, { recursive: true, mode: 0o750 })
    for (const name of readdirSync(dir)) if (name.endsWith(PART)) rmSync(join(dir, name), { force: true })
    ready = true
  } catch (error) {
    log(`[models] uploads are off: ${error.message}`)
  }

  const pathOf = (sha256) => join(dir, `${sha256}.glb`)
  const q = {
    userSum: database.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM model_files WHERE user_id = ?'),
    totalSum: database.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM (SELECT MAX(bytes) AS bytes FROM model_files GROUP BY sha256)'),
    mine: database.prepare('SELECT 1 FROM model_files WHERE user_id = ? AND sha256 = ?'),
    anyone: database.prepare('SELECT 1 FROM model_files WHERE sha256 = ?'),
    insert: database.prepare('INSERT INTO model_files (user_id, sha256, name, bytes, created_at) VALUES (?, ?, ?, ?, ?)'),
    worlds: database.prepare('SELECT id, name, slug, document FROM worlds WHERE owner_user_id = ? ORDER BY name'),
    remove: database.prepare('DELETE FROM model_files WHERE user_id = ? AND sha256 = ?'),
    list: database.prepare('SELECT sha256, name, bytes, created_at FROM model_files WHERE user_id = ? ORDER BY created_at DESC, sha256'),
  }

  // Left by a crash between a file and its row. Young ones stay: after an older
  // database is put back, they are the uploads it doesn't know of.
  if (ready) {
    for (const name of readdirSync(dir)) {
      const sha256 = /^([0-9a-f]{64})\.glb$/.exec(name)?.[1]
      try {
        if (sha256 && !q.anyone.get(sha256) && Date.now() - statSync(join(dir, name)).mtimeMs > limits.orphanMs) rmSync(join(dir, name), { force: true })
      } catch (error) { log(`[models] ${name} could not be cleared: ${error.message}`) }
    }
  }

  function onDisk(sha256) {
    try { return statSync(pathOf(sha256)) } catch { return null }
  }

  function freeBytes() {
    try { const s = statfsSync(dir); return s.bavail * s.bsize } catch { return 0 }
  }

  /** Room for `bytes` beside what is stored and what is on its way? */
  function roomFor(userId, bytes) {
    if (q.userSum.get(userId).n + (pending.get(userId)?.bytes ?? 0) + bytes > limits.userBytes) return 'user-full'
    if (q.totalSum.get().n + pendingTotal + bytes > limits.totalBytes) return 'server-full'
    if (freeBytes() - pendingTotal - bytes < limits.minFreeBytes) return 'server-full'
    return null
  }

  function reserve(userId, bytes) {
    const mine = pending.get(userId) ?? { bytes: 0, count: 0 }
    pending.set(userId, { bytes: mine.bytes + bytes, count: mine.count + 1 })
    pendingTotal += bytes
    let done = false
    return () => {
      if (done) return
      done = true
      pendingTotal -= bytes
      const now = pending.get(userId)
      if (now.count === 1) pending.delete(userId)
      else pending.set(userId, { bytes: now.bytes - bytes, count: now.count - 1 })
    }
  }

  /**
   * Take one upload. `body` is any async iterable of Buffers. `declared` is its
   * Content-Length, and must be there: it is what the reservation holds, and the
   * body may not run past it. Nothing else keeps the disk's limits while files are
   * still arriving (Duet's M-1).
   *
   * @returns {Promise<{ ok: true, created: boolean, file: object }
   *   | { ok: false, reason: string, status: number, error: string }>}
   */
  async function receive(userId, { body, name, declared = null }) {
    if (!ready) return refuse('failed')
    if (!Number.isSafeInteger(declared) || declared < 0) return refuse('no-length')
    if (declared > limits.fileBytes) return refuse('too-large')
    if ((pending.get(userId)?.count ?? 0) >= limits.userUploads) return refuse('busy')
    const full = roomFor(userId, declared)
    if (full) return refuse(full)
    const release = reserve(userId, declared)

    const part = join(dir, `${randomUUID()}${PART}`)
    let handle = null
    try {
      handle = await open(part, 'wx', 0o640)
      const hash = createHash('sha256')
      let head = Buffer.alloc(0)
      let total = 0
      const chunks = body[Symbol.asyncIterator]()
      const began = Date.now()
      try {
        for (;;) {
          const step = await inTime(chunks.next(), limits.idleMs)
          if (step === SLOW) return refuse('slow')
          if (step.done) break
          const chunk = step.value
          total += chunk.length
          if (total > declared) return refuse('incomplete')
          const ms = Date.now() - began
          if (ms > limits.idleMs && total < declared && total < ms / 1000 * limits.bytesPerSecond) return refuse('slow')
          if (head.length < 20) head = Buffer.concat([head, chunk.subarray(0, 20 - head.length)])
          if (head.length >= 4 && head.readUInt32LE(0) !== 0x46546c67) return refuse('not-glb')
          hash.update(chunk)
          await handle.writeFile(chunk)
        }
      } catch (error) {
        if (error?.code === 'ENOSPC') return refuse('server-full')
        if (error?.syscall === 'write') throw error
        return refuse('incomplete')
      }
      if (total !== declared) return refuse('incomplete')
      if (!glbHeaderOk(head, total)) return refuse('not-glb')
      await handle.sync()
      await handle.close()
      handle = null
      if (!glbLayoutOk(await readFile(part), limits)) return refuse('not-glb')
      release()   // from here to the row nothing else runs
      return keep(userId, { part, sha256: hash.digest('hex'), name: cleanFileName(name), bytes: total })
    } catch (error) {
      log(`[models] an upload failed: ${error.message}`)
      return refuse('failed')
    } finally {
      release()
      await handle?.close().catch(() => {})
      rmSync(part, { force: true })
    }
  }

  /** `promise`, or SLOW after `ms`. */
  async function inTime(promise, ms) {
    let timer
    promise.catch(() => {})   // it may fail long after nobody waits for it
    try { return await Promise.race([promise, new Promise((r) => { timer = setTimeout(r, ms, SLOW) })]) } finally { clearTimeout(timer) }
  }

  /** The last check, the file's place and its row: synchronous, so nothing comes between them. */
  function keep(userId, { part, sha256, name, bytes }) {
    if (deleting.has(`${userId} ${sha256}`)) return refuse('deleting')
    const had = Boolean(q.mine.get(userId, sha256))
    if (!had) {
      const full = roomFor(userId, bytes)
      if (full) return refuse(full)
    }
    // Put back when it is missing or damaged; otherwise the copy that is there serves.
    if (onDisk(sha256)?.size !== bytes) renameSync(part, pathOf(sha256))
    if (!had) {
      try {
        q.insert.run(userId, sha256, name, bytes, new Date().toISOString())
      } catch (error) {
        if (!q.anyone.get(sha256)) rmSync(pathOf(sha256), { force: true })
        throw error
      }
    }
    return { ok: true, created: !had, file: { sha256, name, bytes, url: `/api/models/${sha256}.glb` } }
  }

  return {
    limits,
    get ready() { return ready },
    receive,
    /** What one account has stored, and what it may. */
    list(userId) {
      return {
        files: q.list.all(userId).map((r) => ({
          sha256: r.sha256, name: r.name, bytes: r.bytes, createdAt: r.created_at, url: `/api/models/${r.sha256}.glb`,
          there: onDisk(r.sha256)?.size === r.bytes,   // false: a database put back without its files
        })),
        usedBytes: q.userSum.get(userId).n,
        limitBytes: limits.userBytes,
        fileLimitBytes: limits.fileBytes,
      }
    },
    /**
     * The asker's own worlds that use a file, by id and name. An open world answers
     * for itself. `urls` are the file's addresses: its path, and the whole address on
     * this site. Null if the file isn't the asker's.
     */
    uses(userId, sha256, urls) {
      if (!q.mine.get(userId, sha256)) return null
      const quoted = urls.map((u) => JSON.stringify(u))
      const out = []
      for (const r of q.worlds.iterate(userId)) {
        const som = getWorldHost(r.id)?.world.som
        const used = som ? som.nodes.some((n) => urls.includes(n.extras?.atrium?.model?.url)) : quoted.some((u) => r.document.includes(u))
        if (used) out.push({ id: r.id, name: r.name || r.slug })
      }
      return out
    },
    /** Hold a file against uploads while it is being deleted: the release, or null if it is held already. */
    holdForDelete(userId, sha256) {
      const key = `${userId} ${sha256}`
      if (deleting.has(key)) return null
      deleting.add(key)
      return () => deleting.delete(key)
    },
    /** Takes a file off an account; the file itself goes with its last owner. */
    remove(userId, sha256) {
      if (q.remove.run(userId, sha256).changes === 0) return false
      if (!q.anyone.get(sha256)) {
        try { rmSync(pathOf(sha256), { force: true }) } catch (error) { log(`[models] ${sha256} could not be deleted: ${error.message}`) }
      }
      return true
    },
    /** `{ bytes, stream() }` for a stored file, or null. */
    read(sha256) {
      const stat = q.anyone.get(sha256) ? onDisk(sha256) : null   // on no account: deleted, whatever is on the disk
      return stat?.isFile() ? { bytes: stat.size, stream: () => createReadStream(pathOf(sha256)) } : null
    },
  }
}
