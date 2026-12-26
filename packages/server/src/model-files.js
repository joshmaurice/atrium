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
import { open } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const MiB = 1024 * 1024

/** MU-D2. `fileBytes` is the loader's own per-model limit (`MODEL_LIMITS.modelBytes`). */
export const MODEL_FILE_LIMITS = Object.freeze({
  fileBytes: 25 * MiB,
  userBytes: 250 * MiB,
  totalBytes: 10 * 1024 * MiB,
  minFreeBytes: 2 * 1024 * MiB,   // what is always left free on the disk
  userUploads: 2,                 // under way at once, for one account
})

export const MODEL_FILE_NAME_MAX = 200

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
    worlds: database.prepare('SELECT id, owner_user_id AS owner, name, slug, instr(document, ?) > 0 AS saved FROM worlds ORDER BY name'),
    remove: database.prepare('DELETE FROM model_files WHERE user_id = ? AND sha256 = ?'),
    list: database.prepare('SELECT sha256, name, bytes, created_at FROM model_files WHERE user_id = ? ORDER BY created_at DESC, sha256'),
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
   * Take one upload. `body` is any async iterable of Buffers; `declared` its
   * Content-Length, used only to refuse early and to size the reservation.
   *
   * @returns {Promise<{ ok: true, created: boolean, file: object }
   *   | { ok: false, reason: string, status: number, error: string }>}
   */
  async function receive(userId, { body, name, declared = null }) {
    if (!ready) return refuse('failed')
    const size = Number.isSafeInteger(declared) && declared >= 0 ? declared : null
    if (size !== null && size > limits.fileBytes) return refuse('too-large')
    if ((pending.get(userId)?.count ?? 0) >= limits.userUploads) return refuse('busy')
    // With no size given, only what is left can be reserved: the count is checked again at the end.
    const reserved = size ?? 0
    const full = roomFor(userId, reserved)
    if (full) return refuse(full)
    const release = reserve(userId, reserved)

    const part = join(dir, `${randomUUID()}${PART}`)
    let handle = null
    try {
      handle = await open(part, 'wx', 0o640)
      const hash = createHash('sha256')
      let head = Buffer.alloc(0)
      let total = 0
      try {
        for await (const chunk of body) {
          total += chunk.length
          if (total > limits.fileBytes) return refuse('too-large')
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
      if (size !== null && total !== size) return refuse('incomplete')
      if (!glbHeaderOk(head, total)) return refuse('not-glb')
      await handle.sync()
      await handle.close()
      handle = null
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

  /** The last check, the file's place and its row: synchronous, so nothing comes between them. */
  function keep(userId, { part, sha256, name, bytes }) {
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
        })),
        usedBytes: q.userSum.get(userId).n,
        limitBytes: limits.userBytes,
        fileLimitBytes: limits.fileBytes,
      }
    },
    /**
     * Where a file is used: the asker's own worlds by id and name, everyone else's
     * only counted. An open world answers for itself. Null if the file isn't the asker's.
     */
    uses(userId, sha256) {
      if (!q.mine.get(userId, sha256)) return null
      const url = `/api/models/${sha256}.glb`
      const rows = q.worlds.all(JSON.stringify(url)).filter((r) => {
        const som = getWorldHost(r.id)?.world.som
        return som ? som.nodes.some((n) => n.extras?.atrium?.model?.url === url) : r.saved === 1
      })
      return {
        worlds: rows.filter((r) => r.owner === userId).map((r) => ({ id: r.id, name: r.name || r.slug })),
        others: rows.filter((r) => r.owner !== userId).length,
      }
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
      const stat = onDisk(sha256)
      return stat?.isFile() ? { bytes: stat.size, stream: () => createReadStream(pathOf(sha256)) } : null
    },
  }
}
