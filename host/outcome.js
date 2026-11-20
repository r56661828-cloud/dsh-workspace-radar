/**
 * Pure folding rules for the host ledger: which `turn/end` reason kinds are
 * meaningful to the radar, what the last one of a session means, and how that
 * kind projects onto a display status.
 *
 * Everything here is data-in/data-out so it can be tested without a session or
 * a filesystem.
 * @module @you-renjun/dsh-session-radar/host/outcome
 */

/** The `turn/end` reason kinds the ledger records. Anything else is dropped. */
export const OUTCOME_KINDS = Object.freeze([
  'completed',
  'aborted',
  'blocked',
  'error',
  'max-tokens',
  'interrupted',
  'forked',
])

const KIND_SET = new Set(OUTCOME_KINDS)

/**
 * Coerce a sequence/timestamp into a non-negative finite number.
 * @param value - candidate number.
 * @returns the value when usable, otherwise 0.
 */
function nonNegative(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}

/**
 * Validate one folded outcome.
 *
 * An unknown kind is not an outcome: dropping it here is what keeps future
 * reason kinds from being mislabelled as failures or completions.
 * @param kind - `event.data.reason.kind`.
 * @param at - event timestamp in epoch milliseconds.
 * @param seq - event sequence number.
 * @returns `{ kind, at, seq }`, or null when the kind is not recognized.
 */
export function normalizeOutcome(kind, at, seq) {
  if (typeof kind !== 'string' || !KIND_SET.has(kind)) return null
  return { kind, at: nonNegative(at), seq: nonNegative(seq) }
}

/**
 * Fold a session log down to its most recent turn ending.
 *
 * Later `turn/end` events win, which is the state a reader cares about: a
 * session that errored and was then completed is completed. Events that are
 * not objects, not `turn/end`, or carry an unusable reason are skipped.
 * @param events - `SessionEvent[]` (or anything).
 * @returns the last valid outcome, or null.
 */
export function foldTurnOutcome(events) {
  if (!Array.isArray(events)) return null
  let found = null
  for (const event of events) {
    if (event === null || typeof event !== 'object') continue
    if (event.type !== 'turn/end') continue
    const data = event.data
    if (data === null || typeof data !== 'object') continue
    const reason = data.reason
    if (reason === null || typeof reason !== 'object') continue
    const outcome = normalizeOutcome(reason.kind, event.time, event.seq)
    if (outcome !== null) found = outcome
  }
  return found
}

/**
 * Whether a stored outcome already describes the session's current version.
 *
 * A session is only rewritten when it has not moved since the outcome was
 * folded (`updatedAt` caught up to or passed `outcome.at`); otherwise the
 * backfill would keep re-reading logs it cannot improve on.
 * @param outcome - stored `{ kind, at, seq }`, possibly absent.
 * @param updatedAt - the list row's last-updated instant.
 * @returns true when the outcome is fresh enough to skip the read.
 */
export function isOutcomeFresh(outcome, updatedAt) {
  if (outcome === null || typeof outcome !== 'object') return false
  return Number(outcome.at) >= Number(updatedAt)
}

/**
 * Project an outcome kind onto the three display statuses the UI sorts by.
 * @param kind - folded outcome kind, possibly absent.
 * @returns `running` is decided by the row, so this yields done/failed/ended/unknown.
 */
export function statusOfOutcome(kind) {
  if (kind === 'error') return 'failed'
  if (kind === 'completed') return 'done'
  if (typeof kind === 'string' && KIND_SET.has(kind)) return 'ended'
  return 'unknown'
}