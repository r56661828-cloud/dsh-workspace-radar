/**
 * The host-side state ledger for the session radar.
 *
 * The browser half used to keep read marks in localStorage, which made two
 * browsers disagree about the same profile. This module owns one JSON document
 * under `<dshHome>/dsh-session-radar/state.json` instead: a baseline, the read
 * marks, and the last folded turn outcome per session.
 *
 * Writes are atomic (temp file + rename), debounced, retried once, and never
 * allowed to throw into the plugin's apply: a ledger that cannot persist must
 * not take the host down.
 * @module @you-renjun/dsh-session-radar/host/state
 */

import nodeFs from 'node:fs'
import { dirname } from 'node:path'
import { normalizeOutcome } from './outcome.js'

/** Current on-disk document version. */
export const STATE_VERSION = 1

/** Default debounce between a mutation and its write. */
const DEFAULT_SAVE_DELAY_MS = 250

/** Longest accepted session/group id; ids land in JSON keys and request bodies. */
const MAX_ID_LENGTH = 200

/** Upper bound on one saved group order. */
const MAX_ORDER_ENTRIES = 200

/**
 * A usable timestamp is a positive finite number.
 * @param value - candidate.
 * @returns whether it can stand in for an instant.
 */
function isPositiveTime(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/**
 * Whether a session id is safe to keep as a ledger key.
 *
 * Ids are never turned into file names here, but they do arrive over HTTP and
 * end up in a JSON document: reject path-like and traversal-shaped values so a
 * hostile body cannot smuggle structure into the ledger.
 * @param id - candidate key.
 * @returns whether the key may be stored.
 */
function isSafeSessionId(id) {
  if (typeof id !== 'string' || id === '' || id.length > MAX_ID_LENGTH) return false
  return !id.includes('/') && !id.includes('\\') && !id.includes('..')
}

/**
 * Whether a value is usable as a saved group-order entry.
 *
 * Order entries are workspace ids plus the synthetic `__ungrouped__` bucket,
 * so the same key safety rules apply.
 * @param id - candidate order entry.
 * @returns whether the entry may be stored.
 */
export function isSafeOrderId(id) {
  return isSafeSessionId(id)
}

/**
 * Fold an arbitrary value into a deduplicated group order.
 *
 * The order is a preference, never a requirement: invalid, repeated and
 * over-budget entries are dropped instead of rejecting the whole ledger. The
 * result is stable (first occurrence wins) and capped at 200 entries.
 * @param value - decoded `order` value, possibly anything.
 * @returns a new order array (possibly empty).
 */
export function sanitizeOrder(value) {
  if (!Array.isArray(value)) return []
  const order = []
  const seen = new Set()
  for (const entry of value) {
    if (!isSafeOrderId(entry) || seen.has(entry)) continue
    seen.add(entry)
    order.push(entry)
    if (order.length >= MAX_ORDER_ENTRIES) break
  }
  return order
}

/** Whether a value is a plain JSON object (not null, not an array). */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Coerce a decoded ledger into the canonical shape.
 *
 * A missing file, corrupt JSON and a hostile payload all converge on the same
 * fresh document: the plugin must boot regardless of what the file holds.
 * @param value - decoded JSON value, possibly undefined.
 * @param now - fallback baseline.
 * @returns `{ version, baseline, read, outcomes, order }`.
 */
export function sanitizeState(value, now) {
  const fallbackBaseline = isPositiveTime(now) ? now : Date.now()
  if (!isRecord(value)) {
    return { version: STATE_VERSION, baseline: fallbackBaseline, read: {}, outcomes: {}, order: [] }
  }

  const baseline = isPositiveTime(value.baseline) ? value.baseline : fallbackBaseline

  const read = {}
  if (isRecord(value.read)) {
    for (const id of Object.keys(value.read)) {
      if (!isSafeSessionId(id)) continue
      const at = value.read[id]
      if (isPositiveTime(at)) read[id] = at
    }
  }

  const outcomes = {}
  if (isRecord(value.outcomes)) {
    for (const id of Object.keys(value.outcomes)) {
      if (!isSafeSessionId(id)) continue
      const entry = value.outcomes[id]
      if (!isRecord(entry)) continue
      const outcome = normalizeOutcome(entry.kind, entry.at, entry.seq)
      if (outcome !== null) outcomes[id] = outcome
    }
  }

  return { version: STATE_VERSION, baseline, read, outcomes, order: sanitizeOrder(value.order) }
}

/**
 * Fold `{ id, at }` entries into a read map, monotonically.
 *
 * A mark only moves forward, so two clients racing over the same session can
 * never resurrect it as unread. Invalid ids and timestamps are ignored.
 * @param read - current read map (any value tolerated).
 * @param entries - candidate `[{ id, at }]`.
 * @returns a new read map (always a fresh object).
 */
export function mergeRead(read, entries) {
  const next = isRecord(read) ? { ...read } : {}
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!isRecord(entry)) continue
    const id = entry.id
    const at = entry.at
    if (!isSafeSessionId(id)) continue
    if (!isPositiveTime(at)) continue
    const current = isPositiveTime(next[id]) ? next[id] : 0
    if (at > current) next[id] = at
  }
  return next
}

/**
 * Whether two read maps carry the same marks (used to avoid needless writes).
 * @param a - first map.
 * @param b - second map.
 * @returns whether every key and mark matches.
 */
function sameRead(a, b) {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  for (const key of bKeys) {
    if (a[key] !== b[key]) return false
  }
  return true
}

/**
 * Whether two group orders are identical (used to avoid needless writes).
 * @param a - first order.
 * @param b - second order.
 * @returns whether both arrays match position by position.
 */
function sameOrder(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false
  }
  return true
}

/**
 * The persisted ledger. One instance per host plugin activation.
 *
 * `getSnapshot()` is the only read path and returns a stable reference: the
 * object only changes after a committed mutation, so callers can diff by
 * identity.
 */
export class RadarState {
  /**
   * @param filePath - absolute path of `state.json`.
   * @param options - injectable clock/filesystem (tests) and save debounce.
   */
  constructor(filePath, options = {}) {
    this.filePath = filePath
    this.fs = options.fs ?? nodeFs
    this.now = typeof options.now === 'function' ? options.now : () => Date.now()
    this.saveDelay = Number.isFinite(options.saveDelay) ? options.saveDelay : DEFAULT_SAVE_DELAY_MS
    this.snapshot = sanitizeState(undefined, this.now())
    this.timer = null
    this.disposed = false
    this.dirty = false
  }

  /**
   * Read the ledger from disk (creating it when absent or corrupt).
   *
   * A new or unreadable document is written back immediately so the file's
   * existence is a fact after the first boot, not a side effect of the first
   * mutation.
   * @returns the loaded snapshot.
   */
  load() {
    let raw
    try {
      raw = this.fs.readFileSync(this.filePath, 'utf8')
    } catch {
      raw = undefined
    }

    let decoded
    let created = false
    if (typeof raw === 'string' && raw.trim() !== '') {
      try {
        decoded = JSON.parse(raw)
      } catch {
        decoded = undefined
      }
    }
    if (decoded === undefined) created = true

    this.snapshot = sanitizeState(decoded, this.now())
    if (created) {
      this.dirty = true
      this.writeOnce()
    }
    return this.snapshot
  }

  /** Stable current snapshot; the reference changes only on a committed write. */
  getSnapshot() {
    return this.snapshot
  }

  /**
   * Merge read marks and schedule a save.
   * @param entries - `[{ id, at }]`; invalid entries are dropped.
   * @returns whether the snapshot changed.
   */
  markRead(entries) {
    if (this.disposed) return false
    const next = mergeRead(this.snapshot.read, entries)
    if (sameRead(next, this.snapshot.read)) return false
    this.snapshot = { ...this.snapshot, read: next }
    this.scheduleSave()
    return true
  }

  /**
   * Store the folded outcome of one session.
   * @param id - session id.
   * @param outcome - `{ kind, at, seq }` from `normalizeOutcome`.
   * @returns whether the snapshot changed.
   */
  setOutcome(id, outcome) {
    if (this.disposed) return false
    if (!isSafeSessionId(id)) return false
    const normalized = isRecord(outcome)
      ? normalizeOutcome(outcome.kind, outcome.at, outcome.seq)
      : null
    if (normalized === null) return false
    const current = this.snapshot.outcomes[id]
    if (current !== undefined
      && current.kind === normalized.kind
      && current.at === normalized.at
      && current.seq === normalized.seq) {
      return false
    }
    this.snapshot = { ...this.snapshot, outcomes: { ...this.snapshot.outcomes, [id]: normalized } }
    this.scheduleSave()
    return true
  }

  /**
   * Replace the saved group order.
   *
   * The order is a preference, not a rule: invalid entries are dropped and
   * repeats collapse, so two clients racing can never wedge the ledger.
   * @param order - candidate group ids (workspaceId or `__ungrouped__`).
   * @returns whether the snapshot changed.
   */
  setOrder(order) {
    if (this.disposed) return false
    const next = sanitizeOrder(order)
    if (sameOrder(next, this.snapshot.order)) return false
    this.snapshot = { ...this.snapshot, order: next }
    this.scheduleSave()
    return true
  }

  /** Arm (or re-arm) the debounced save. */
  scheduleSave() {
    if (this.disposed) return
    this.dirty = true
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      this.writeOnce()
    }, this.saveDelay)
    if (this.timer !== null && typeof this.timer.unref === 'function') this.timer.unref()
  }

  /** Clear the pending timer and persist now, when anything is pending. */
  flush() {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (!this.dirty) return
    this.writeOnce()
  }

  /**
   * Persist the ledger: temp file, then rename over the target.
   *
   * One silent retry covers a transient lock or a directory that only became
   * writable between attempts; a second failure is logged and swallowed.
   * @returns whether the write landed.
   */
  writeOnce() {
    if (this.disposed) return false
    try {
      this.writeAttempt()
      this.dirty = false
      return true
    } catch {
      try {
        this.writeAttempt()
        this.dirty = false
        return true
      } catch (error) {
        console.warn('[session-radar] failed to persist the state ledger', error)
        return false
      }
    }
  }

  /** One atomic write attempt; throws so the retry wrapper can see it. */
  writeAttempt() {
    const payload = JSON.stringify(this.snapshot)
    const directory = dirname(this.filePath)
    this.fs.mkdirSync(directory, { recursive: true })
    const suffix = `${process.pid}.${Math.random().toString(36).slice(2, 10)}`
    const tempPath = `${this.filePath}.${suffix}.tmp`
    try {
      this.fs.writeFileSync(tempPath, payload)
      this.fs.renameSync(tempPath, this.filePath)
    } catch (error) {
      try {
        this.fs.unlinkSync(tempPath)
      } catch {
        // The temp file may never have been created; nothing to clean up.
      }
      throw error
    }
  }

  /** Stop the timer, flush once, and refuse every later mutation. */
  dispose() {
    if (this.disposed) return
    this.flush()
    this.disposed = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }
}