// Host-half tests for the session-radar bundle.
//
// The host modules are plain Node ESM with no plugin-runtime imports, so this
// test exercises them directly: outcome folding, the on-disk ledger, the
// loopback fence and the two JSON routes. `apply` is smoke-tested with a fake
// cordis context and a temporary DSH_HOME, so nothing touches the real profile.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'

import { foldTurnOutcome, isOutcomeFresh, normalizeOutcome, statusOfOutcome } from '../host/outcome.js'
import { mergeRead, RadarState, sanitizeState, STATE_VERSION } from '../host/state.js'
import {
  isLoopbackRequest,
  makeOrderRoute,
  makeReadRoute,
  makeRouteGuard,
  makeStateRoute,
  ORDER_ROUTE_PATH,
  READ_ROUTE_PATH,
  STATE_ROUTE_PATH,
} from '../host/routes.js'
import { apply, inject, name } from '../index.js'

const NOW = 1_795_066_000_000

/** One valid `turn/end` event. */
function turnEnd(kind, time, seq) {
  return { type: 'turn/end', time, seq, data: { reason: { kind } } }
}

/** In-memory fs stand-in shaped like the subset RadarState uses. */
function memoryFs(file, initial) {
  const files = new Map()
  if (initial !== undefined) files.set(file, initial)
  return {
    files,
    writes: 0,
    renames: 0,
    mkdirs: 0,
    readFileSync(path) {
      if (!files.has(path)) {
        const error = new Error(`ENOENT: ${path}`)
        error.code = 'ENOENT'
        throw error
      }
      return files.get(path)
    },
    mkdirSync() {
      this.mkdirs += 1
    },
    writeFileSync(path, data) {
      this.writes += 1
      files.set(path, String(data))
    },
    renameSync(from, to) {
      this.renames += 1
      const data = files.get(from)
      if (data === undefined) throw new Error(`ENOENT: ${from}`)
      files.delete(from)
      files.set(to, data)
    },
    unlinkSync(path) {
      files.delete(path)
    },
  }
}

/** A loopback request whose body is served from one buffer. */
function fakeReq({ method = 'GET', remoteAddress = '127.0.0.1', headers = {}, body = undefined, socket = true } = {}) {
  const req = {
    method,
    headers: { host: '127.0.0.1:3080', ...headers },
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(body)
    },
  }
  if (socket) req.socket = { remoteAddress }
  else req.remoteAddress = remoteAddress
  return req
}

/** Minimal ServerResponse capture. */
/**
 * A connection service that admits everything, the way a loopback-only host
 * does: `requestRejection` returns undefined and remote authorities stay off.
 * Tests that care about refusal pass their own stub instead.
 * @param options - `{ rejection, allowsRemote }`.
 * @returns `{ requestRejection, allowsRemoteAuthorities }`.
 */
function stubConnection({ rejection = undefined, allowsRemote = false } = {}) {
  return {
    allowsRemoteAuthorities: allowsRemote,
    requestRejection() {
      return rejection
    },
  }
}

/** The guard a loopback-only host produces, for the route tests. */
function stubGuard(options) {
  return makeRouteGuard(stubConnection(options))
}

function fakeRes() {
  return {
    status: 0,
    headers: undefined,
    body: '',
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
    },
    end(payload) {
      this.body = typeof payload === 'string' ? payload : ''
    },
  }
}

/** Create a real directory under the OS temp root and always remove it. */
function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-session-radar-'))
  assert.equal(dir.startsWith(tmpdir() + sep), true)
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('normalizeOutcome: seven kinds accepted, everything else rejected', () => {
  for (const kind of ['completed', 'aborted', 'blocked', 'error', 'max-tokens', 'interrupted', 'forked']) {
    assert.deepEqual(normalizeOutcome(kind, 100, 7), { kind, at: 100, seq: 7 })
  }
  assert.equal(normalizeOutcome('done', 1, 1), null)
  assert.equal(normalizeOutcome(undefined, 1, 1), null)
  assert.equal(normalizeOutcome(null, 1, 1), null)
  assert.equal(normalizeOutcome(42, 1, 1), null)
  // Unusable timing collapses to zeros instead of leaking NaN/negative numbers.
  assert.deepEqual(normalizeOutcome('error', -5, -1), { kind: 'error', at: 0, seq: 0 })
  assert.deepEqual(normalizeOutcome('error', 'soon', undefined), { kind: 'error', at: 0, seq: 0 })
})

test('foldTurnOutcome: null without turn/end, and the last valid turn/end wins', () => {
  assert.equal(foldTurnOutcome(undefined), null)
  assert.equal(foldTurnOutcome([]), null)
  assert.equal(foldTurnOutcome([{ type: 'turn/start', time: 1, seq: 1 }]), null)
  assert.equal(foldTurnOutcome(null), null)

  const events = [
    { type: 'turn/end', time: 10, seq: 1, data: { reason: { kind: 'completed' } } },
    { type: 'turn/end', time: 20, seq: 2, data: { reason: { kind: 'error' } } },
    { type: 'turn/end', time: 30, seq: 3, data: { reason: { kind: 'aborted' } } },
  ]
  assert.deepEqual(foldTurnOutcome(events), { kind: 'aborted', at: 30, seq: 3 })

  // Broken events are skipped, not fatal.
  const broken = [
    null,
    'nope',
    { type: 'turn/end' },
    { type: 'turn/end', time: 1, seq: 1, data: null },
    { type: 'turn/end', time: 2, seq: 2, data: { reason: { kind: 'done' } } },
    { type: 'turn/end', time: 3, seq: 3, data: { reason: { kind: 'completed' } } },
  ]
  assert.deepEqual(foldTurnOutcome(broken), { kind: 'completed', at: 3, seq: 3 })
})

test('statusOfOutcome: error→failed, completed→done, other endings→ended, rest→unknown', () => {
  assert.equal(statusOfOutcome('error'), 'failed')
  assert.equal(statusOfOutcome('completed'), 'done')
  for (const kind of ['aborted', 'blocked', 'max-tokens', 'interrupted', 'forked']) {
    assert.equal(statusOfOutcome(kind), 'ended')
  }
  assert.equal(statusOfOutcome(undefined), 'unknown')
  assert.equal(statusOfOutcome(null), 'unknown')
  assert.equal(statusOfOutcome('done'), 'unknown')
})

test('isOutcomeFresh: true only when the outcome is at least as new as updatedAt', () => {
  assert.equal(isOutcomeFresh({ kind: 'error', at: 100 }, 100), true)
  assert.equal(isOutcomeFresh({ kind: 'error', at: 101 }, 100), true)
  assert.equal(isOutcomeFresh({ kind: 'error', at: 99 }, 100), false)
  assert.equal(isOutcomeFresh(null, 100), false)
  assert.equal(isOutcomeFresh(undefined, 100), false)
  assert.equal(isOutcomeFresh({ at: 'x' }, 100), false)
})

test('sanitizeState: corrupt shapes, bad baselines, bad read marks and unknown kinds', () => {
  const empty = sanitizeState(undefined, NOW)
  assert.deepEqual(empty, { version: STATE_VERSION, baseline: NOW, read: {}, outcomes: {}, order: [] })

  for (const bad of [null, 'nope', [], 42]) {
    assert.deepEqual(sanitizeState(bad, NOW), { version: STATE_VERSION, baseline: NOW, read: {}, outcomes: {}, order: [] })
  }

  assert.equal(sanitizeState({ baseline: -1 }, NOW).baseline, NOW)
  assert.equal(sanitizeState({ baseline: 'x' }, NOW).baseline, NOW)
  assert.equal(sanitizeState({ baseline: 0 }, NOW).baseline, NOW)

  const sanitized = sanitizeState({
    version: 99,
    baseline: 1500,
    read: { a: 5, b: -1, c: 'x', 'bad/id': 9, '../x': 2 },
    outcomes: {
      a: { kind: 'error', at: 10, seq: 2 },
      b: { kind: 'done', at: 10, seq: 2 },
      c: null,
      d: { kind: 'completed', at: 'nope', seq: 1 },
    },
  }, NOW)
  assert.deepEqual(sanitized, {
    version: STATE_VERSION,
    baseline: 1500,
    read: { a: 5 },
    outcomes: {
      a: { kind: 'error', at: 10, seq: 2 },
      d: { kind: 'completed', at: 0, seq: 1 },
    },
    order: [],
  })
})

test('sanitizeState: group order is deduped, validated and capped at 200', () => {
  const many = Array.from({ length: 250 }, (_, index) => `w${index}`)
  const result = sanitizeState({
    order: ['w1', 'w0', 'w1', 'x/y', 7, '__ungrouped__', 'a..b', ...many.slice(2)],
  }, NOW)
  assert.deepEqual(result.order.slice(0, 4), ['w1', 'w0', '__ungrouped__', 'w2'])
  assert.equal(result.order.length, 200)
  assert.deepEqual(sanitizeState({ order: 'nope' }, NOW).order, [])
  assert.deepEqual(sanitizeState({ order: [null, {}, ['w1'], 'w1'] }, NOW).order, ['w1'])
})

test('mergeRead: monotonic, validated, and a fresh object every time', () => {
  const read = { a: 100 }
  const merged = mergeRead(read, [
    { id: 'a', at: 50 },
    { id: 'b', at: 200 },
    { id: 'c', at: 0 },
    { id: 'd', at: -1 },
    { id: 'e', at: '300' },
    { id: '', at: 1 },
    { id: 'x/y', at: 1 },
    { id: 'x\\y', at: 1 },
    { id: 'a..b', at: 1 },
    null,
    'junk',
  ])
  assert.deepEqual(merged, { a: 100, b: 200 })
  assert.notEqual(merged, read)
  assert.deepEqual(read, { a: 100 })

  const empty = mergeRead(undefined, [{ id: 'z', at: 5 }])
  assert.deepEqual(empty, { z: 5 })
  assert.notEqual(mergeRead(read, []), read)
})

test('RadarState: a missing file is created immediately with a fresh baseline', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'dsh-session-radar', 'state.json')
  const fs = memoryFs(file)
  const state = new RadarState(file, { now: () => NOW, fs })
  const snapshot = state.load()

  assert.deepEqual(snapshot, { version: 1, baseline: NOW, read: {}, outcomes: {}, order: [] })
  assert.equal(fs.mkdirs >= 1, true)
  assert.equal(fs.renames, 1)
  assert.deepEqual(JSON.parse(fs.files.get(file)), snapshot)
  assert.equal(state.getSnapshot(), snapshot)
  state.dispose()
})

test('RadarState: corrupt files are replaced, valid files are kept without a write', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')

  const corruptFs = memoryFs(file, '{not json')
  const corrupt = new RadarState(file, { now: () => NOW, fs: corruptFs })
  assert.equal(corrupt.load().baseline, NOW)
  assert.deepEqual(JSON.parse(corruptFs.files.get(file)).read, {})
  corrupt.dispose()

  const stored = {
    version: 1,
    baseline: 111,
    read: { a: 200 },
    outcomes: { a: { kind: 'completed', at: 200, seq: 4 } },
    order: ['w1', '__ungrouped__'],
  }
  const validFs = memoryFs(file, JSON.stringify(stored))
  const valid = new RadarState(file, { now: () => NOW, fs: validFs })
  assert.deepEqual(valid.load(), stored)
  assert.equal(validFs.writes, 0)
  valid.dispose()
})

test('RadarState: markRead only grows, swaps the snapshot and schedules one save', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const fs = memoryFs(file, JSON.stringify({ version: 1, baseline: 1000, read: {}, outcomes: {} }))
  const state = new RadarState(file, { now: () => NOW, fs, saveDelay: 5 })
  state.load()
  const first = state.getSnapshot()

  // The ledger stores marks; the baseline floor is applied by readers, so the
  // first usable mark for a session is a real write.
  assert.equal(state.markRead([{ id: 'a', at: 1000 }]), true)
  const second = state.getSnapshot()
  assert.notEqual(second, first)
  assert.deepEqual(second.read, { a: 1000 })
  assert.equal(second.outcomes, first.outcomes)

  // Older marks and empty batches are no-ops.
  assert.equal(state.markRead([{ id: 'a', at: 500 }]), false)
  assert.equal(state.markRead([]), false)
  assert.equal(state.getSnapshot(), second)

  assert.equal(state.markRead([{ id: 'a', at: 2000 }]), true)
  assert.deepEqual(state.getSnapshot().read, { a: 2000 })

  // Debounced: nothing on disk yet, then exactly one flushed write.
  assert.equal(fs.writes, 0)
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(fs.renames, 1)
  assert.deepEqual(JSON.parse(fs.files.get(file)).read, { a: 2000 })
  state.dispose()
})

test('RadarState: setOrder writes only on a real change, preserves other fields and persists', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const fs = memoryFs(file, JSON.stringify({
    version: 1,
    baseline: 1000,
    read: { a: 5 },
    outcomes: {},
    order: ['w1'],
  }))
  const state = new RadarState(file, { now: () => NOW, fs, saveDelay: 60_000 })
  const loaded = state.load()
  assert.deepEqual(loaded.order, ['w1'])

  assert.equal(state.setOrder(['w1']), false)
  assert.equal(state.getSnapshot(), loaded)
  assert.equal(state.setOrder(['w2', 'w1', 'w2', 'bad/id']), true)
  assert.deepEqual(state.getSnapshot().order, ['w2', 'w1'])
  assert.equal(state.getSnapshot().read, loaded.read)

  // A read mark keeps the saved order.
  assert.equal(state.markRead([{ id: 'b', at: 2000 }]), true)
  assert.deepEqual(state.getSnapshot().order, ['w2', 'w1'])

  state.dispose()
  const stored = JSON.parse(fs.files.get(file))
  assert.deepEqual(stored.order, ['w2', 'w1'])
  assert.equal(stored.read.b, 2000)
})

test('RadarState: only valid outcomes are stored, and dispose flushes synchronously', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const fs = memoryFs(file, JSON.stringify({ version: 1, baseline: 1000, read: {}, outcomes: {} }))
  const state = new RadarState(file, { now: () => NOW, fs, saveDelay: 60_000 })
  state.load()

  assert.equal(state.setOutcome('a', normalizeOutcome('done', 5, 1)), false)
  assert.deepEqual(state.getSnapshot().outcomes, {})

  assert.equal(state.setOutcome('a', normalizeOutcome('error', 50, 3)), true)
  assert.deepEqual(state.getSnapshot().outcomes, { a: { kind: 'error', at: 50, seq: 3 } })
  assert.equal(state.setOutcome('a', normalizeOutcome('error', 50, 3)), false)

  assert.equal(state.setOutcome('', normalizeOutcome('completed', 1, 1)), false)
  assert.equal(state.setOutcome('x/y', normalizeOutcome('completed', 1, 1)), false)

  state.dispose()
  assert.equal(fs.renames, 1)
  assert.deepEqual(JSON.parse(fs.files.get(file)).outcomes, { a: { kind: 'error', at: 50, seq: 3 } })
  // A disposed ledger never writes again.
  assert.equal(state.markRead([{ id: 'b', at: 5000 }]), false)
})

test('RadarState: write failures never escape and are retried once', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const fs = memoryFs(file, JSON.stringify({ version: 1, baseline: 1000, read: {}, outcomes: {} }))
  let attempts = 0
  fs.renameSync = function renameSync() {
    attempts += 1
    throw new Error('disk full')
  }
  const state = new RadarState(file, { now: () => NOW, fs, saveDelay: 60_000 })
  state.load()
  assert.doesNotThrow(() => state.markRead([{ id: 'a', at: 2000 }]))
  assert.doesNotThrow(() => state.flush())
  assert.equal(attempts, 2)
  state.dispose()
})

test('RadarState: real filesystem round-trip through the temp file rename', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'dsh-session-radar', 'state.json')
  const state = new RadarState(file, {}) // real node:fs, real clock
  state.load()
  state.setOutcome('s1', normalizeOutcome('completed', 10, 1))
  state.markRead([{ id: 's1', at: 10 }])
  state.flush()
  const stored = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(stored.version, 1)
  assert.equal(stored.read.s1, 10)
  assert.deepEqual(stored.outcomes.s1, { kind: 'completed', at: 10, seq: 1 })
  state.dispose()
})

test('isLoopbackRequest: loopback sockets and Host only, no proxy or cross-site traffic', () => {
  assert.equal(isLoopbackRequest(fakeReq()), true)
  assert.equal(isLoopbackRequest(fakeReq({ remoteAddress: '127.0.0.5' })), true)
  assert.equal(isLoopbackRequest(fakeReq({ remoteAddress: '::1' })), true)
  assert.equal(isLoopbackRequest(fakeReq({ remoteAddress: '::ffff:127.0.0.1' })), true)
  assert.equal(isLoopbackRequest(fakeReq({ remoteAddress: '10.0.0.1' })), false)
  assert.equal(isLoopbackRequest(fakeReq({ remoteAddress: '192.168.1.4' })), false)
  assert.equal(isLoopbackRequest(fakeReq({ socket: false, remoteAddress: '127.0.0.1' })), true)

  assert.equal(isLoopbackRequest(fakeReq({ headers: { 'x-forwarded-for': '203.0.113.9' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { 'cf-connecting-ip': '203.0.113.9' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: 'example.com:3080' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: 'localhost:3080' } })), true)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { host: '[::1]:3080' } })), true)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { 'sec-fetch-site': 'cross-site' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { origin: 'http://evil.example' } })), false)
  assert.equal(isLoopbackRequest(fakeReq({ headers: { origin: 'http://127.0.0.1:3080' } })), true)
})

test('state route: GET returns the ledger with no-store, non-loopback gets 403', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()
  state.setOutcome('s1', normalizeOutcome('error', 900, 2))
  const admit = stubGuard()
  const route = makeStateRoute(state, admit)
  assert.equal(route.path, STATE_ROUTE_PATH)

  const res = fakeRes()
  await route.handler(fakeReq(), res)
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(JSON.parse(res.body), {
    version: 1,
    baseline: NOW,
    read: {},
    outcomes: { s1: { kind: 'error', at: 900, seq: 2 } },
    order: [],
  })

  const denied = fakeRes()
  await route.handler(fakeReq({ remoteAddress: '10.0.0.1' }), denied)
  assert.equal(denied.status, 403)

  const wrongMethod = fakeRes()
  await route.handler(fakeReq({ method: 'POST' }), wrongMethod)
  assert.equal(wrongMethod.status, 405)
  state.dispose()
})

test('read route: POST merges marks, and rejects bad bodies, methods and non-loopback callers', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()
  const admit = stubGuard()
  const route = makeReadRoute(state, admit)
  assert.equal(route.path, READ_ROUTE_PATH)

  const ok = fakeRes()
  await route.handler(fakeReq({
    method: 'POST',
    body: JSON.stringify({ entries: [{ id: 's1', at: 1200 }, { id: 's2', at: 1300 }] }),
  }), ok)
  assert.equal(ok.status, 200)
  assert.deepEqual(JSON.parse(ok.body), { ok: true })
  assert.deepEqual(state.getSnapshot().read, { s1: 1200, s2: 1300 })

  const stale = fakeRes()
  await route.handler(fakeReq({ method: 'POST', body: JSON.stringify({ entries: [{ id: 's1', at: 1100 }] }) }), stale)
  assert.equal(stale.status, 200)
  assert.equal(state.getSnapshot().read.s1, 1200)

  for (const body of ['not json', '{}', '{"entries":"nope"}', '{"entries":[{"id":"a/../b","at":1}]}', '{"entries":[{"id":"a","at":-1}]}']) {
    const bad = fakeRes()
    await route.handler(fakeReq({ method: 'POST', body }), bad)
    assert.equal(bad.status, 400, body)
  }

  const tooLarge = fakeRes()
  await route.handler(fakeReq({
    method: 'POST',
    body: JSON.stringify({ entries: [{ id: 'a', at: 1, pad: 'x'.repeat(300_000) }] }),
  }), tooLarge)
  assert.equal(tooLarge.status, 400)

  const wrongMethod = fakeRes()
  await route.handler(fakeReq({ method: 'GET' }), wrongMethod)
  assert.equal(wrongMethod.status, 405)

  const denied = fakeRes()
  await route.handler(fakeReq({ method: 'POST', remoteAddress: '10.0.0.1', body: '{"entries":[]}' }), denied)
  assert.equal(denied.status, 403)
  state.dispose()
})

test('order route: POST stores the group order and rejects bad bodies, methods and callers', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()
  const admit = stubGuard()
  const route = makeOrderRoute(state, admit)
  assert.equal(route.path, ORDER_ROUTE_PATH)

  const ok = fakeRes()
  await route.handler(fakeReq({
    method: 'POST',
    body: JSON.stringify({ order: ['w2', '__ungrouped__', 'w1'] }),
  }), ok)
  assert.equal(ok.status, 200)
  assert.deepEqual(JSON.parse(ok.body), { ok: true })
  assert.deepEqual(state.getSnapshot().order, ['w2', '__ungrouped__', 'w1'])

  // The state route now serves that order.
  const stateRoute = makeStateRoute(state, admit)
  const stateRes = fakeRes()
  await stateRoute.handler(fakeReq(), stateRes)
  assert.deepEqual(JSON.parse(stateRes.body).order, ['w2', '__ungrouped__', 'w1'])

  for (const body of ['not json', '{}', '{"order":"x"}', '{"order":["bad/id"]}', '{"order":[42]}', '{"order":[{"id":"w1"}]}']) {
    const bad = fakeRes()
    await route.handler(fakeReq({ method: 'POST', body }), bad)
    assert.equal(bad.status, 400, body)
  }

  const tooLarge = fakeRes()
  await route.handler(fakeReq({
    method: 'POST',
    body: JSON.stringify({ order: ['w1'], pad: 'x'.repeat(300_000) }),
  }), tooLarge)
  assert.equal(tooLarge.status, 400)

  const wrongMethod = fakeRes()
  await route.handler(fakeReq({ method: 'GET' }), wrongMethod)
  assert.equal(wrongMethod.status, 405)

  const denied = fakeRes()
  await route.handler(fakeReq({ method: 'POST', remoteAddress: '10.0.0.1', body: '{"order":[]}' }), denied)
  assert.equal(denied.status, 403)
  state.dispose()
})

test('apply: registers both routes, folds turn/end events and disposes the ledger', async (t) => {
  assert.equal(name, 'dsh-session-radar')
  assert.deepEqual(inject, ['webServer', 'connection'])

  const dir = tempDir(t)
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  })

  const routes = []
  const listeners = []
  const cleanups = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    on(event, handler) {
      listeners.push([event, handler])
      return () => {}
    },
    get() {
      return undefined // no sessionController/sessionQuery: backfill skips silently
    },
    connection: stubConnection(),
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
  }

  apply(ctx)
  assert.deepEqual(
    routes.map(route => route.path).sort(),
    [ORDER_ROUTE_PATH, READ_ROUTE_PATH, STATE_ROUTE_PATH].sort(),
  )

  const listener = listeners.find(([event]) => event === 'session/event')
  assert.notEqual(listener, undefined)
  const [, onSessionEvent] = listener
  assert.doesNotThrow(() => onSessionEvent({ id: 's1' }, turnEnd('error', 900, 2)))
  assert.doesNotThrow(() => onSessionEvent(undefined, undefined))
  assert.doesNotThrow(() => onSessionEvent({ id: 's2' }, { type: 'turn/start' }))

  const orderRoute = routes.find(route => route.path === ORDER_ROUTE_PATH)
  const orderRes = fakeRes()
  await orderRoute.handler(fakeReq({ method: 'POST', body: '{"order":["w1"]}' }), orderRes)
  assert.equal(orderRes.status, 200)

  const stateRoute = routes.find(route => route.path === STATE_ROUTE_PATH)
  const res = fakeRes()
  await stateRoute.handler(fakeReq(), res)
  assert.deepEqual(JSON.parse(res.body).outcomes, { s1: { kind: 'error', at: 900, seq: 2 } })
  assert.deepEqual(JSON.parse(res.body).order, ['w1'])

  for (const cleanup of cleanups.reverse()) assert.doesNotThrow(cleanup)

  const stateFile = join(dir, 'dsh-session-radar', 'state.json')
  const stored = JSON.parse(readFileSync(stateFile, 'utf8'))
  assert.deepEqual(stored.outcomes, { s1: { kind: 'error', at: 900, seq: 2 } })
  assert.deepEqual(stored.order, ['w1'])
})

test('apply: backfill folds recent logs once, skips excluded rows and caps concurrency', async (t) => {
  const dir = tempDir(t)
  // A fresh outcome for `fresh` proves the backfill skips logs it cannot improve on.
  const seeded = {
    version: 1,
    baseline: 1,
    read: {},
    outcomes: { fresh: { kind: 'completed', at: 10, seq: 1 } },
  }
  mkdirSync(join(dir, 'dsh-session-radar'), { recursive: true })
  writeFileSync(join(dir, 'dsh-session-radar', 'state.json'), JSON.stringify(seeded))

  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  })

  const now = Date.now()
  const recent = Array.from({ length: 8 }, (_, index) => ({
    sessionId: `recent-${index}`,
    updatedAt: now - 1000 - index,
    blank: false,
  }))
  const rows = [
    ...recent,
    { sessionId: 'fresh', updatedAt: 5 },
    { sessionId: 'sub', updatedAt: now - 1000, origin: 'subagent' },
    { sessionId: 'blank', updatedAt: now - 1000, blank: true },
    { sessionId: 'old', updatedAt: now - 8 * 24 * 60 * 60 * 1000 },
  ]

  let inFlight = 0
  let maxInFlight = 0
  const read = []
  const query = {
    async readSession(id) {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise(resolve => setTimeout(resolve, 2))
      inFlight -= 1
      read.push(id)
      return { events: [turnEnd('completed', now - 500, 1)] }
    },
  }
  const controller = { async list() { return { items: rows } } }

  const routes = []
  const cleanups = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    on() { return () => {} },
    get(service) {
      if (service === 'sessionController') return controller
      if (service === 'sessionQuery') return query
      return undefined
    },
    connection: stubConnection(),
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
  }

  apply(ctx)
  const deadline = Date.now() + 3000
  while (read.length < recent.length && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.deepEqual(read.slice().sort(), recent.map(row => row.sessionId).sort())
  assert.equal(maxInFlight <= 3, true)
  assert.equal(maxInFlight > 1, true)

  const stateRoute = routes.find(route => route.path === STATE_ROUTE_PATH)
  const res = fakeRes()
  await stateRoute.handler(fakeReq(), res)
  const outcomes = JSON.parse(res.body).outcomes
  for (const row of recent) {
    assert.deepEqual(outcomes[row.sessionId], { kind: 'completed', at: now - 500, seq: 1 })
  }
  assert.deepEqual(outcomes.fresh, { kind: 'completed', at: 10, seq: 1 })
  assert.equal(outcomes.sub, undefined)
  assert.equal(outcomes.blank, undefined)
  assert.equal(outcomes.old, undefined)

  for (const cleanup of cleanups.reverse()) assert.doesNotThrow(cleanup)
})

test('apply: the backfill retries until the session services become available', async (t) => {
  const dir = tempDir(t)
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  })

  // The services are absent when apply runs and appear later, which is the
  // boot order that used to strand the backfill permanently.
  let ready = false
  const reads = []
  const sessionController = {
    async list() {
      return { items: [{ sessionId: 'late', updatedAt: Date.now() }] }
    },
  }
  const sessionQuery = {
    async readSession(id) {
      reads.push(id)
      return { events: [turnEnd('completed', 100, 1)] }
    },
  }

  const cleanups = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    on() {
      return () => {}
    },
    get(service) {
      if (!ready) return undefined
      if (service === 'sessionController') return sessionController
      if (service === 'sessionQuery') return sessionQuery
      return undefined
    },
    connection: stubConnection(),
    webServer: {
      register() {
        return () => {}
      },
    },
  }

  apply(ctx)
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.deepEqual(reads, [])
  ready = true
  const deadline = Date.now() + 3000
  while (reads.length === 0 && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  assert.deepEqual(reads, ['late'])

  for (const cleanup of cleanups.reverse()) assert.doesNotThrow(cleanup)
})
test('route guard: the host admission layer is consulted first and its status is used', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()

  // 401 from the host means "no credential"; it must not be flattened to 403.
  const unauthorized = makeStateRoute(state, stubGuard({ rejection: 401 }))
  const res401 = fakeRes()
  await unauthorized.handler(fakeReq({}), res401)
  assert.equal(res401.status, 401)
  assert.equal(JSON.parse(res401.body).error, 'unauthorized')

  // 403 from the host means "untrusted origin".
  const forbidden = makeStateRoute(state, stubGuard({ rejection: 403 }))
  const res403 = fakeRes()
  await forbidden.handler(fakeReq({}), res403)
  assert.equal(res403.status, 403)

  // The write routes run the same guard.
  const read403 = makeReadRoute(state, stubGuard({ rejection: 403 }))
  const readRes = fakeRes()
  await read403.handler(fakeReq({ method: 'POST', body: '{"marks":[]}' }), readRes)
  assert.equal(readRes.status, 403)
  state.dispose()
})

test('route guard: loopback is still required while remote authorities stay off', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()

  // The host admits, but the socket is not loopback and the deployment has not
  // opted into remote authorities, so the second layer still refuses.
  const route = makeStateRoute(state, stubGuard())
  const lanRes = fakeRes()
  await route.handler(fakeReq({ remoteAddress: '10.0.0.9' }), lanRes)
  assert.equal(lanRes.status, 403)
  assert.equal(JSON.parse(lanRes.body).error, 'forbidden: loopback-only')

  const okRes = fakeRes()
  await route.handler(fakeReq({}), okRes)
  assert.equal(okRes.status, 200)
  state.dispose()
})

test('route guard: an operator who opted into remote authorities is not fenced out', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()

  // Regression: a hard loopback rule used to 403 a supported trustedHosts
  // deployment -- the plugin broke exactly where the host said it was fine.
  const route = makeStateRoute(state, stubGuard({ allowsRemote: true }))
  const res = fakeRes()
  await route.handler(fakeReq({
    remoteAddress: '10.0.0.9',
    headers: { host: 'radar.example:3080', origin: 'https://radar.example:3080' },
  }), res)
  assert.equal(res.status, 200)
  state.dispose()
})

test('route guard: a throwing admission layer refuses instead of allowing', async (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'state.json')
  const state = new RadarState(file, { now: () => NOW, fs: memoryFs(file), saveDelay: 60_000 })
  state.load()

  const guard = makeRouteGuard({
    allowsRemoteAuthorities: false,
    requestRejection() {
      throw new Error('connection unavailable')
    },
  })
  const route = makeStateRoute(state, guard)
  const res = fakeRes()
  await route.handler(fakeReq({}), res)
  assert.equal(res.status, 403)
  assert.equal(JSON.parse(res.body).error, 'forbidden: admission unavailable')
  state.dispose()
})
