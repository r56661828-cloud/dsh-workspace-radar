/**
 * HTTP surface of the radar ledger: one GET for the whole state, one POST for
 * read marks.
 *
 * Every route declares `auth: 'required'`, so the host's WebServer admission
 * decides before the handler runs: Host/Origin trust and browser credentials
 * come from `webserver/authorize` (owned by Connection), which answers 401 for
 * a missing credential, 403 for an untrusted origin and 503 when no verifier is
 * available. The handler only sees admitted requests and adds the one check the
 * host leaves to it: the peer must be the owner.
 * @module @you-renjun/dsh-session-radar/host/routes
 */

import { readJsonBody, writeJson } from './http.js'
import { isSafeOrderId } from './state.js'

/** Root-absolute prefix shared by both routes (also mirrored by the client). */
export const RADAR_API_PREFIX = '/api/dsh-session-radar'

/** Ledger read route. */
export const STATE_ROUTE_PATH = `${RADAR_API_PREFIX}/state`

/** Read-mark write route. */
export const READ_ROUTE_PATH = `${RADAR_API_PREFIX}/read`

/** Group-order write route. */
export const ORDER_ROUTE_PATH = `${RADAR_API_PREFIX}/order`

/**
 * Read-mark and order bodies are small by nature (one entry per session or
 * group); 256 KiB covers a profile with a few thousand sessions and nothing
 * more.
 */
const READ_BODY_MAX_BYTES = 256 * 1024

/** Maximum accepted length of one session id in a request body. */
const MAX_ID_LENGTH = 200

/**
 * Whether a request was admitted for the deployment owner.
 * @param peer - Peer WebServer passed to the handler.
 * @returns whether the ledger may be read or written.
 */
function isOwner(peer) {
  return peer !== null && typeof peer === 'object'
    && peer.principal !== null && typeof peer.principal === 'object'
    && peer.principal.kind === 'owner'
}

/**
 * Validate one read-mark entry from a request body.
 * @param entry - candidate value.
 * @returns the entry when usable, otherwise undefined.
 */
function readEntry(entry) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return undefined
  const id = entry.id
  const at = entry.at
  if (typeof id !== 'string' || id === '' || id.length > MAX_ID_LENGTH) return undefined
  if (id.includes('/') || id.includes('\\') || id.includes('..')) return undefined
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return undefined
  return { id, at }
}

/**
 * The ledger read route.
 * @param state - `RadarState`.
 * @returns a `WebRoute` (exact path, auth required).
 */
export function makeStateRoute(state) {
  return {
    kind: 'exact',
    auth: 'required',
    path: STATE_ROUTE_PATH,
    handler: async (req, res, peer) => {
      if (!isOwner(peer)) {
        writeJson(res, 403, { ok: false, error: 'forbidden: owner access required' })
        return
      }
      if (req.method !== 'GET') {
        writeJson(res, 405, { ok: false, error: 'method not allowed' })
        return
      }
      try {
        const snapshot = state.getSnapshot()
        writeJson(res, 200, {
          version: snapshot.version,
          baseline: snapshot.baseline,
          read: snapshot.read,
          outcomes: snapshot.outcomes,
          order: snapshot.order,
        }, { 'cache-control': 'no-store' })
      } catch (error) {
        writeJson(res, 500, { ok: false, error: String(error && error.message ? error.message : error) })
      }
    },
  }
}

/**
 * The read-mark write route: `POST { entries: [{ id, at }] }`.
 *
 * Any malformed entry rejects the whole body (400) instead of silently
 * accepting a partial batch: the client sends its own optimistic set, so a
 * partially applied request would leave the two sides disagreeing.
 * @param state - `RadarState`.
 * @returns a `WebRoute` (exact path, auth required).
 */
export function makeReadRoute(state) {
  return {
    kind: 'exact',
    auth: 'required',
    path: READ_ROUTE_PATH,
    handler: async (req, res, peer) => {
      if (!isOwner(peer)) {
        writeJson(res, 403, { ok: false, error: 'forbidden: owner access required' })
        return
      }
      if (req.method !== 'POST') {
        writeJson(res, 405, { ok: false, error: 'method not allowed' })
        return
      }

      let body
      try {
        body = await readJsonBody(req, READ_BODY_MAX_BYTES)
      } catch (error) {
        writeJson(res, 400, { ok: false, error: String(error && error.message ? error.message : error) })
        return
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.entries)) {
        writeJson(res, 400, { ok: false, error: 'entries must be an array' })
        return
      }

      const entries = []
      for (const entry of body.entries) {
        const valid = readEntry(entry)
        if (valid === undefined) {
          writeJson(res, 400, { ok: false, error: 'invalid entry' })
          return
        }
        entries.push(valid)
      }

      try {
        state.markRead(entries)
        writeJson(res, 200, { ok: true })
      } catch (error) {
        writeJson(res, 500, { ok: false, error: String(error && error.message ? error.message : error) })
      }
    },
  }
}

/**
 * The group-order write route: `POST { order: string[] }`.
 *
 * Any malformed entry rejects the whole body (400) rather than storing a
 * partially trusted order: the order decides what the user sees first.
 * @param state - `RadarState`.
 * @returns a `WebRoute` (exact path, auth required).
 */
export function makeOrderRoute(state) {
  return {
    kind: 'exact',
    auth: 'required',
    path: ORDER_ROUTE_PATH,
    handler: async (req, res, peer) => {
      if (!isOwner(peer)) {
        writeJson(res, 403, { ok: false, error: 'forbidden: owner access required' })
        return
      }
      if (req.method !== 'POST') {
        writeJson(res, 405, { ok: false, error: 'method not allowed' })
        return
      }

      let body
      try {
        body = await readJsonBody(req, READ_BODY_MAX_BYTES)
      } catch (error) {
        writeJson(res, 400, { ok: false, error: String(error && error.message ? error.message : error) })
        return
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.order)) {
        writeJson(res, 400, { ok: false, error: 'order must be an array' })
        return
      }
      for (const id of body.order) {
        if (!isSafeOrderId(id)) {
          writeJson(res, 400, { ok: false, error: 'invalid order id' })
          return
        }
      }

      try {
        state.setOrder(body.order)
        writeJson(res, 200, { ok: true })
      } catch (error) {
        writeJson(res, 500, { ok: false, error: String(error && error.message ? error.message : error) })
      }
    },
  }
}
