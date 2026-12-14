/**
 * HTTP surface of the radar ledger: one GET for the whole state, one POST for
 * read marks.
 *
 * All three routes are gated twice: the host's admission layer
 * (`connection.requestRejection`) decides first, then -- while the deployment
 * is loopback-only -- the socket and `Host` header must also be loopback, with
 * no forwarding headers and no cross-site browser markers. See `makeRouteGuard`.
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

/** Four decimal octets whose first is 127. */
function isIPv4Loopback(address) {
  const parts = address.split('.')
  return parts.length === 4
    && parts[0] === '127'
    && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

/**
 * Whether a socket remote address names the loopback range.
 * @param address - `request.socket.remoteAddress`.
 * @returns whether it is 127/8, ::1 or an IPv4-mapped 127/8.
 */
export function isLoopbackAddress(address) {
  if (typeof address !== 'string') return false
  const normalized = address.toLowerCase()
  if (normalized === '::1') return true
  if (normalized.startsWith('::ffff:')) return isIPv4Loopback(normalized.slice('::ffff:'.length))
  return isIPv4Loopback(normalized)
}

/**
 * Whether a normalized hostname names the loopback authority.
 * @param hostname - `URL#hostname`.
 * @returns whether it is localhost, [::1] or 127/8.
 */
export function isLoopbackHostname(hostname) {
  if (typeof hostname !== 'string') return false
  if (hostname === 'localhost' || hostname === '[::1]') return true
  return isIPv4Loopback(hostname)
}

/**
 * Request-level trust fence.
 *
 * The socket address is authoritative for a direct connection. A request that
 * carries `cf-connecting-ip` or `x-forwarded-for` stood behind a proxy, so both
 * the socket and the `Host` header describe the proxy rather than the client:
 * it is never treated as local.
 * @param req - node HTTP request (or a shaped test double).
 * @returns whether this request may touch the ledger.
 */
export function isLoopbackRequest(req) {
  if (req === null || typeof req !== 'object') return false
  const remoteAddress = req.socket !== undefined && req.socket !== null
    ? req.socket.remoteAddress
    : req.remoteAddress
  if (!isLoopbackAddress(remoteAddress)) return false

  const headers = req.headers !== null && typeof req.headers === 'object' ? req.headers : {}
  if (headers['cf-connecting-ip'] !== undefined) return false
  if (headers['x-forwarded-for'] !== undefined) return false

  const host = headers.host
  if (typeof host !== 'string' || host === '') return false
  let hostUrl
  try {
    hostUrl = new URL('http://' + host)
  } catch {
    return false
  }
  if (!isLoopbackHostname(hostUrl.hostname)) return false
  if (headers['sec-fetch-site'] === 'cross-site') return false

  const origin = headers.origin
  if (origin === undefined) return true
  try {
    return new URL(origin).host === hostUrl.host
  } catch {
    return false
  }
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
 * Build the gate every route runs first.
 *
 * Two layers, in this order:
 *
 * 1. The host's own admission layer (`connection.requestRejection`) decides.
 *    It applies Connection's Host/Origin checks plus browser authentication to
 *    an arbitrary web route, which is exactly what this plugin needed and what
 *    the plugin listing's review asked for. When it refuses, its status is used
 *    verbatim (401 for a missing credential, 403 for an untrusted origin).
 * 2. While the deployment stays loopback-only, the socket address must also be
 *    loopback. `requestRejection` only sees headers, so a host header can be
 *    spoofed; the socket cannot. This layer is SKIPPED once the operator has
 *    opted into remote authorities (`allowsRemoteAuthorities`), because there
 *    the host's policy deliberately admits non-loopback clients and a local
 *    loopback rule would turn a supported deployment into a 403.
 * @param connection - the host connection service.
 * @returns `(req, res) => boolean`, false when the response is already written.
 */
export function makeRouteGuard(connection) {
  return function guard(req, res) {
    let rejection
    try {
      rejection = connection.requestRejection({ headers: req.headers })
    } catch (error) {
      // A refusal must never be turned into an allowance by a throw.
      console.warn('[session-radar] connection admission failed', error)
      writeJson(res, 403, { ok: false, error: 'forbidden: admission unavailable' })
      return false
    }
    if (rejection !== undefined) {
      writeJson(res, rejection, {
        ok: false,
        error: rejection === 401 ? 'unauthorized' : 'forbidden: untrusted origin',
      })
      return false
    }
    const allowsRemote = connection.allowsRemoteAuthorities === true
    if (!allowsRemote && !isLoopbackRequest(req)) {
      writeJson(res, 403, { ok: false, error: 'forbidden: loopback-only' })
      return false
    }
    return true
  }
}

/**
 * The ledger read route.
 * @param state - `RadarState`.
 * @returns a `WebRoute` (exact path).
 */
export function makeStateRoute(state, guard) {
  return {
    kind: 'exact',
    path: STATE_ROUTE_PATH,
    handler: async (req, res) => {
      if (!guard(req, res)) return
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
 * @returns a `WebRoute` (exact path).
 */
export function makeReadRoute(state, guard) {
  return {
    kind: 'exact',
    path: READ_ROUTE_PATH,
    handler: async (req, res) => {
      if (!guard(req, res)) return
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
 * @returns a `WebRoute` (exact path).
 */
export function makeOrderRoute(state, guard) {
  return {
    kind: 'exact',
    path: ORDER_ROUTE_PATH,
    handler: async (req, res) => {
      if (!guard(req, res)) return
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
