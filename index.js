/**
 * Host half of the session-radar bundle.
 *
 * It owns one durable ledger — read marks and the last turn outcome per
 * session — under `<dshHome>/dsh-session-radar/state.json`, serves it to the
 * browser through two loopback-only routes, and keeps it current from two
 * sources: live `session/event` turn endings, and a bounded backfill that folds
 * the tail of recent session logs on boot.
 *
 * The browser half stays a pure view: no localStorage, no cross-browser
 * disagreement about what has been read.
 * @module @you-renjun/dsh-session-radar
 */

import { homedir } from 'node:os'
import { join } from 'node:path'

import { foldTurnOutcome, isOutcomeFresh, normalizeOutcome } from './host/outcome.js'
import { makeOrderRoute, makeReadRoute, makeRouteGuard, makeStateRoute } from './host/routes.js'
import { RadarState } from './host/state.js'

export const name = 'dsh-session-radar'

/**
 * The route family needs the web server, and every route runs through the
 * host's admission layer first (`connection.requestRejection`). The optional
 * session services are looked up through `ctx.get`, not injected: a host
 * without them simply has no backfill, and the plugin still serves the ledger.
 */
export const inject = ['webServer', 'connection']

/** Backfill only looks at sessions this recent. */
const BACKFILL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

/** Backfill reads at most this many sessions per boot. */
const BACKFILL_LIMIT = 80

/** Concurrent `readSession` calls during backfill. */
const BACKFILL_CONCURRENCY = 3

/** How many times the ledger waits for the optional session services to appear. */
const BACKFILL_RETRY_LIMIT = 10

/** Delay between those checks; the session tree can start after this plugin. */
const BACKFILL_RETRY_DELAY_MS = 500

/**
 * Resolve the DSH home directory.
 * @param env - environment map, injectable for tests.
 * @returns `DSH_HOME` when set, otherwise `~/.dsh`.
 */
export function resolveDshHome(env = process.env) {
  const configured = env && typeof env.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  if (configured !== '') return configured
  return join(homedir(), '.dsh')
}

/**
 * Run `worker` over `items` with at most `limit` in flight.
 *
 * Small enough to stay local: the backfill is the only user, and pulling in a
 * concurrency helper would break the bundle's zero-dependency rule.
 * @param items - work items.
 * @param limit - maximum concurrent workers.
 * @param worker - async per-item function.
 */
async function runPool(items, limit, worker) {
  let index = 0
  const width = Math.min(Math.max(1, limit), items.length)
  const workers = Array.from({ length: width }, async () => {
    while (index < items.length) {
      const item = items[index]
      index += 1
      await worker(item)
    }
  })
  await Promise.all(workers)
}

/**
 * Fold recent session logs into the ledger.
 *
 * Sessions already described by a fresh outcome are skipped; a single read
 * failure only warns, so one unreadable log cannot stop the rest. Aborting the
 * signal ends the walk between items.
 * @param ctx - host context.
 * @param state - the ledger.
 * @param signal - abort signal owned by the plugin effect.
 */
async function backfill(ctx, state, signal) {
  let controller
  let query
  try {
    controller = typeof ctx.get === 'function' ? ctx.get('sessionController') : undefined
    query = typeof ctx.get === 'function' ? ctx.get('sessionQuery') : undefined
  } catch {
    return
  }
  if (!controller || typeof controller.list !== 'function') return
  if (!query || typeof query.readSession !== 'function') return

  const cutoff = Date.now() - BACKFILL_WINDOW_MS
  let listed
  try {
    listed = await controller.list({}, signal)
  } catch (error) {
    if (!signal.aborted) console.warn('[session-radar] backfill listing failed', error)
    return
  }
  if (signal.aborted) return

  const items = listed !== null && typeof listed === 'object' && Array.isArray(listed.items)
    ? listed.items
    : []
  const outcomes = () => state.getSnapshot().outcomes
  const candidates = items
    .filter(row => row !== null && typeof row === 'object')
    .filter(row => row.blank !== true && row.origin !== 'subagent')
    .filter(row => {
      const updatedAt = Number(row.updatedAt)
      return Number.isFinite(updatedAt) && updatedAt >= cutoff
    })
    .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt))
    .slice(0, BACKFILL_LIMIT)
    .filter(row => !isOutcomeFresh(outcomes()[row.sessionId], row.updatedAt))

  await runPool(candidates, BACKFILL_CONCURRENCY, async (row) => {
    if (signal.aborted) return
    const sessionId = row.sessionId
    try {
      const snapshot = await query.readSession(sessionId)
      if (signal.aborted) return
      const outcome = foldTurnOutcome(snapshot !== null && typeof snapshot === 'object' ? snapshot.events : undefined)
      if (outcome !== null) state.setOutcome(sessionId, outcome)
    } catch (error) {
      if (!signal.aborted) console.warn('[session-radar] backfill read failed', sessionId, error)
    }
  })
}

/**
 * Mount the host half.
 * @param ctx - host plugin context with the web server.
 */
export function apply(ctx) {
  const directory = join(resolveDshHome(), 'dsh-session-radar')
  const state = new RadarState(join(directory, 'state.json'))
  try {
    state.load()
  } catch (error) {
    // load() is defensive, but a ledger that cannot be prepared still must not
    // fail activation: the routes serve the in-memory snapshot from here.
    console.warn('[session-radar] failed to load the state ledger', error)
  }

  ctx.effect(() => {
    const guard = makeRouteGuard(ctx.connection)
    const disposers = [makeStateRoute(state, guard), makeReadRoute(state, guard), makeOrderRoute(state, guard)]
      .map(route => ctx.webServer.register(route))
    return () => {
      for (const dispose of disposers.splice(0)) {
        try {
          dispose()
        } catch (error) {
          console.warn('[session-radar] failed to release a route', error)
        }
      }
    }
  }, 'session-radar: state routes')

  ctx.on('session/event', (session, event) => {
    // A listener that throws into the session pipeline would break live turns;
    // everything here is best effort and fully guarded.
    try {
      if (event === null || typeof event !== 'object' || event.type !== 'turn/end') return
      const id = session !== null && typeof session === 'object'
        ? (typeof session.id === 'string' ? session.id : undefined)
        : undefined
      if (id === undefined) return
      const data = event.data
      const reason = data !== null && typeof data === 'object' ? data.reason : undefined
      const kind = reason !== null && typeof reason === 'object' ? reason.kind : undefined
      const outcome = normalizeOutcome(kind, event.time, event.seq)
      if (outcome !== null) state.setOutcome(id, outcome)
    } catch (error) {
      console.warn('[session-radar] outcome listener failed', error)
    }
  })

  ctx.effect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    let timer = null
    let attempts = 0

    // The session tree can start after this plugin (sessionController and
    // sessionQuery are optional lookups, not injects), so a missing service is
    // retried for a few seconds instead of stranding the backfill until the
    // next boot. `backfill` looks the services up again itself.
    const start = () => {
      timer = null
      if (signal.aborted) return
      const hasController = typeof ctx.get === 'function' && ctx.get('sessionController') !== undefined
      const hasQuery = typeof ctx.get === 'function' && ctx.get('sessionQuery') !== undefined
      if (!hasController || !hasQuery) {
        attempts += 1
        if (attempts <= BACKFILL_RETRY_LIMIT) {
          timer = setTimeout(start, BACKFILL_RETRY_DELAY_MS)
          if (timer !== null && typeof timer.unref === 'function') timer.unref()
        }
        return
      }
      void backfill(ctx, state, signal)
        .catch((error) => {
          if (!signal.aborted) console.warn('[session-radar] backfill failed', error)
        })
        .finally(() => {
          if (!signal.aborted) state.flush()
        })
    }

    start()

    return () => {
      controller.abort()
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      state.dispose()
    }
  }, 'session-radar: state ledger')
}