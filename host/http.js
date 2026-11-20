/**
 * Bounded JSON request/response helpers for the radar routes.
 *
 * The host route family is tiny (one read, one write), but both directions need
 * the same discipline as the larger route families: a hard body cap so a
 * hostile client cannot grow memory, and one JSON writer so every response
 * carries the same content type and privacy headers.
 * @module @you-renjun/dsh-session-radar/host/http
 */

/** Default body cap for a JSON route: 64 KiB. */
const DEFAULT_JSON_BODY_MAX_BYTES = 64 * 1024

/**
 * Read a request body of at most `maxBytes` and parse it as JSON.
 * @param req - node HTTP request.
 * @param maxBytes - hard cap; larger bodies abort the read.
 * @returns the parsed JSON value.
 * @throws 'body too large' past the cap, or the JSON.parse error for an
 *   invalid or empty payload.
 */
export async function readJsonBody(req, maxBytes = DEFAULT_JSON_BODY_MAX_BYTES) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > maxBytes) throw new Error('body too large')
    chunks.push(buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/**
 * Write one JSON response.
 *
 * `content-length` is set from the encoded payload so the client never has to
 * guess; caller headers are applied after the defaults and may override them.
 * @param res - node HTTP response.
 * @param status - HTTP status code.
 * @param value - JSON-serializable body.
 * @param headers - extra response headers.
 */
export function writeJson(res, status, value, headers = {}) {
  const payload = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'referrer-policy': 'no-referrer',
    'content-length': Buffer.byteLength(payload),
    ...headers,
  })
  res.end(payload)
}