// Core-logic tests for the session-radar client bundle.
//
// The bundle is a browser module (no import/export syntax), so this test
// evaluates the real source with a stub `window.__ModuleLoader__`, then calls
// the captured factory with a minimal React stub and pulls the pure functions
// out of `__test`. Nothing here touches the DOM or the plugin runtime.
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

// The client half is split into package-local chunks (client.js + one
// client.<name>.js per layer). The browser loads them on demand through
// `require.async`; the test loads the same files in the same order by hand:
// each chunk registers into `registrations`, then the entry factory drives
// the chunk factories the way `require.async` would on the page.
import { readdirSync } from 'node:fs'
const entrySource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const chunkFiles = readdirSync(new URL('..', import.meta.url))
  .filter(name => /^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/.test(name))
  .sort()

const registrations = new Map()
const window = { __ModuleLoader__: { load(spec) { registrations.set(spec.chunk ?? spec.id, spec) } } }
new Function('window', entrySource)(window)
for (const name of chunkFiles) {
  const source = readFileSync(new URL('../' + name, import.meta.url), 'utf8')
  new Function('window', source)(window)
}
const captured = registrations.get('@you-renjun/dsh-session-radar')
if (captured === undefined || typeof captured.factory !== 'function') {
  throw new Error('entry client.js did not register a factory')
}

const ReactStub = {
  createElement(type, props, ...children) { return { type, props, children } },
  useSyncExternalStore(subscribe, getSnapshot) { return getSnapshot() },
  // The deck is wrapped in an error boundary; the stub just needs a base class
  // that tolerates `extends` and a state field.
  Component: class Component {
    constructor(props) { this.props = props; this.state = {} }
  },
  // Hooks delegate to an active harness when one is installed (see
  // `renderWithHooks`), and otherwise fall back to inert stubs. The indirection
  // exists because the bundle closes over this object at load time: a harness
  // that swapped it wholesale would have no effect on components that were
  // built before the swap.
  useState(initial) {
    return hookHost === null
      ? [typeof initial === 'function' ? initial() : initial, () => {}]
      : hookHost.useState(initial)
  },
  useMemo(fn, deps) { return hookHost === null ? fn() : hookHost.useMemo(fn, deps) },
  useEffect(fn, deps) { if (hookHost !== null) hookHost.useEffect(fn, deps) },
  useRef(initial) { return hookHost === null ? { current: initial } : hookHost.useRef(initial) },
  useLayoutEffect() {},
  useCallback(fn, deps) { return hookHost === null ? fn : hookHost.useCallback(fn, deps) },
  useSyncExternalStore(subscribe, getSnapshot) {
    return hookHost === null ? getSnapshot() : hookHost.useSyncExternalStore(subscribe, getSnapshot)
  },
  memo(component) { return component },
}

/** The harness currently driving the shared React stub, when one is active. */
let hookHost = null

// The page shell provides `dsh-client-ui-primitives` from its platform module
// table, so the bundle may require it. These stubs are component identities:
// the React stub records `type` without invoking it, so the assertions below
// match on the function identity rather than on a render side effect.
const PrimitiveNames = new Map()
/** Define one primitive stub and remember which export name it stands for. */
function primitive(name) {
  const component = props => ({ type: name, props })
  component.displayName = name
  PrimitiveNames.set(component, name)
  return component
}
const PrimitivesStub = {
  DisclosureRow: primitive('DisclosureRow'),
  StateDot: primitive('StateDot'),
  TextShimmer: primitive('TextShimmer'),
  Tag: primitive('Tag'),
  // Mirrors the shell's `relativeTime`: same bucket edges, same shape, so a
  // test that pins a boundary is pinning the contract we actually consume.
  relativeTime: (from, to) => {
    const age = Math.max(0, to - from)
    const minute = 60 * 1000
    const hour = 60 * minute
    const day = 24 * hour
    if (age < minute) return { unit: 'now', n: 0 }
    if (age < hour) return { unit: 'minutes', n: Math.floor(age / minute) }
    if (age < day) return { unit: 'hours', n: Math.floor(age / hour) }
    if (age < 30 * day) return { unit: 'days', n: Math.floor(age / day) }
    return { unit: 'months', n: Math.floor(age / (30 * day)) }
  },
}
/** Tone of every group counter in `tree`, in render order. The counters are
 *  hand-built spans carrying `data-tone`, no longer the official Tag; reading
 *  the attribute keeps one helper for both shapes. */
function tagOnes(tree) {
  const tones = []
  for (const node of findNodes(tree, () => true)) {
    if (node.props != null && node.props.className === 'sr-chip') tones.push(node.props['data-tone'])
  }
  return tones
}

/** Primitive names that appear as an element type anywhere in `tree`. */
function usedPrimitives(tree) {
  const found = new Set()
  for (const node of findNodes(tree, () => true)) {
    const name = PrimitiveNames.get(node.type)
    if (name !== undefined) found.add(name)
  }
  return found
}

const requireStub = name => {
  if (name === 'react') return ReactStub
  if (name === '@deepseek-ai/dsh-client-ui-primitives') return PrimitivesStub
  throw new Error('unexpected ' + name)
}
// apply() pulls the four logic chunks through require.async; the test
// already materialized them, so serve them straight from the registry.
requireStub.async = async spec => registrations.get(spec.slice(2)).factory(env)
// Chunk factories read the shared environment from the scoped globals the
// entry stages on the page; the test mirrors that staging exactly.
const env = { React: ReactStub, h: ReactStub.createElement, relativeTime: PrimitivesStub.relativeTime, TextShimmer: PrimitivesStub.TextShimmer }
window.__DSH_RADAR_ENV__ = env
const stateExports = registrations.get('client.state.js').factory(env)
env.state = stateExports
window.__DSH_RADAR_STATE__ = stateExports
const cssExports = registrations.get('client.css.js').factory(env)
const glyphExports = registrations.get('client.glyphs.js').factory(env)
const runnerExports = registrations.get('client.runner.js').factory(env)
// The panel layer is inlined in the entry: its factory returns the plugin
// surface directly (apply + __test), fed by the chunk exports.
const api = captured.factory(requireStub)
// The panel layer is inlined in the entry; buildPlugin runs inside apply
// after the chunks materialize. Reuse the already-materialized exports:
// the __test passthrough comes straight from buildPlugin's plugin surface.
const pluginSurface = api.buildPlugin(env, stateExports, cssExports.CSS, glyphExports, runnerExports)
const core = pluginSurface.__test

const NOW = new Date(2026, 0, 20, 12, 0, 0).getTime()

/** Poll until `predicate` holds; avoids fixed sleeps that flake under load. */
async function waitFor(predicate, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs
  while (!predicate() && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  return predicate()
}

const ZERO_VIEW = { loaded: false, baseline: NOW, read: {}, outcomes: {}, order: [] }
const LOADED_VIEW = { loaded: true, baseline: 1000, read: { old: 500 }, outcomes: {}, order: [] }

/** Fetch stand-in whose answer the test controls. */
function fakeFetch(answer) {
  const calls = []
  const fn = async (url, init) => {
    calls.push({ url, init })
    return answer(url, init)
  }
  fn.calls = calls
  return fn
}

test('bundle identity: module id, inject list and exported surface', () => {
  assert.equal(captured.id, '@you-renjun/dsh-session-radar')
  assert.deepEqual(api.inject, ['slots', 'sessions', 'workspaces', 'locale', 'uiWorkspace', 'layout', 'contextMenus'])
  assert.equal(typeof api.apply, 'function')
  assert.equal(core.PANEL_ID, 'session-radar')
  assert.equal(core.PANEL_ORDER, 30)
  assert.equal(core.STATE_URL, '/api/dsh-session-radar/state')
  assert.equal(core.READ_URL, '/api/dsh-session-radar/read')
})

test('dictionaries: zh and en carry the same keys, including every {n} placeholder', () => {
  const zh = core.dictionaries.zh
  const en = core.dictionaries.en
  const keys = Object.keys(zh).sort()
  assert.deepEqual(Object.keys(en).sort(), keys)
  assert.equal(keys.length, 50)
  assert.deepEqual(keys, [
    'action.close',
    'action.markAllRead',
    'action.refresh',
    'action.refreshBusy',
    'action.refreshFailed',
    'empty.filtered',
    'empty.sessions',
    'entry.label',
    'filter.active',
    'filter.clear',
    'filter.pending',
    'filter.pendingNote',
    'filter.running',
    'filter.runningNote',
    'filter.unread',
    'filter.unreadNote',
    'group.drag',
    'group.more',
    'group.newSession',
    'group.sessions',
    'group.ungrouped',
    'launcher.more',
    'launcher.subagents',
    'menu.failed',
    'menu.pending',
    'menu.running',
    'menu.unread',
    'panel.subtitle',
    'panel.title',
    'row.markRead',
    'row.more',
    'row.pinned',
    'row.unread',
    'status.done',
    'status.ended',
    'status.failed',
    'status.loading',
    'status.pending',
    'status.running',
    'status.subagent',
    'status.unknown',
    'summary.failed',
    'summary.pending',
    'summary.running',
    'summary.subagents',
    'summary.unread',
    'time.days',
    'time.hours',
    'time.justNow',
    'time.minutes',
  ])
  assert.equal(zh['menu.pending'], '待确认')
  assert.equal(en['menu.pending'], 'Needs you')
  assert.equal(zh['menu.running'], '进行中')
  assert.equal(en['menu.running'], 'Running')
  assert.equal(zh['menu.failed'], '失败')
  assert.equal(en['menu.failed'], 'Failed')
  assert.equal(zh['menu.unread'], '未读')
  assert.equal(en['menu.unread'], 'Unread')
  assert.equal(zh['summary.subagents'], '子代理')
  assert.equal(en['summary.subagents'], 'Subagents')
  assert.equal(zh['status.subagent'], '子代理运行中')
  assert.equal(en['status.subagent'], 'Subagent running')
  assert.equal(zh['group.drag'], '拖动排序')
  assert.equal(en['group.drag'], 'Reorder group')
  assert.equal(zh['row.more'], '更多操作')
  assert.equal(en['row.more'], 'More actions')
  assert.equal(zh['filter.running'], '进行中')
  assert.equal(en['filter.running'], 'Running')
  assert.equal(zh['filter.pending'], '待确认')
  assert.equal(en['filter.pending'], 'Needs you')
  assert.equal(zh['empty.filtered'], '没有符合筛选条件的会话')
  assert.equal(en['empty.filtered'], 'No sessions match this filter')
  assert.equal(zh['summary.pending'], '待确认')
  assert.equal(en['summary.pending'], 'Needs you')
  assert.equal(zh['status.pending'], '待确认')
  assert.equal(en['status.pending'], 'Needs you')
  for (const key of ['time.minutes', 'time.hours', 'time.days']) {
    assert.equal(zh[key].includes('{n}'), true)
    assert.equal(en[key].includes('{n}'), true)
  }
  assert.equal(zh['time.justNow'].includes('{n}'), false)
  assert.equal(en['time.justNow'].includes('{n}'), false)
})

test('sanitizeView: host payload shapes, with corrupt values as the unloaded view', () => {
  const now = 999
  assert.deepEqual(core.sanitizeView(null, now), { loaded: false, baseline: now, read: {}, outcomes: {}, order: [] })
  assert.deepEqual(core.sanitizeView('nope', now), { loaded: false, baseline: now, read: {}, outcomes: {}, order: [] })
  assert.deepEqual(core.sanitizeView([], now), { loaded: false, baseline: now, read: {}, outcomes: {}, order: [] })
  assert.deepEqual(core.sanitizeView({}, now), { loaded: true, baseline: now, read: {}, outcomes: {}, order: [] })

  const view = core.sanitizeView({
    version: 1,
    baseline: 1234,
    read: { a: 5, b: -1, c: 'x' },
    outcomes: {
      x: { kind: 'error', at: 10, seq: 2 },
      y: { kind: 'nope', at: 5, seq: 1 },
      z: null,
    },
  }, now)
  assert.deepEqual(view, {
    loaded: true,
    baseline: 1234,
    read: { a: 5 },
    outcomes: { x: { kind: 'error', at: 10, seq: 2 } },
    order: [],
  })

  const ordered = core.sanitizeView({
    baseline: 1234,
    read: {},
    outcomes: {},
    order: ['w1', 'w1', 'bad/id', 42, '__ungrouped__', 'a..b'],
  }, now)
  assert.deepEqual(ordered.order, ['w1', '__ungrouped__'])
  assert.deepEqual(core.sanitizeView({ order: 'nope' }, now).order, [])
})

test('mergeRead: monotonic, validated, and a fresh object every time', () => {
  const read = { a: 100 }
  const merged = core.mergeRead(read, [
    { id: 'a', at: 50 },
    { id: 'b', at: 200 },
    { id: 'c', at: 0 },
    { id: 'd', at: '300' },
    { id: '', at: 1 },
    { id: 'x/y', at: 1 },
    { id: 'x\\y', at: 1 },
    { id: 'a..b', at: 1 },
    null,
  ])
  assert.deepEqual(merged, { a: 100, b: 200 })
  assert.notEqual(merged, read)
  assert.deepEqual(read, { a: 100 })
})

test('statusOf: running wins, then the folded outcome kind', () => {
  const outcomes = {
    done: { kind: 'completed', at: 10, seq: 1 },
    failed: { kind: 'error', at: 20, seq: 2 },
    aborted: { kind: 'aborted', at: 30, seq: 3 },
  }
  assert.equal(core.statusOf({ id: 'running', running: true }, outcomes), 'running')
  assert.equal(core.statusOf({ id: 'done' }, outcomes), 'done')
  assert.equal(core.statusOf({ id: 'failed' }, outcomes), 'failed')
  assert.equal(core.statusOf({ id: 'aborted' }, outcomes), 'ended')
  assert.equal(core.statusOf({ id: 'missing' }, outcomes), 'unknown')
  assert.equal(core.statusOf(null, outcomes), 'unknown')
  assert.equal(core.statusOf({ id: 'done' }, undefined), 'unknown')
})

test('isUnreadRow: baseline floor, newer read marks, running rows never unread', () => {
  const base = { loaded: true, baseline: 100, read: {}, outcomes: {} }
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 100 }, base), false)
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 101 }, base), true)
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 101, running: true }, base), false)
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 100 }, { ...base, read: { a: 100 } }), false)
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 150 }, { ...base, read: { a: 200 } }), false)
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 150 }, { ...base, read: { a: 120 } }), true)
  // The host state is not loaded yet: nothing may look unread.
  assert.equal(core.isUnreadRow({ id: 'a', updatedAt: 999 }, { ...base, loaded: false }), false)
  assert.equal(core.isUnreadRow(null, base), false)
  assert.equal(core.isUnreadRow({ id: 'a' }, base), false)
})

test('live status: a statusMap running=true wins over the catalog row', () => {
  const statusMap = new Map([['run', { running: true }]])
  const row = { id: 'run', running: false, updatedAt: 900 }
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }

  assert.equal(core.statusOf(row, {}, statusMap), 'running')
  assert.equal(core.isUnreadRow(row, readState, statusMap), false)
  // Without the live map the same row is ordinary unread news.
  assert.equal(core.isUnreadRow(row, readState), true)

  const model = core.buildViewModel(
    [row],
    { items: [{ workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['run'] }] },
    readState,
    NOW,
    statusMap,
  )
  assert.equal(model.counts.running, 1)
  assert.equal(model.counts.unread, 0)
  assert.equal(model.groups[0].counts.running, 1)
  assert.equal(model.groups[0].defaultOpen, true)
})

test('live status: a non-boolean reading falls back to the catalog row', () => {
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }
  const statusMap = new Map([
    ['a', { running: undefined }],
    ['b', {}],
  ])
  assert.equal(core.statusOf({ id: 'a', running: true }, {}, statusMap), 'running')
  assert.equal(core.statusOf({ id: 'b', running: false }, {}, statusMap), 'unknown')
  assert.equal(core.isUnreadRow({ id: 'a', running: true, updatedAt: 999 }, readState, statusMap), false)

  // An explicit false also wins over a stale catalog running=true.
  assert.equal(core.statusOf({ id: 'a', running: true }, {}, new Map([['a', { running: false }]])), 'unknown')
  // A missing entry falls back to the catalog flag.
  assert.equal(core.statusOf({ id: 'missing', running: true }, {}, statusMap), 'running')
})

test('live status: pendingInteraction marks a session as waiting for the user', () => {
  const statusMap = new Map([['wait', { running: false, pendingInteraction: { kind: 'question' } }]])
  const row = { id: 'wait', running: false, updatedAt: 900 }
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }

  assert.equal(core.statusOf(row, {}, statusMap), 'pending')
  // Waiting for the user is not "completed unread": no tag and no mark-read.
  assert.equal(core.isUnreadRow(row, readState, statusMap), false)
  // Without the live map the row is just an ordinary unread session again.
  assert.equal(core.isUnreadRow(row, readState), true)

  const model = core.buildViewModel(
    [row],
    { items: [{ workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['wait'] }] },
    readState,
    NOW,
    statusMap,
  )
  assert.equal(model.counts.pending, 1)
  assert.equal(model.counts.running, 0)
  assert.equal(model.counts.unread, 0)
  assert.equal(model.groups[0].counts.pending, 1)
  assert.equal(model.groups[0].defaultOpen, true)
})

test('live status: only approval, plan-review and question count as pending', () => {
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }
  const row = { id: 'x', running: false, updatedAt: 900 }
  for (const kind of ['approval', 'plan-review', 'question']) {
    const statusMap = new Map([['x', { running: false, pendingInteraction: { kind } }]])
    assert.equal(core.statusOf(row, {}, statusMap), 'pending', kind)
    assert.equal(core.isUnreadRow(row, readState, statusMap), false, kind)
  }

  // A non-official interaction kind is invisible: no pending state, no count.
  const custom = new Map([['x', { running: false, pendingInteraction: { kind: 'custom-thing' } }]])
  assert.equal(core.statusOf(row, {}, custom), 'unknown')
  assert.equal(core.isUnreadRow(row, readState, custom), true)
  assert.equal(core.groupCounts([row], {}, readState, custom).pending, 0)
  // A bare truthy flag or a missing kind is not one of the three either.
  assert.equal(core.statusOf(row, {}, new Map([['x', { running: true, pendingInteraction: true }]])), 'running')
  assert.equal(core.statusOf(row, {}, new Map([['x', { running: false, pendingInteraction: {} }]])), 'unknown')
})

test('live status: pending groups sort below running and above unread', () => {
  const statusMap = new Map([
    ['run', { running: true }],
    ['wait', { running: false, pendingInteraction: { kind: 'approval' } }],
  ])
  const readState = {
    loaded: true,
    baseline: 100,
    read: { q1: 300 },
    outcomes: {},
  }
  const groups = [
    { id: 'unread', sessions: [{ id: 'u1', updatedAt: 900 }] },
    { id: 'pending', sessions: [{ id: 'wait', updatedAt: 200 }] },
    { id: 'running', sessions: [{ id: 'run', updatedAt: 10 }] },
    { id: 'quiet', sessions: [{ id: 'q1', updatedAt: 300 }] },
  ]
  const ordered = core.orderGroups(groups, readState.outcomes, readState, statusMap)
  assert.deepEqual(ordered.map(group => group.id), ['running', 'pending', 'unread', 'quiet'])
})

test('live status: pendingInteraction outranks a live running turn', () => {
  // The real field case: the agent's turn is still open while the user is being
  // asked a question. Officially that is the amber "needs you" state, so the
  // pending count must win over running.
  const statusMap = new Map([
    ['both', { running: true, pendingInteraction: { kind: 'plan-review' } }],
  ])
  const row = { id: 'both', running: false, updatedAt: 900 }
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }

  assert.equal(core.statusOf(row, {}, statusMap), 'pending')
  assert.equal(core.isUnreadRow(row, readState, statusMap), false)
  assert.deepEqual(
    core.groupCounts([row], {}, readState, statusMap),
    { running: 0, pending: 1, subagents: 0, unread: 0, failed: 0, unreadFailed: 0 },
  )

  const model = core.buildViewModel(
    [row],
    { items: [{ workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['both'] }] },
    readState,
    NOW,
    statusMap,
  )
  assert.equal(model.counts.running, 0)
  assert.equal(model.counts.pending, 1)
  assert.equal(model.groups[0].defaultOpen, true)
})

test('groupSessions: workspace ownership, first match wins, filters and empty groups', () => {
  const rows = [
    { id: 'a', updatedAt: 100, cwd: '/p/one' },
    { id: 'b', updatedAt: 200, cwd: '/p/two' },
    { id: 'c', updatedAt: 300, cwd: '/p/one' },
    { id: 'd', updatedAt: 400 },
    { id: 'blank', blank: true, updatedAt: 500 },
    { id: 'sub', origin: 'subagent', updatedAt: 600 },
    { id: 'arch', updatedAt: 700 },
  ]
  const workspaces = {
    items: [
      { workspaceId: 'w0', title: 'Zero', path: '/p/zero', sessionIds: ['a'] },
      { workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['a', 'c', 'sub', 'arch', 'gone'] },
      { workspaceId: 'w2', title: 'Two', path: '/p/two', sessionIds: ['b'] },
      { workspaceId: 'w3', title: 'Empty', path: '/p/empty', sessionIds: [] },
    ],
    archivedSessionIds: ['arch'],
  }
  const groups = core.groupSessions(rows, workspaces, workspaces.archivedSessionIds)

  assert.deepEqual(groups.map(group => group.id), ['w0', 'w1', 'w2', core.UNGROUPED_ID])
  assert.deepEqual(groups[0].sessions.map(row => row.id), ['a'])
  assert.deepEqual(groups[1].sessions.map(row => row.id), ['c'])
  assert.deepEqual(groups[2].sessions.map(row => row.id), ['b'])
  assert.deepEqual(groups[3].sessions.map(row => row.id), ['d'])
  assert.equal(groups[3].title, '未分组')
  assert.equal(groups.some(group => group.id === 'w3'), false)

  assert.deepEqual(core.groupSessions(undefined, undefined, undefined), [])
  assert.deepEqual(core.groupSessions(rows, { items: [] }, []).map(group => group.id), [core.UNGROUPED_ID])
})

test('orderSessions: running first, unread next, then newest-first', () => {
  const readState = { loaded: true, baseline: 50, read: {}, outcomes: {} }
  const sessions = [
    { id: 'read-old', updatedAt: 40 },
    { id: 'unread-old', updatedAt: 60 },
    { id: 'running', updatedAt: 10, running: true },
    { id: 'unread-new', updatedAt: 70 },
    { id: 'read-new', updatedAt: 45 },
  ]
  const ordered = core.orderSessions(sessions, readState.outcomes, readState)
  assert.deepEqual(ordered.map(row => row.id), ['running', 'unread-new', 'unread-old', 'read-new', 'read-old'])
  assert.notEqual(ordered, sessions)
})

test('orderGroups: running first, then unread or failed groups, then newest activity', () => {
  // `failed-read` holds only an already-read failure: no unread news, but the
  // group must still outrank the newer all-read group. Running always leads.
  const readState = {
    loaded: true,
    baseline: 50,
    read: { n1: 900, n2: 200, bad: 300 },
    outcomes: { bad: { kind: 'error', at: 300, seq: 1 } },
  }
  const groups = [
    { id: 'quiet-new', sessions: [{ id: 'n1', updatedAt: 900 }] },
    { id: 'unread', sessions: [{ id: 'u1', updatedAt: 100 }] },
    { id: 'running', sessions: [{ id: 'r1', updatedAt: 10, running: true }] },
    { id: 'quiet-old', sessions: [{ id: 'n2', updatedAt: 200 }] },
    { id: 'failed-read', sessions: [{ id: 'bad', updatedAt: 300 }] },
  ]
  const ordered = core.orderGroups(groups, readState.outcomes, readState)
  // running → attention groups by newest (300, 100) → read-only by newest (900, 200)
  assert.deepEqual(
    ordered.map(group => group.id),
    ['running', 'failed-read', 'unread', 'quiet-new', 'quiet-old'],
  )
  // Input order is untouched.
  assert.equal(groups[0].id, 'quiet-new')
})

test('runningSubagentCount: only direct children in the catalog count', () => {
  const list = {
    byId: {
      parent: { id: 'parent', running: false },
      child: { id: 'child', running: true },
      grandchild: { id: 'grandchild', running: true },
      idle: { id: 'idle', running: false },
    },
    projectionsBySession: {
      parent: { values: { subagentCatalog: [{ id: 'child' }, { id: 'idle' }] } },
      child: { values: { subagentCatalog: [{ id: 'grandchild' }] } },
    },
  }
  // Official semantics: the parent counts its direct children only. A running
  // grandchild belongs to the child, never bubbles up to the parent.
  assert.equal(core.runningSubagentCount(list, 'parent'), 1)
  assert.equal(core.runningSubagentCount(list, 'child'), 1)
  assert.equal(core.runningSubagentCount(list, 'idle'), 0)
})

test('runningSubagentCount: the live status map wins over the catalog row', () => {
  const list = {
    byId: { p: {}, c: { id: 'c', running: false }, d: { id: 'd', running: true } },
    projectionsBySession: { p: { values: { subagentCatalog: [{ id: 'c' }, { id: 'd' }] } } },
  }
  assert.equal(core.runningSubagentCount(list, 'p'), 1)
  assert.equal(core.runningSubagentCount(list, 'p', new Map([['c', { running: true }]])), 2)
  assert.equal(
    core.runningSubagentCount(list, 'p', new Map([['c', { running: false }], ['d', { running: false }]])),
    0,
  )
})

test('runningSubagentCount: missing catalogs and malformed snapshots answer 0', () => {
  assert.equal(core.runningSubagentCount(undefined, 'p'), 0)
  assert.equal(core.runningSubagentCount({ byId: {} }, 'p'), 0)
  assert.equal(core.runningSubagentCount({ projectionsBySession: { p: { values: {} } } }, 'p'), 0)
  assert.equal(
    core.runningSubagentCount({ projectionsBySession: { p: { values: { subagentCatalog: 'x' } } } }, 'p'),
    0,
  )
  assert.equal(
    core.runningSubagentCount({
      byId: { c: { running: true } },
      projectionsBySession: { p: { values: { subagentCatalog: [null, {}, { id: 'c' }] } } },
    }, 'p'),
    1,
  )
})

test('buildViewModel: running subagents are a separate subagent status, not running', () => {
  const parent = { id: 'parent', updatedAt: 500, cwd: '/p/x' }
  const child = { id: 'child', parentId: 'parent', origin: 'subagent', running: true }
  const list = {
    ids: ['parent'],
    byId: { parent, child },
    projectionsBySession: { parent: { values: { subagentCatalog: [{ id: 'child' }] } } },
  }
  const workspaces = {
    items: [{ workspaceId: 'w1', title: 'One', path: '/p/x', sessionIds: ['parent'] }],
  }
  const readState = {
    loaded: true,
    baseline: 100,
    read: {},
    outcomes: { parent: { kind: 'completed', at: 500, seq: 1 } },
  }
  const model = core.buildViewModel(list, workspaces, readState, NOW)

  assert.equal(model.counts.subagents, 1)
  assert.equal(model.counts.running, 0)
  assert.equal(model.counts.unread, 0)
  assert.equal(model.groups[0].counts.subagents, 1)
  assert.equal(model.groups[0].defaultOpen, true)
  assert.equal(core.statusOf(parent, readState.outcomes, undefined, 1), 'subagent')
  assert.equal(core.isUnreadRow(parent, readState, undefined, 1), false)
  // The subagent row itself is never a group member.
  assert.deepEqual(model.groups[0].sessions.map(row => row.id), ['parent'])
})

test('buildViewModel: a running parent stays running, subagents are not a main status', () => {
  const parent = { id: 'parent', running: true, updatedAt: 500, cwd: '/p/x' }
  const child = { id: 'child', parentId: 'parent', origin: 'subagent', running: true }
  const list = {
    ids: ['parent'],
    byId: { parent, child },
    projectionsBySession: { parent: { values: { subagentCatalog: [{ id: 'child' }] } } },
  }
  const workspaces = {
    items: [{ workspaceId: 'w1', title: 'One', path: '/p/x', sessionIds: ['parent'] }],
  }
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }
  const model = core.buildViewModel(list, workspaces, readState, NOW)

  assert.equal(model.counts.running, 1)
  assert.equal(model.counts.subagents, 0)
  assert.equal(core.statusOf(parent, {}, undefined, 1), 'running')
})

test('orderGroups: a saved order wins over automatic layering', () => {
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }
  const groups = [
    { id: 'a', sessions: [{ id: 'a1', updatedAt: 100 }] },
    { id: 'b', sessions: [{ id: 'b1', updatedAt: 900, running: true }] },
    { id: 'c', sessions: [{ id: 'c1', updatedAt: 500 }] },
  ]
  // No saved order: running first, then newest activity.
  assert.deepEqual(core.orderGroups(groups, {}, readState).map(group => group.id), ['b', 'c', 'a'])
  // Saved order wins exactly; groups missing from it are appended by layering.
  assert.deepEqual(
    core.orderGroups(groups, {}, readState, undefined, ['a', 'b']).map(group => group.id),
    ['a', 'b', 'c'],
  )
  // Unknown ids in the saved order are ignored.
  assert.deepEqual(
    core.orderGroups(groups, {}, readState, undefined, ['gone', 'c']).map(group => group.id),
    ['c', 'b', 'a'],
  )
})

test('moveGroupId: down inserts after the target, up inserts before it', () => {
  const ids = ['a', 'b', 'c', 'd']
  assert.deepEqual(core.moveGroupId(ids, 'a', 'c'), ['b', 'c', 'a', 'd'])
  assert.deepEqual(core.moveGroupId(ids, 'd', 'b'), ['a', 'd', 'b', 'c'])
  assert.deepEqual(core.moveGroupId(ids, 'b', 'c'), ['a', 'c', 'b', 'd'])
  assert.deepEqual(core.moveGroupId(ids, 'b', 'a'), ['b', 'a', 'c', 'd'])
  assert.deepEqual(core.moveGroupId(ids, 'a', 'a'), ['a', 'b', 'c', 'd'])
  assert.deepEqual(core.moveGroupId(ids, 'missing', 'a'), ['a', 'b', 'c', 'd'])
  assert.deepEqual(core.moveGroupId(undefined, 'a', 'b'), [])
  assert.deepEqual(ids, ['a', 'b', 'c', 'd'])
})

test('buildViewModel: ungrouped always collapses, a saved order is honoured', () => {
  const rows = [
    { id: 'x', updatedAt: 500, cwd: '/p/one' },
    { id: 'y', updatedAt: 900, cwd: '/p/two' },
    { id: 'z', updatedAt: 700 },
  ]
  const workspaces = {
    items: [
      { workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['x'] },
      { workspaceId: 'w2', title: 'Two', path: '/p/two', sessionIds: ['y'] },
    ],
    archivedSessionIds: [],
  }
  const readState = { loaded: true, baseline: 100, read: {}, outcomes: {} }
  const auto = core.buildViewModel(rows, workspaces, readState, NOW)
  assert.deepEqual(auto.groups.map(group => group.id), ['w2', core.UNGROUPED_ID, 'w1'])
  assert.equal(auto.groups[1].defaultOpen, false)
  assert.equal(auto.groups[0].defaultOpen, true)
  assert.equal(auto.groups[2].defaultOpen, true)

  const saved = { ...readState, order: ['w1', core.UNGROUPED_ID] }
  const model = core.buildViewModel(rows, workspaces, saved, NOW)
  assert.deepEqual(model.groups.map(group => group.id), ['w1', core.UNGROUPED_ID, 'w2'])
  assert.equal(model.groups[1].defaultOpen, false)
})

test('menuStatusOf: pending > running/subagents > failed > unread > idle', () => {
  assert.equal(
    core.menuStatusOf({ counts: { pending: 1, running: 1, subagents: 1, failed: 1, unread: 1 } }),
    'pending',
  )
  assert.equal(core.menuStatusOf({ counts: { running: 1, subagents: 1 } }), 'running')
  // The menu layer folds subagents into running (the panel keeps them separate).
  assert.equal(core.menuStatusOf({ counts: { subagents: 1 } }), 'running')
  // An UNREAD failure outranks plain unread news.
  assert.equal(core.menuStatusOf({ counts: { failed: 1, unread: 1, unreadFailed: 1 } }), 'failed')
  // A failure the reader already saw is history: the panel still counts it,
  // the sidebar row must stay quiet.
  assert.equal(core.menuStatusOf({ counts: { failed: 3, unread: 0, unreadFailed: 0 } }), 'idle')
  assert.equal(core.menuStatusOf({ counts: { failed: 3, unread: 1, unreadFailed: 0 } }), 'unread')
  assert.equal(core.menuStatusOf({ counts: { unread: 2 } }), 'unread')
  assert.equal(core.menuStatusOf({ counts: { pending: 0, running: 0, subagents: 0, failed: 0, unread: 0 } }), 'idle')
  assert.equal(core.menuStatusOf(undefined), 'idle')
  assert.equal(core.menuStatusOf({}), 'idle')
})

test('menuLabelText: idle is the plain entry label, every status appends its own', () => {
  const t = key => key
  assert.equal(core.menuLabelText('idle', t), 'entry.label')
  assert.equal(core.menuLabelText('pending', t), 'entry.label · menu.pending')
  assert.equal(core.menuLabelText('running', t), 'entry.label · menu.running')
  assert.equal(core.menuLabelText('failed', t), 'entry.label · menu.failed')
  assert.equal(core.menuLabelText('unread', t), 'entry.label · menu.unread')
  // Unknown statuses fall back to the plain label.
  assert.equal(core.menuLabelText('nope', t), 'entry.label')
})

test('buildViewModel: group counts, totals and default expansion', () => {
  const rows = [
    { id: 'run', running: true, updatedAt: 900, cwd: '/p/one' },
    { id: 'fail', running: false, updatedAt: 800, cwd: '/p/one' },
    { id: 'done', running: false, updatedAt: 700, cwd: '/p/two' },
    { id: 'old', running: false, updatedAt: 100, cwd: '/p/two' },
  ]
  const workspaces = {
    items: [
      { workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['run', 'fail'] },
      { workspaceId: 'w2', title: 'Two', path: '/p/two', sessionIds: ['done', 'old'] },
    ],
    archivedSessionIds: [],
  }
  const readState = {
    loaded: true,
    baseline: 50,
    read: { old: 100 },
    outcomes: {
      fail: { kind: 'error', at: 800, seq: 1 },
      done: { kind: 'completed', at: 700, seq: 2 },
    },
  }
  const model = core.buildViewModel(rows, workspaces, readState, NOW)

  assert.deepEqual(model.counts, { running: 1, pending: 0, subagents: 0, unread: 2, failed: 1, unreadFailed: 1 })
  assert.equal(core.badgeTone(model), 'red')
  assert.deepEqual(model.groups.map(group => group.id), ['w1', 'w2'])
  assert.deepEqual(model.groups[0].sessions.map(row => row.id), ['run', 'fail'])
  assert.deepEqual(model.groups[1].sessions.map(row => row.id), ['done', 'old'])
  assert.deepEqual(model.groups[0].counts, { running: 1, pending: 0, subagents: 0, unread: 1, failed: 1, unreadFailed: 1, total: 2 })
  assert.deepEqual(model.groups[1].counts, { running: 0, pending: 0, subagents: 0, unread: 1, failed: 0, unreadFailed: 0, total: 2 })
  assert.equal(model.groups[0].defaultOpen, true)
  assert.equal(model.groups[1].defaultOpen, true)

  const empty = core.buildViewModel(undefined, undefined, undefined, NOW)
  assert.deepEqual(empty, {
    groups: [],
    counts: { running: 0, pending: 0, subagents: 0, unread: 0, failed: 0, unreadFailed: 0 },
  })

  // A read failure next to an unread success keeps the failed total but is
  // green, not red: only unread failures are news.
  const mixedRows = [
    { id: 'oldBad', running: false, updatedAt: 100, cwd: '/p/mixed' },
    { id: 'ok', running: false, updatedAt: 900, cwd: '/p/mixed' },
  ]
  const mixedWorkspaces = {
    items: [{ workspaceId: 'w3', title: 'Mixed', path: '/p/mixed', sessionIds: ['oldBad', 'ok'] }],
  }
  const mixedRead = {
    loaded: true,
    baseline: 50,
    read: { oldBad: 100 },
    outcomes: { oldBad: { kind: 'error', at: 100, seq: 1 } },
  }
  const mixed = core.buildViewModel(mixedRows, mixedWorkspaces, mixedRead, NOW)
  assert.deepEqual(mixed.counts, { running: 0, pending: 0, subagents: 0, unread: 1, failed: 1, unreadFailed: 0 })
  assert.equal(core.badgeTone(mixed), 'green')

  // A group whose only news is an already-read failure still opens by default,
  // so the page shows the failure even though the badge stays calm.
  const failedOnlyRows = [{ id: 'oldBad', running: false, updatedAt: 100, cwd: '/p/old' }]
  const failedOnlyWorkspaces = {
    items: [{ workspaceId: 'w4', title: 'Old', path: '/p/old', sessionIds: ['oldBad'] }],
  }
  const failedOnly = core.buildViewModel(failedOnlyRows, failedOnlyWorkspaces, mixedRead, NOW)
  assert.deepEqual(failedOnly.counts, { running: 0, pending: 0, subagents: 0, unread: 0, failed: 1, unreadFailed: 0 })
  assert.equal(failedOnly.groups[0].defaultOpen, true)
})

test('buildViewModel: pinned sessions lead their own workspace group', () => {
  const rows = [
    { id: 'newest', updatedAt: 900, cwd: '/p/a' },
    { id: 'pinned', updatedAt: 100, cwd: '/p/a' },
    { id: 'other', updatedAt: 800, cwd: '/p/b' },
  ]
  const workspaces = {
    items: [
      { workspaceId: 'w-a', title: 'A', path: '/p/a', sessionIds: ['newest', 'pinned'] },
      { workspaceId: 'w-b', title: 'B', path: '/p/b', sessionIds: ['other'] },
    ],
    archivedSessionIds: [],
    pinnedSessionIds: ['pinned'],
  }
  const readState = {
    loaded: true,
    baseline: 0,
    read: { newest: 1000, pinned: 1000, other: 1000 },
    outcomes: {},
  }
  const model = core.buildViewModel(rows, workspaces, readState, NOW)
  assert.deepEqual(model.groups.map(group => group.id), ['w-a', 'w-b'])
  // The stale pinned row still leads its group; the other group is untouched.
  assert.deepEqual(model.groups[0].sessions.map(row => row.id), ['pinned', 'newest'])
  assert.deepEqual(model.groups[1].sessions.map(row => row.id), ['other'])
})

test('buildViewModel: quick filters narrow the groups but never the card counts', () => {
  const rows = [
    { id: 'run', running: false, updatedAt: 900, cwd: '/p/a' },
    { id: 'parent', running: false, updatedAt: 880, cwd: '/p/a' },
    { id: 'kid', origin: 'subagent', parentId: 'parent', running: true, updatedAt: 870 },
    { id: 'wait', running: false, updatedAt: 860, cwd: '/p/b' },
    { id: 'done', running: false, updatedAt: 850, cwd: '/p/b' },
    { id: 'bad', running: false, updatedAt: 840, cwd: '/p/c' },
    { id: 'read', running: false, updatedAt: 100, cwd: '/p/c' },
  ]
  const byId = {}
  const ids = []
  for (const row of rows) {
    byId[row.id] = row
    ids.push(row.id)
  }
  const list = {
    ids,
    byId,
    phase: 'ready',
    projectionsBySession: { parent: { values: { subagentCatalog: [{ id: 'kid' }] } } },
  }
  const workspaces = {
    items: [
      { workspaceId: 'w-a', title: 'A', path: '/p/a', sessionIds: ['run', 'parent'] },
      { workspaceId: 'w-b', title: 'B', path: '/p/b', sessionIds: ['wait', 'done'] },
      { workspaceId: 'w-c', title: 'C', path: '/p/c', sessionIds: ['bad', 'read'] },
    ],
    archivedSessionIds: [],
  }
  const readState = {
    loaded: true,
    baseline: 50,
    read: { read: 500 },
    outcomes: {
      done: { kind: 'completed', at: 850, seq: 1 },
      bad: { kind: 'error', at: 840, seq: 2 },
    },
  }
  const statusMap = new Map([
    ['run', { running: true }],
    ['wait', { running: true, pendingInteraction: { kind: 'question' } }],
    ['kid', { running: true }],
  ])
  const full = core.buildViewModel(list, workspaces, readState, NOW, statusMap)
  assert.deepEqual(full.counts, { running: 1, pending: 1, subagents: 1, unread: 2, failed: 1, unreadFailed: 1 })

  // Running includes the session whose main turn finished but whose subagent
  // is still working; the subagent row itself never shows up.
  const running = core.buildViewModel(list, workspaces, readState, NOW, statusMap, undefined, 'running')
  assert.deepEqual(running.counts, full.counts)
  assert.deepEqual(running.groups.map(group => group.id), ['w-a'])
  assert.deepEqual(running.groups[0].sessions.map(row => row.id).sort(), ['parent', 'run'])
  assert.equal(running.groups[0].defaultOpen, true)

  const pending = core.buildViewModel(list, workspaces, readState, NOW, statusMap, undefined, 'pending')
  assert.deepEqual(pending.groups.map(group => group.id), ['w-b'])
  assert.deepEqual(pending.groups[0].sessions.map(row => row.id), ['wait'])
  assert.deepEqual(pending.counts, full.counts)

  // Unread folds completed and failed completions; the already-read failure
  // stays out of the list.
  const unread = core.buildViewModel(list, workspaces, readState, NOW, statusMap, undefined, 'unread')
  assert.deepEqual(unread.groups.map(group => group.id).sort(), ['w-b', 'w-c'])
  assert.deepEqual(unread.groups[0].sessions.map(row => row.id), ['done'])
  assert.deepEqual(unread.groups[1].sessions.map(row => row.id), ['bad'])
  assert.equal(unread.groups[0].defaultOpen, true)

  // Unknown ids fall back to the unfiltered page.
  const unknown = core.buildViewModel(list, workspaces, readState, NOW, statusMap, undefined, 'nope')
  assert.deepEqual(unknown.groups.map(group => group.id), full.groups.map(group => group.id))
})

test('buildViewModel: a quiet group stays collapsed and unread never counts while unloaded', () => {
  const rows = [{ id: 'old', updatedAt: 900, cwd: '/p/one' }]
  const workspaces = { items: [{ workspaceId: 'w1', title: 'One', path: '/p/one', sessionIds: ['old'] }] }
  const unloaded = core.buildViewModel(rows, workspaces, { loaded: false, baseline: 100, read: {}, outcomes: {} }, NOW)
  assert.deepEqual(unloaded.counts, { running: 0, pending: 0, subagents: 0, unread: 0, failed: 0, unreadFailed: 0 })
  assert.equal(unloaded.groups[0].defaultOpen, false)

  const read = core.buildViewModel(rows, workspaces, { loaded: true, baseline: 100, read: { old: 950 }, outcomes: {} }, NOW)
  assert.deepEqual(read.counts, { running: 0, pending: 0, subagents: 0, unread: 0, failed: 0, unreadFailed: 0 })
})

test('groupCounts: only unread failures are red, a read failure stays a plain failure', () => {
  const outcomes = {
    ok: { kind: 'completed', at: 200, seq: 1 },
    bad: { kind: 'error', at: 300, seq: 2 },
    oldBad: { kind: 'error', at: 50, seq: 3 },
  }
  const readState = { loaded: true, baseline: 100, read: {}, outcomes }

  const counts = core.groupCounts([
    { id: 'ok', updatedAt: 200 },
    { id: 'bad', updatedAt: 300 },
    { id: 'oldBad', updatedAt: 50 },
  ], outcomes, readState)
  assert.deepEqual(counts, { running: 0, pending: 0, subagents: 0, unread: 2, failed: 2, unreadFailed: 1 })
  assert.equal(core.badgeTone({ counts }), 'red')

  // A read failure next to an unread success keeps the failed total but is green.
  const mixed = core.groupCounts([
    { id: 'oldBad', updatedAt: 50 },
    { id: 'ok', updatedAt: 200 },
  ], outcomes, readState)
  assert.deepEqual(mixed, { running: 0, pending: 0, subagents: 0, unread: 1, failed: 1, unreadFailed: 0 })
  assert.equal(core.badgeTone({ counts: mixed }), 'green')

  // A read failure alone is not unread news at all.
  const quiet = core.groupCounts([{ id: 'oldBad', updatedAt: 50 }], outcomes, readState)
  assert.deepEqual(quiet, { running: 0, pending: 0, subagents: 0, unread: 0, failed: 1, unreadFailed: 0 })
  assert.equal(core.badgeTone({ counts: quiet }), 'none')
})

test('badgeTone: red only for unread failures, green for other unread, none otherwise', () => {
  assert.equal(core.badgeTone({ counts: { unread: 1, failed: 1, unreadFailed: 1 } }), 'red')
  assert.equal(core.badgeTone({ counts: { unread: 2, failed: 1, unreadFailed: 1 } }), 'red')
  // A read failure next to an unread success is green, not red.
  assert.equal(core.badgeTone({ counts: { unread: 1, failed: 1, unreadFailed: 0 } }), 'green')
  assert.equal(core.badgeTone({ counts: { unread: 1, failed: 0 } }), 'green')
  assert.equal(core.badgeTone({ counts: { unread: 0, failed: 3, unreadFailed: 0 } }), 'none')
  assert.equal(core.badgeTone({ counts: { unread: 0, failed: 0, unreadFailed: 0 } }), 'none')
  assert.equal(core.badgeTone(undefined), 'none')
  assert.equal(core.badgeTone({}), 'none')
})

test('formatRelative: just now / minutes / hours / days / local date', () => {
  const calls = []
  const t = (key, params) => {
    calls.push([key, params])
    return key
  }
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour

  assert.equal(core.formatRelative(NOW - 30_000, NOW, t), 'time.justNow')
  assert.equal(core.formatRelative(NOW + 5_000, NOW, t), 'time.justNow')
  assert.equal(core.formatRelative(NOW - 5 * minute, NOW, t), 'time.minutes')
  assert.deepEqual(calls.at(-1), ['time.minutes', { n: 5 }])
  assert.equal(core.formatRelative(NOW - 3 * hour, NOW, t), 'time.hours')
  assert.deepEqual(calls.at(-1), ['time.hours', { n: 3 }])
  assert.equal(core.formatRelative(NOW - 3 * day, NOW, t), 'time.days')
  assert.deepEqual(calls.at(-1), ['time.days', { n: 3 }])

  const stamp = new Date(2026, 0, 5, 10, 0, 0).getTime()
  assert.equal(core.formatRelative(stamp, stamp + 10 * day, t), '2026-01-05')
})

test('baseName: trailing separators are stripped', () => {
  assert.equal(core.baseName('/home/panda/project/'), 'project')
  assert.equal(core.baseName('/home/panda/project'), 'project')
  assert.equal(core.baseName('project'), 'project')
  assert.equal(core.baseName('/'), '')
  assert.equal(core.baseName(''), '')
  assert.equal(core.baseName(undefined), '')
})

test('createRadarState: host snapshot, no-op refreshes and optimistic reads', async () => {
  let answer = { ok: true, json: async () => ({ version: 1, baseline: 1000, read: { old: 500 }, outcomes: {} }) }
  const fetchFn = fakeFetch(async () => answer)
  const store = core.createRadarState({ fetch: fetchFn, now: () => NOW, interval: 15_000 })

  assert.deepEqual(store.getSnapshot(), ZERO_VIEW)
  let notifications = 0
  store.subscribe(() => { notifications += 1 })

  assert.equal(await store.refresh(), true)
  assert.deepEqual(store.getSnapshot(), LOADED_VIEW)
  assert.equal(notifications, 1)
  assert.equal(fetchFn.calls[0].url, '/api/dsh-session-radar/state')
  assert.equal(fetchFn.calls[0].init.credentials, 'same-origin')

  // An unchanged payload does not notify.
  assert.equal(await store.refresh(), true)
  assert.equal(notifications, 1)

  // Failures keep the last good snapshot; the very first failure stays unloaded.
  answer = { ok: false, status: 500, json: async () => ({}) }
  assert.equal(await store.refresh(), false)
  assert.deepEqual(store.getSnapshot(), LOADED_VIEW)

  const fresh = core.createRadarState({ fetch: fakeFetch(async () => answer), now: () => NOW })
  assert.equal(await fresh.refresh(), false)
  assert.deepEqual(fresh.getSnapshot(), ZERO_VIEW)
  fresh.dispose()

  answer = { ok: true, json: async () => ({ version: 1, baseline: 1000, read: { old: 500 }, outcomes: {} }) }
  const before = fetchFn.calls.length
  assert.equal(store.markRead([{ id: 'a', at: 2000 }]), true)
  assert.equal(store.getSnapshot().read.a, 2000)
  assert.equal(notifications, 2)
  assert.equal(store.markRead([{ id: 'a', at: 2000 }]), false)
  assert.equal(store.markRead([{ id: 'x/y', at: 3000 }]), false)

  // One debounced POST carries the queued marks.
  assert.equal(fetchFn.calls.length, before)
  assert.equal(await waitFor(() => fetchFn.calls.length === before + 1), true)
  const post = fetchFn.calls.at(-1)
  assert.equal(post.url, '/api/dsh-session-radar/read')
  assert.equal(post.init.method, 'POST')
  assert.deepEqual(JSON.parse(post.init.body), { entries: [{ id: 'a', at: 2000 }] })
  store.dispose()
})

test('createRadarState: markOrder is optimistic and coalesces one last-wins POST', async () => {
  const calls = []
  const fetchFn = async (url, init) => {
    calls.push({ url, init })
    if (url === core.ORDER_URL) return { ok: true, json: async () => ({ ok: true }) }
    return {
      ok: true,
      json: async () => ({ version: 1, baseline: 1000, read: {}, outcomes: {}, order: ['w0'] }),
    }
  }
  const store = core.createRadarState({ fetch: fetchFn, now: () => NOW })
  assert.equal(await store.refresh(), true)
  assert.deepEqual(store.getSnapshot().order, ['w0'])

  assert.equal(store.markOrder(['w0']), false)
  assert.equal(store.markOrder(['w1', 'w0']), true)
  assert.deepEqual(store.getSnapshot().order, ['w1', 'w0'])
  assert.equal(store.markOrder(['w2', 'w1', 'w0']), true)
  assert.equal(store.markOrder(['w2', 'w1', 'w0']), false)
  assert.deepEqual(store.getSnapshot().order, ['w2', 'w1', 'w0'])

  // One debounced POST carries only the latest order.
  assert.equal(calls.filter(call => call.url === core.ORDER_URL).length, 0)
  assert.equal(
    await waitFor(() => calls.filter(call => call.url === core.ORDER_URL).length === 1),
    true,
  )
  const posts = calls.filter(call => call.url === core.ORDER_URL)
  assert.equal(posts.length, 1)
  assert.equal(posts[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(posts[0].init.body), { order: ['w2', 'w1', 'w0'] })
  store.dispose()
})

test('createRadarState: a failing read POST keeps local state, dispose flushes the queue', () => {
  const fetchFn = fakeFetch(async () => ({ ok: false, status: 500, json: async () => ({}) }))
  const store = core.createRadarState({ fetch: fetchFn, now: () => NOW })
  assert.doesNotThrow(() => store.markRead([{ id: 'b', at: 3000 }]))
  assert.equal(store.getSnapshot().read.b, 3000)
  assert.doesNotThrow(() => store.dispose())
  assert.equal(fetchFn.calls.some(call => call.url === '/api/dsh-session-radar/read'), true)
})

/** Walk the stub element tree collecting classes, text and data attributes. */
function collect(tree, out = { classes: [], text: [], attrs: [], tones: [] }) {
  if (tree === null || tree === undefined) return out
  if (Array.isArray(tree)) {
    for (const item of tree) collect(item, out)
    return out
  }
  if (typeof tree === 'string' || typeof tree === 'number') {
    out.text.push(String(tree))
    return out
  }
  if (typeof tree !== 'object') return out
  const props = tree.props || {}
  if (typeof props.className === 'string') out.classes.push(props.className)
  if (typeof props['data-sr-group'] === 'string') out.attrs.push(props['data-sr-group'])
  if (typeof props['data-sr-open'] === 'string') out.attrs.push(props['data-sr-open'])
  if (typeof props['data-tone'] === 'string') out.tones.push(props['data-tone'])
  if (typeof props['aria-label'] === 'string') out.text.push(props['aria-label'])
  if (typeof props.title === 'string') out.text.push(props.title)
  for (const child of tree.children || []) collect(child, out)
  // Official rows receive their title as a prop, so element-valued props are
  // part of the rendered output and must be collected too.
  for (const [key, value] of Object.entries(props)) {
    if (key === 'children' || value === null || typeof value !== 'object') continue
    collect(value, out)
  }
  return out
}

/** Walk a stub element tree collecting nodes matching `predicate`. */
function findNodes(tree, predicate, out = []) {
  if (tree === null || tree === undefined) return out
  if (Array.isArray(tree)) {
    for (const item of tree) findNodes(item, predicate, out)
    return out
  }
  if (typeof tree !== 'object') return out
  if (predicate(tree)) out.push(tree)
  for (const child of tree.children || []) findNodes(child, predicate, out)
  // Elements also travel through props (an official row takes its title as a
  // `title` prop, not as a child), so any element-valued prop is walked too.
  for (const value of Object.values(tree.props || {})) {
    if (value !== null && typeof value === 'object') findNodes(value, predicate, out)
  }
  return out
}

/**
 * A minimal hook harness: renders one component, runs its effects, applies
 * state updates and re-renders until quiet.
 *
 * The shared `ReactStub` returns initial state and ignores effects, which is
 * enough for pure trees but cannot exercise a component that subscribes in an
 * effect. This harness exists so the notification deck -- which reads the
 * layout service in an effect and renders nothing while the radar panel is
 * open -- can be asserted on its real behaviour instead of a guess.
 *
 * It also enforces the rule of hooks: every render walks the same hook list,
 * and a render that uses a different number than the previous one throws the
 * way React does (error #321).
 */
function renderWithHooks(Component, props, deps = {}) {
  const hooks = []
  let cursor = 0
  let pendingEffects = []
  let dirty = false
  const sameDeps = (a, b) => Array.isArray(a) && Array.isArray(b)
    && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const React = {
    createElement(type, p, ...kids) {
      return { type, props: p || {}, children: kids.flat(Infinity).filter(c => c !== undefined) }
    },
    useState(initial) {
      const i = cursor++
      if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial
      return [hooks[i], next => {
        const value = typeof next === 'function' ? next(hooks[i]) : next
        if (Object.is(value, hooks[i])) return
        hooks[i] = value
        dirty = true
      }]
    },
    useRef(initial) {
      const i = cursor++
      if (!(i in hooks)) hooks[i] = { current: initial }
      return hooks[i]
    },
    useMemo(fn, list) {
      const i = cursor++
      const held = hooks[i]
      if (held !== undefined && sameDeps(held.deps, list)) return held.value
      const value = fn()
      hooks[i] = { deps: list, value }
      return value
    },
    useCallback(fn, list) {
      const i = cursor++
      const held = hooks[i]
      if (held !== undefined && sameDeps(held.deps, list)) return held.value
      hooks[i] = { deps: list, value: fn }
      return fn
    },
    useEffect(fn, list) {
      const i = cursor++
      const held = hooks[i]
      if (held !== undefined && sameDeps(held.deps, list)) return
      hooks[i] = { deps: list }
      pendingEffects.push(fn)
    },
    useSyncExternalStore(subscribe, getSnapshot) { return getSnapshot() },
    memo(component) { return component },
    Component: class Component {
      constructor(p) { this.props = p; this.state = {} }
    },
  }
  let tree = null
  let previousCount = -1
  // Install this harness so the bundle's captured React stub routes into it.
  hookHost = React
  try {
  for (let pass = 0; pass < 12; pass++) {
    cursor = 0
    dirty = false
    // Effects queued by THIS render run immediately after it; anything the
    // previous pass queued has already been consumed.
    const effects = []
    pendingEffects = effects
    tree = Component(props)
    if (previousCount >= 0 && cursor !== previousCount) {
      throw new Error('hook count changed between renders: ' + previousCount + ' -> ' + cursor)
    }
    previousCount = cursor
    for (const run of effects) {
      const cleanup = run()
      if (typeof cleanup === 'function') deps.cleanups && deps.cleanups.push(cleanup)
    }
    if (!dirty) break
  }
  } finally {
    hookHost = null
  }
  return tree
}

/** Render the registered sidebar icon against a controlled corpus. */
async function renderSidebarIcon({ rows = [], outcomes = {}, read = {}, statusEntries = [], reduceMotion = false } = {}) {
  const previousFetch = globalThis.fetch
  const previousMatchMedia = window.matchMedia
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ version: 1, baseline: NOW - 10_000, read, outcomes }),
  })
  if (reduceMotion) window.matchMedia = () => ({ matches: true })
  else delete window.matchMedia

  const byId = {}
  const ids = []
  for (const row of rows) {
    byId[row.id] = row
    ids.push(row.id)
  }
  const registered = {}
  const cleanups = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    locale: {
      bind: () => (key, params) => key,
      register: () => () => {},
    },
    sessions: {
      list: {
        getSnapshot: () => ({ ids, byId, phase: 'ready' }),
        subscribe: () => () => {},
      },
      refresh: async () => {},
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [], archivedSessionIds: [], pinnedSessionIds: [] }),
        subscribe: () => () => {},
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId: null }),
        subscribe: () => () => {},
      },
    },
    uiWorkspace: { openSession() {} },
    slots: {
      inject(slotName, callback) {
        return callback()
      },
      register(options, component) {
        registered[options.name === 'main' ? 'main' : (options.name === 'sidebar.panellist' ? 'icon' : options.name)] = component
        return () => {}
      },
    },
  }

  try {
    api.apply(ctx)
    // Let the initial ledger refresh resolve before rendering.
    await new Promise(resolve => setTimeout(resolve, 0))
    const statusMap = new Map(statusEntries)
    return registered.icon({ size: 16, useSessionStatus: selector => selector(statusMap) })
  } finally {
    for (const cleanup of cleanups.reverse()) cleanup()
    globalThis.fetch = previousFetch
    if (previousMatchMedia === undefined) delete window.matchMedia
    else window.matchMedia = previousMatchMedia
  }
}

test('sidebar icon: one whole glyph per menu status, never a corner badge', async () => {
  const pendingTree = await renderSidebarIcon({
    rows: [{ id: 'p', updatedAt: NOW - 100, cwd: '/p' }],
    statusEntries: [['p', { pendingInteraction: { kind: 'question' } }]],
  })
  assert.equal(pendingTree.props['data-sr-status'], 'pending')
  // Full-size question ring, not a small diamond in a corner.
  const pendingRing = findNodes(pendingTree, node =>
    node.type === 'circle' && node.props.r === 5.6
      && node.props.stroke === 'var(--dsw-alias-state-warn-primary)')
  assert.equal(pendingRing.length, 1)
  assert.equal(findNodes(pendingTree, node =>
    node.type === 'path' && node.props.stroke === 'var(--dsw-alias-state-warn-primary)').length, 1)
  assert.equal(findNodes(pendingTree, descendant =>
    descendant.type === 'circle' && descendant.props.fill === 'var(--dsw-alias-state-warn-primary)'
    && descendant.props.stroke === 'none').length, 1)
  assert.equal(findNodes(pendingTree, node => node.type === 'rect').length, 0)
  assert.equal(findNodes(pendingTree, node => node.type === 'animate').length, 1)

  const runningTree = await renderSidebarIcon({
    rows: [{ id: 'r', updatedAt: NOW - 100 }],
    statusEntries: [['r', { running: true }]],
  })
  assert.equal(runningTree.props['data-sr-status'], 'running')
  assert.equal(findNodes(runningTree, node => node.type === 'animateTransform').length, 1)
  const arc = findNodes(runningTree, node =>
    node.type === 'circle' && node.props.strokeDasharray === '25 9')
  assert.equal(arc.length, 1)
  assert.equal(arc[0].props.stroke, 'var(--dsw-alias-state-success-primary)')

  // Only an UNREAD failure paints the crossed ring.
  const failedTree = await renderSidebarIcon({
    rows: [{ id: 'f', updatedAt: NOW - 100, cwd: '/p' }],
    outcomes: { f: { kind: 'error', at: NOW - 100, seq: 1 } },
  })
  assert.equal(failedTree.props['data-sr-status'], 'failed')
  assert.equal(findNodes(failedTree, node =>
    node.type === 'circle' && node.props.r === 5.6
      && node.props.stroke === 'var(--dsw-alias-state-error-primary)').length, 1)
  assert.equal(findNodes(failedTree, node =>
    node.type === 'path' && node.props.stroke === 'var(--dsw-alias-state-error-primary)').length, 2)

  // The same failure, already read, is history: idle radar.
  const readFailedTree = await renderSidebarIcon({
    rows: [{ id: 'f2', updatedAt: NOW - 100, cwd: '/p' }],
    outcomes: { f2: { kind: 'error', at: NOW - 100, seq: 1 } },
    read: { f2: NOW },
  })
  assert.equal(readFailedTree.props['data-sr-status'], 'idle')
  assert.equal(findNodes(readFailedTree, node =>
    node.props.stroke === 'var(--dsw-alias-state-error-primary)').length, 0)

  const unreadTree = await renderSidebarIcon({
    rows: [{ id: 'u', updatedAt: NOW - 100 }],
    outcomes: { u: { kind: 'completed', at: NOW - 100, seq: 2 } },
  })
  assert.equal(unreadTree.props['data-sr-status'], 'unread')
  assert.equal(findNodes(unreadTree, node =>
    node.type === 'path' && node.props.stroke === 'var(--dsw-alias-state-success-primary)').length, 1)

  const idleTree = await renderSidebarIcon({})
  assert.equal(idleTree.props['data-sr-status'], 'idle')
  assert.equal(findNodes(idleTree, node =>
    node.type === 'animate' || node.type === 'animateTransform' || node.type === 'rect').length, 0)
  assert.equal(findNodes(idleTree, node => node.type === 'g' && node.props.key === 'glyph').length, 0)

  // Reduced motion strips every SMIL node, the glyph stays.
  const reducedTree = await renderSidebarIcon({
    rows: [{ id: 'r2', updatedAt: NOW - 100 }],
    statusEntries: [['r2', { running: true }]],
    reduceMotion: true,
  })
  assert.equal(reducedTree.props['data-sr-status'], 'running')
  assert.equal(findNodes(reducedTree, node =>
    node.type === 'animate' || node.type === 'animateTransform').length, 0)
  assert.equal(findNodes(reducedTree, node =>
    node.type === 'circle' && node.props.strokeDasharray === '25 9').length, 1)
})

test('cardScenes: illustrations only for hit cards, defeat wins over a mixed unread', () => {
  assert.deepEqual(core.cardScenes({ running: 0, subagents: 0, unread: 0, unreadFailed: 0, pending: 0 }), {
    running: null, unread: null, pending: null,
  })
  assert.deepEqual(core.cardScenes({ running: 1, subagents: 0, unread: 1, unreadFailed: 0, pending: 1 }), {
    running: 'fight', unread: 'victory', pending: 'zen',
  })
  // A subagent-only hit still counts as running on the card.
  assert.deepEqual(core.cardScenes({ subagents: 2 }), {
    running: 'fight', unread: null, pending: null,
  })
  // Only failures -> defeat; only completions -> victory; both -> the pair.
  assert.equal(core.cardScenes({ unread: 2, unreadFailed: 2 }).unread, 'defeat')
  assert.equal(core.cardScenes({ unread: 2, unreadFailed: 0 }).unread, 'victory')
  assert.equal(core.cardScenes({ unread: 2, unreadFailed: 1 }).unread, 'mixed')
  assert.deepEqual(core.cardScenes(undefined), { running: null, unread: null, pending: null })
  assert.deepEqual(core.cardScenes(null), { running: null, unread: null, pending: null })
})

test('panel render smoke: workspace cards, failed dot, unread mark and actions', async () => {
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      baseline: NOW - 10_000,
      read: { quiet: NOW - 2000 },
      outcomes: {
        fail: { kind: 'error', at: NOW - 100, seq: 3 },
        done: { kind: 'completed', at: NOW - 500, seq: 2 },
        loose: { kind: 'error', at: NOW - 200, seq: 4 },
      },
    }),
  })

  const registered = {}
  const cleanups = []
  const opened = []
  const started = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    locale: {
      bind: () => (key, params) => key,
      register: () => () => {},
    },
    contextMenus: {
      active: { getSnapshot: () => null },
      open(target, point, options) {
        opened.push({ target, point, options })
      },
      close() {
        opened.push({ closed: true })
      },
    },
    sessions: {
      list: {
        getSnapshot: () => ({
          ids: ['run', 'fail', 'done', 'loose', 'wait', 'quiet', 'parent'],
          byId: {
            run: { id: 'run', running: false, updatedAt: NOW - 1000, cwd: '/p/alpha', displayTitle: 'Running task' },
            fail: { id: 'fail', running: false, updatedAt: NOW - 100, cwd: '/p/alpha', displayTitle: 'Broken task' },
            done: { id: 'done', running: false, updatedAt: NOW - 500, cwd: '/p/beta', displayTitle: 'Done task' },
            loose: { id: 'loose', running: false, updatedAt: NOW - 200, cwd: '/p/loose', displayTitle: 'Loose failure' },
            wait: { id: 'wait', running: false, updatedAt: NOW - 300, cwd: '/p/wait', displayTitle: 'Waiting task' },
            quiet: { id: 'quiet', running: false, updatedAt: NOW - 2000, cwd: '/p/delta', displayTitle: 'Quiet task' },
            parent: { id: 'parent', running: false, updatedAt: NOW - 400, cwd: '/p/parent', displayTitle: 'Parent done' },
            child: { id: 'child', parentId: 'parent', origin: 'subagent', running: true, updatedAt: NOW - 50 },
          },
          phase: 'ready',
          projectionsBySession: {
            parent: { values: { subagentCatalog: [{ id: 'child' }] } },
          },
        }),
        subscribe: () => () => {},
      },
      refresh: async () => {},
    },
    workspaces: {
      list: {
        getSnapshot: () => ({
          items: [
            { workspaceId: 'w-alpha', title: 'Alpha', path: '/p/alpha', sessionIds: ['run', 'fail'] },
            { workspaceId: 'w-beta', title: 'beta', path: '/p/beta', sessionIds: ['done'] },
            { workspaceId: 'w-gamma', title: 'Gamma', path: '/p/gamma', sessionIds: ['wait'] },
            { workspaceId: 'w-delta', title: 'Delta', path: '/p/delta', sessionIds: ['quiet'] },
            { workspaceId: 'w-epsilon', title: 'Epsilon', path: '/p/parent', sessionIds: ['parent'] },
          ],
          archivedSessionIds: [],
          pinnedSessionIds: ['done'],
        }),
        subscribe: () => () => {},
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId: null }),
        subscribe: () => () => {},
      },
    },
    uiWorkspace: { openSession() {}, startSession(id) { started.push(id) } },
    slots: {
      inject(slotName, callback) {
        return callback()
      },
      register(options, component) {
        registered[options.name === 'main' ? 'main' : (options.name === 'sidebar.panellist' ? 'icon' : options.name)] = component
        return () => {}
      },
    },
  }

  try {
    api.apply(ctx)
    // Let the initial ledger refresh resolve before rendering.
    await new Promise(resolve => setTimeout(resolve, 0))
    const statusMap = new Map([
      ['run', { running: true }],
      ['wait', { running: true, pendingInteraction: { kind: 'question' } }],
    ])
    const tree = registered.main({
      useSessionStatus: selector => selector(statusMap),
    })
    const collected = collect(tree)

    assert.equal(tree.props['data-dsh-session-radar'], '')
    assert.equal(collected.attrs.includes('w-alpha'), true)
    assert.equal(collected.attrs.includes('w-beta'), true)
    assert.equal(collected.attrs.includes('w-delta'), true)
    assert.equal(collected.attrs.includes('w-epsilon'), true)
    // The subagent row itself never appears in a group.
    assert.equal(collected.attrs.includes('child'), false)
    assert.equal(collected.classes.some(value => /^sr-group(?: |$)/.test(value)), true)
    // Every status mark is now one hand-drawn glyph component (`sr-ig`), used
    // by the filter cards, the group headers and the rows alike. The old
    // `sr-dot` spans and the shell StateDot are gone from all three.
    assert.equal(collected.classes.includes('sr-ig is-failed'), true)
    assert.equal(collected.classes.includes('sr-ig is-running'), true)
    assert.equal(collected.classes.includes('sr-ig is-unread'), true)
    assert.equal(collected.classes.includes('sr-unread-tag'), true)
    // Group headers are hand-built, deliberately NOT the official disclosure
    // row: its children render conditionally, so an opening card cannot
    // animate. StateDot is gone too — every status mark is our own glyph now,
    // drawn once and shared by the filter cards, the headers and the rows.
    // TextShimmer stays: it is a pure leaf with no layout of its own.
    const reused = usedPrimitives(tree)
    assert.equal(reused.has('DisclosureRow'), false)
    assert.equal(reused.has('StateDot'), false)
    assert.equal(reused.has('TextShimmer'), true)
    assert.equal(collected.classes.includes('sr-group-head'), true)
    assert.equal(collected.classes.includes('sr-group-toggle'), true)
    assert.equal(collected.classes.includes('sr-group-chevron'), true)
    assert.equal(collected.classes.includes('sr-group-shell'), true)
    // The live status map (not the stale catalog flag) drives running: the row
    // pulses and the decorative wave bed is mounted inside the open group.
    assert.equal(collected.classes.includes('sr-row is-running'), true)
    // The bottom status bar is gone for good: the row's own glyph and label
    // already carry the state, and the bar read as a second, competing border.
    assert.equal(collected.classes.some(value => value.startsWith('sr-bar')), false)
    // The three quick-entry cards sit above the groups and always describe the
    // whole catalog: running folds subagent-runs in, unread folds both
    // completed and failed completions in, pending is its own state.
    const cards = findNodes(tree, node =>
      node.props != null && typeof node.props['data-sr-filter'] === 'string')
    assert.deepEqual(cards.map(card => [card.props['data-sr-filter'], card.props['data-sr-count']]), [
      ['running', '2'],
      ['unread', '3'],
      ['pending', '1'],
    ])
    assert.deepEqual(cards.map(card => card.props['data-sr-active']), ['0', '0', '0'])
    // Hit cards carry their vignette: a sparring pair, a defeat (the corpus has
    // unread failures) and a seated figure. The scenes live inside the buttons.
    const scenes = findNodes(tree, node => node.props != null && typeof node.props['data-sr-art'] === 'string')
    assert.deepEqual(scenes.map(node => node.props['data-sr-art']), ['fight', 'mixed', 'zen'])
    assert.equal(findNodes(cards[0], node => node.props != null && node.props['data-sr-art'] === 'fight').length, 1)
    assert.equal(collected.text.includes('filter.running'), true)
    assert.equal(collected.text.includes('filter.runningNote'), true)
    assert.equal(collected.text.includes('filter.unreadNote'), true)
    // Pending interaction: amber glyph + chip, no unread tag on that row, and
    // the card is live with a pending tone.
    assert.equal(collected.classes.includes('sr-ig is-pending'), true)
    // Counters are hand-drawn pairs, not Tag: the number and the label are
    // separate nodes so the digits can align in a column down the list. One
    // group in this corpus has a pending session.
    assert.equal(tagOnes(tree).filter(tone => tone === 'warning').length, 1)
    assert.equal(collected.text.includes('summary.pending'), true)
    assert.equal(collected.text.includes('summary.pending'), true)
    assert.equal(collected.tones.includes('running'), true)
    assert.equal(collected.tones.includes('pending'), true)
    // data-tone is the four-value state (running/pending/failed/idle), not the
    // old running/pending/subagent triple: a group whose only activity is a
    // subagent is a running group and must get the running treatment. The
    // stylesheet has no subagent rule, so emitting it left the card unstyled.
    assert.equal(collected.tones.includes('subagent'), false)
    assert.match(collected.text.join('|'), /status\.pending/)
    // A pending session is not rendered as running: exactly one of each row
    // state, even though the live status says running + pending.
    assert.equal(collected.classes.filter(value => value === 'sr-row is-pending').length, 1)
    assert.equal(collected.classes.filter(value => value === 'sr-row is-running').length, 1)
    assert.equal(collected.classes.filter(value => value === 'sr-row is-subagent').length, 1)
    // A finished parent whose subagent is still running wears the running
    // glyph and the subagent meta label; the glyph does not get a second
    // subagent variant because the status word already says which it is.
    assert.equal(collected.classes.includes('sr-ig is-running'), true)
    assert.match(collected.text.join('|'), /status\.subagent/)

    // The row "more" trigger opens the OFFICIAL session context menu, so every
    // host and third-party contribution (pin/rename/fork/copy/archive, plus
    // favorite/move/delete) is available without our plugin re-implementing it.
    const more = findNodes(tree, node => node.props != null && node.props['data-sr-more'] === 'run')
    assert.equal(more.length, 1)
    more[0].props.onClick({
      preventDefault() {},
      stopPropagation() {},
      currentTarget: { getBoundingClientRect: () => ({ left: 10, bottom: 42 }) },
    })

    assert.deepEqual(opened.at(-1), {
      target: { kind: 'session', value: { sessionId: 'run', displayTitle: 'Running task' } },
      point: { x: 10, y: 42 },
      options: { button: 'session-radar:run' },
    })

    // Right-click anywhere on a row opens the same official menu at the pointer.
    const doneRow = findNodes(tree, node =>
      node.type === 'div' && node.props != null && node.props.key === 'done'
      && typeof node.props.onContextMenu === 'function')
    assert.equal(doneRow.length, 1)
    doneRow[0].props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 33, clientY: 44 })
    assert.deepEqual(opened.at(-1), {
      target: { kind: 'session', value: { sessionId: 'done', displayTitle: 'Done task' } },
      point: { x: 33, y: 44 },
      options: undefined,
    })

    // Host-pinned sessions carry the pin tick; the row stays in its group.
    assert.equal(findNodes(tree, node => node.props != null && node.props['data-sr-pin'] === 'done').length, 1)

    // Every real workspace card exposes the official workspace menu plus a
    // direct "new session here" action. The ungrouped bucket gets neither.
    const groupMenuButtons = findNodes(tree, node =>
      node.props != null && typeof node.props['data-sr-group-menu'] === 'string')
    const groupNewButtons = findNodes(tree, node =>
      node.props != null && typeof node.props['data-sr-group-new'] === 'string')
    assert.deepEqual(groupMenuButtons.map(node => node.props['data-sr-group-menu']).sort(),
      ['w-alpha', 'w-beta', 'w-delta', 'w-epsilon', 'w-gamma'])
    assert.deepEqual(groupNewButtons.map(node => node.props['data-sr-group-new']).sort(),
      ['w-alpha', 'w-beta', 'w-delta', 'w-epsilon', 'w-gamma'])

    const alphaNew = groupNewButtons.find(node => node.props['data-sr-group-new'] === 'w-alpha')
    alphaNew.props.onClick({ preventDefault() {}, stopPropagation() {} })
    assert.deepEqual(started, ['w-alpha'])

    const alphaMenu = groupMenuButtons.find(node => node.props['data-sr-group-menu'] === 'w-alpha')
    alphaMenu.props.onClick({
      preventDefault() {},
      stopPropagation() {},
      currentTarget: { getBoundingClientRect: () => ({ left: 5, bottom: 30 }) },
    })
    assert.deepEqual(opened.at(-1), {
      target: {
        kind: 'workspace',
        value: { workspaceId: 'w-alpha', path: '/p/alpha', displayTitle: 'Alpha' },
      },
      point: { x: 5, y: 30 },
      options: { button: 'session-radar-workspace:w-alpha' },
    })
    // No group renders a status bar any more, live or not.
    assert.equal(collected.classes.filter(value => /^sr-bar(?: |$)/.test(value)).length, 0)
    // One card per group. The hand-built card contributes its class exactly
    // once; the old 2x (wrapper className + header rowClassName) is gone with
    // DisclosureRow, so these are counted directly.
    const groupRows = collected.classes.filter(value => /^sr-group(?: |$)/.test(value))
    assert.equal(groupRows.length, 6)
    // Emphasis collapsed to one axis: only an unread failure still tints the
    // card, and exactly one group carries it in this corpus.
    // Two groups carry an unread failure in this corpus: w-alpha (its own
    // 'fail') and the ungrouped bucket ('loose'). The card class is emitted
    // once per group now, so these are the raw counts, not halves.
    assert.equal(groupRows.filter(value => value === 'sr-group is-alert').length, 2)
    assert.equal(groupRows.filter(value => value === 'sr-group').length, 4)
    // The grip moved into the header accessory next to the two actions; the
    // ungrouped group has no accessory at all, so six groups expose five grips.
    assert.equal(collected.classes.filter(value => value === 'sr-group-action is-grip').length, 5)
    // Each grip exposes the label twice (aria-label + title).
    assert.equal(collected.text.filter(value => value === 'group.drag').length, 10)
    // The disclosure row receives the list as its children, so the list node
    // exists for every group; the official row itself decides whether to paint
    // it, which is why four open groups still render four visible lists.
    assert.equal(collected.classes.filter(value => value === 'sr-list').length, 6)
    // Ungrouped groups are always collapsed by default: the row exists, but it
    // carries no expanded content of its own until the user opens it.
    assert.equal(collected.attrs.includes('__ungrouped__'), true)
    // `attrs` now also carries the session rows of collapsed groups (the list
    // is a disclosure child, not gated markup), so only the group ids matter.
    const groupIds = findNodes(tree, node =>
      node.props != null && typeof node.props['data-sr-group'] === 'string')
      .map(node => node.props['data-sr-group'])
    assert.equal(groupIds.includes('loose'), false)
    assert.equal(groupIds.includes('__ungrouped__'), true)
    // Chips are only rendered for non-zero counters: 1 running, 2 failed,
    // 3 unread across the groups.
    // Every group with a non-zero counter renders its pill set, collapsed or
    // open, so the corpus produces seven: no group here is all-read, and a
    // group shows one pill per state it actually has.
    assert.deepEqual(tagOnes(tree).sort(),
      ['danger', 'danger', 'quiet', 'quiet', 'quiet', 'success', 'warning'])
    // A title equal to its path basename is not printed twice in the header.
    // The header is `sr-group-meta`; a session row's `sr-row-folder` is a
    // different node and may legitimately repeat the name (w-beta's "Done
    // task" row lives under /p/beta), so only header meta is counted here.
    const headerMetas = findNodes(tree, node =>
      node.props != null && node.props['data-sr-meta'] === 'w-beta')
    assert.equal(headerMetas.length, 1)
    for (const headerMeta of headerMetas) {
      const headerText = collect(headerMeta).text.filter(value => value === 'beta')
      assert.equal(headerText.length, 0)
    }
    const text = collected.text.join('|')
    assert.match(text, /panel\.title/)
    assert.match(text, /summary\.failed/)
    assert.match(text, /status\.failed/)
    assert.match(text, /row\.markRead/)

    // Nothing interactive was rendered through the DOM in this stub, but the
    // panel must also survive a completely empty catalog.
    const emptyTree = registered.main({})
    assert.equal(emptyTree.props['data-dsh-session-radar'], '')
  } finally {
    for (const cleanup of cleanups.reverse()) cleanup()
    globalThis.fetch = previousFetch
  }
})

test('notifyDeck: one card per session, and the open session never announces itself', () => {
  // The whole close rule is `row.id === activeId`. Everything else follows:
  // open the notification and the session becomes the main view, so it drops
  // out; leave it running and it returns. There is no dismissal to remember.
  const rows = [
    { id: 'r1', displayTitle: 'Runner one', updatedAt: NOW - 100 },
    { id: 'r2', displayTitle: 'Runner two', updatedAt: NOW - 200 },
    { id: 'd1', displayTitle: 'Done one', updatedAt: NOW - 300 },
    { id: 'p1', displayTitle: 'Waiting one', updatedAt: NOW - 400 },
    { id: 'q1', displayTitle: 'Quiet', updatedAt: NOW - 500 },
  ]
  const statusMap = new Map([
    ['r1', { running: true }],
    ['r2', { running: true }],
    ['p1', { running: true, pendingInteraction: { kind: 'question' } }],
  ])
  const read = {
    loaded: true,
    baseline: NOW - 1000,
    outcomes: { d1: { kind: 'completed', at: NOW - 300, seq: 1 } },
    read: { q1: NOW },
  }
  const subs = () => 0

  const all = core.notifyDeck(rows, read, statusMap, undefined, subs)
  // Ranked pending > running > unread, newest first inside a status.
  assert.deepEqual(all.items.map(i => i.id), ['p1', 'r1', 'r2', 'd1'])
  assert.deepEqual(all.items.map(i => i.status), ['pending', 'running', 'running', 'unread'])
  assert.equal(all.total, 4)

  // Standing in a session removes exactly that card, and nothing else: this is
  // the "open it and it stops nagging" behaviour, with no state to carry.
  const inR1 = core.notifyDeck(rows, read, statusMap, 'r1', subs)
  assert.deepEqual(inR1.items.map(i => i.id), ['p1', 'r2', 'd1'])
  // ...and leaving it while it still runs brings it back.
  const back = core.notifyDeck(rows, read, statusMap, 'd1', subs)
  assert.deepEqual(back.items.map(i => i.id), ['p1', 'r1', 'r2'])

  // A finished, already-read session never appears again.
  const finished = rows.filter(r => r.id !== 'd1')
  assert.equal(
    core.notifyDeck(finished, read, statusMap, undefined, subs).items.some(i => i.id === 'd1'),
    false,
  )

  // Subagents fold into running and carry their own count for the subtitle.
  const withChild = core.notifyDeck(
    [{ id: 'p', displayTitle: 'Parent', updatedAt: NOW }],
    read,
    new Map(),
    undefined,
    () => 2,
  )
  assert.deepEqual(withChild.items.map(i => i.id), ['p'])
  assert.equal(withChild.items[0].status, 'running')
  assert.equal(withChild.items[0].subagents, 2)

  // Everything is quiet when nothing wants attention.
  assert.equal(core.notifyDeck([], read, statusMap, undefined, subs).total, 0)
  assert.equal(core.notifyDeck(undefined, undefined, undefined, undefined, subs).total, 0)
})

test('notifyDeck: a running or pending parent still carries its subagent count', () => {
  // Regression: the deck used to report the subagent count only when the
  // row's own status came out as 'subagent'. But a parent that is itself
  // still running (or asking) is exactly the case where the reader must be
  // told children are working too — zeroing the count made the card say
  // nothing while the panel header said "N 子代理".
  const read = { loaded: true, baseline: NOW - 1000, outcomes: {}, read: {} }
  const parent = () => [{ id: 'r', displayTitle: 'Busy parent', updatedAt: NOW - 10 }]

  const running = core.notifyDeck(
    parent(), read, new Map([['r', { running: true }]]), undefined, () => 1,
  )
  assert.deepEqual(running.items.map(i => i.id), ['r'])
  assert.equal(running.items[0].status, 'running')
  assert.equal(running.items[0].subagents, 1)

  const pending = core.notifyDeck(
    parent(), read,
    new Map([['r', { running: true, pendingInteraction: { kind: 'question' } }]]),
    undefined, () => 2,
  )
  assert.equal(pending.items[0].status, 'pending')
  assert.equal(pending.items[0].subagents, 2)
})

test('notifyDeck: colliding titles get a suffix that actually distinguishes', () => {
  // DSH's auto-titles are often "verb + path", so five cards can read exactly
  // the same. A notification whose only job is "which session" is useless when
  // the name does not name anything.
  const rows = [
    { id: 'aaa111', displayTitle: '仓库：/x/ontology', cwd: '/home/p/ontology-data', updatedAt: NOW - 1000 },
    { id: 'bbb222', displayTitle: '仓库：/x/ontology', cwd: '/home/p/brain', updatedAt: NOW - 2000 },
    { id: 'ccc333', displayTitle: 'A title nobody else has', cwd: '/home/p/solo', updatedAt: NOW - 3000 },
  ]
  const statusMap = new Map(rows.map(r => [r.id, { running: true }]))
  // A real translator, because the suffix is built with formatRelative, which
  // needs one. Omitting it here is exactly how a missing-argument crash in the
  // deck shipped once; the render test and this one must both pass it.
  const t = key => '[time]'
  const deck = core.notifyDeck(rows, { loaded: true, outcomes: {}, read: {} }, statusMap, undefined, () => 0, t)

  const byId = Object.fromEntries(deck.items.map(i => [i.id, i]))
  // The unique title is left EXACTLY as it was: the suffix is a repair, not
  // decoration, so a title that already works is not touched.
  assert.equal(byId.ccc333.suffix, undefined)
  assert.equal(byId.ccc333.title, 'A title nobody else has')
  // The colliding pair each gain their workspace in a separate `suffix`, so the
  // title itself stays clean and only the suffix carries the discriminator.
  assert.equal(byId.aaa111.title, '仓库：/x/ontology')
  assert.match(byId.aaa111.suffix, /^ontology-data · .+$/)
  assert.match(byId.bbb222.suffix, /^brain/)
  assert.notEqual(byId.aaa111.suffix, byId.bbb222.suffix)
})

test('notifyDeck: labels stay unique even when workspace and day also collide', () => {
  // The real corpus did this: four sessions titled "仓库 /p/ontology-data", all
  // in the same folder, all touched the same day. Folder + time therefore did
  // not distinguish them, and the deck showed four identical strings -- which
  // is the one failure this whole mechanism exists to prevent.
  const at = NOW - 86_400_000
  const rows = ['aaaa', 'bbbb', 'cccc', 'dddd'].map(id => ({
    id: 'session-' + id,
    displayTitle: '仓库 /p/ontology-data',
    cwd: '/home/p/ontology-data',
    updatedAt: at,
  }))
  const statusMap = new Map(rows.map(r => [r.id, { running: true }]))
  const t = () => '1 天前'
  const deck = core.notifyDeck(rows, { loaded: true, outcomes: {}, read: {} }, statusMap, undefined, () => 0, t)
  const suffixes = deck.items.map(i => i.suffix)
  assert.equal(suffixes.length, 4)
  assert.equal(new Set(suffixes).size, 4, 'every colliding suffix is distinct: ' + suffixes.join(' | '))
  // The shared title never changes; the discriminator lives entirely in the
  // suffix, where the view cannot ellipsize it away.
  for (const item of deck.items) assert.equal(item.title, '仓库 /p/ontology-data')
  // All four share a folder, so the folder is omitted and the suffix is just
  // the time plus the id fallback -- the workspace would have said nothing.
  for (const suffix of suffixes) assert.match(suffix, /^.+\. · \[time\]$|^.+ · [a-d]{4}$/)
  for (const suffix of suffixes) assert.ok(!suffix.includes('ontology-data'), 'redundant folder omitted: ' + suffix)
})

test('deck render: the shell status stream turns "running" into "waiting on you"', async () => {
  // The panel read 待确认 while the card read 进行中: the deck had dropped the
  // shell's live status stream to dodge a hook-order crash, so `pendingOf` saw
  // nothing and every pending session looked merely busy.
  const previousFetch = globalThis.fetch
  const rows = [
    // The catalog says "busy"; only the live stream knows it is really waiting.
    { id: 'waiting', displayTitle: 'Waiting', updatedAt: NOW - 100, cwd: '/p/w', running: true },
  ]
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ version: 1, baseline: NOW - 10_000, read: {}, outcomes: {} }),
  })
  const registered = {}
  const cleanups = []
  const ctx = {
    effect(fn) { const c = fn(); if (typeof c === 'function') cleanups.push(c); return c },
    locale: { bind: () => key => key, register: () => () => {} },
    sessions: {
      list: {
        getSnapshot: () => ({ ids: ['waiting'], byId: { waiting: rows[0] }, phase: 'ready' }),
        subscribe: () => () => {},
      },
      refresh: async () => {},
    },
    workspaces: { list: { getSnapshot: () => ({ items: [], archivedSessionIds: [], pinnedSessionIds: [] }), subscribe: () => () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }), subscribe: () => () => {} } },
    uiWorkspace: { openSession() {} },
    slots: { inject: (_n, cb) => cb(), register(o, c) { registered[o.name] = c; return () => {} } },
  }

  try {
    await api.apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 0))
    const deck = registered['conversation.session.header.utilities']
    const statusMap = new Map([['waiting', { running: true, pendingInteraction: { kind: 'question' } }]])
    const tree = renderWithHooks(deck, { useSessionStatus: selector => selector(statusMap) })
    const isNotice = node => node.props != null && typeof node.props['data-sr-notice'] === 'string'
    const card = findNodes(tree, isNotice)[0]
    assert.equal(card.props['data-sr-status'], 'pending')
    // Without the stream the same session is misreported as merely running --
    // the exact wrong badge the panel caught. Keeping this assertion documents
    // what the stream buys and stops anyone dropping it again.
    const bare = renderWithHooks(deck, {})
    const bareCard = findNodes(bare, isNotice)[0]
    assert.equal(bareCard.props['data-sr-status'], 'running')
  } finally {
    for (const cleanup of cleanups.reverse()) cleanup()
    globalThis.fetch = previousFetch
  }
})

test('panel and deck agree on every session', async () => {
  // The consistency test the drift kept asking for. It renders BOTH surfaces
  // from one corpus, so a rule applied on one side and not the other fails
  // here instead of in front of the reader.
  //
  // The corpus is deliberately awkward: a subagent child, a blank session, an
  // archived one, a pending one, a running one, an unread failure, an unread
  // completion and a plain read session.
  const previousFetch = globalThis.fetch
  const rows = [
    { id: 'parent-run', displayTitle: 'Running parent', running: true, updatedAt: NOW - 100, cwd: '/p/a' },
    { id: 'child', displayTitle: 'Child', origin: 'subagent', running: true, updatedAt: NOW - 50 },
    { id: 'waiting', displayTitle: 'Waiting', running: true, updatedAt: NOW - 200, cwd: '/p/a' },
    { id: 'unread-ok', displayTitle: 'Done unread', updatedAt: NOW - 300, cwd: '/p/b' },
    { id: 'unread-bad', displayTitle: 'Failed unread', updatedAt: NOW - 400, cwd: '/p/b' },
    { id: 'read-one', displayTitle: 'Already read', updatedAt: NOW - 500, cwd: '/p/b' },
    { id: 'blank-one', displayTitle: '', blank: true, updatedAt: NOW - 600 },
    { id: 'archived-one', displayTitle: 'Archived', updatedAt: NOW - 700, cwd: '/p/c' },
  ]
  const outcomes = {
    'unread-ok': { kind: 'completed', at: NOW - 300, seq: 1 },
    'unread-bad': { kind: 'error', at: NOW - 400, seq: 2 },
    'read-one': { kind: 'completed', at: NOW - 500, seq: 3 },
    'archived-one': { kind: 'completed', at: NOW - 700, seq: 4 },
  }
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ version: 1, baseline: NOW - 1000, read: { 'read-one': NOW }, outcomes }),
  })
  const byId = {}
  for (const row of rows) byId[row.id] = row
  const registered = {}
  const cleanups = []
  const ctx = {
    effect(fn) { const c = fn(); if (typeof c === 'function') cleanups.push(c); return c },
    locale: { bind: () => key => key, register: () => () => {} },
    sessions: {
      list: { getSnapshot: () => ({ ids: rows.map(r => r.id), byId, phase: 'ready' }), subscribe: () => () => {} },
      refresh: async () => {},
    },
    workspaces: {
      list: {
        getSnapshot: () => ({
          items: [{ workspaceId: 'w-a', title: 'A', path: '/p/a', sessionIds: ['parent-run', 'waiting', 'child'] }],
          archivedSessionIds: ['archived-one'],
          pinnedSessionIds: [],
        }),
        subscribe: () => () => {},
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }), subscribe: () => () => {} } },
    uiWorkspace: { openSession() {} },
    slots: { inject: (_n, cb) => cb(), register(o, c) { registered[o.name] = c; return () => {} } },
  }

  try {
    await api.apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 0))
    const statusMap = new Map([
      ['parent-run', { running: true }],
      ['waiting', { running: true, pendingInteraction: { kind: 'question' } }],
    ])
    const props = { useSessionStatus: selector => selector(statusMap) }

    // Panel side: the model it renders from.
    const panel = core.buildViewModel(
      ctx.sessions.list.getSnapshot(),
      ctx.workspaces.list.getSnapshot(),
      { loaded: true, baseline: NOW - 1000, read: { 'read-one': NOW }, outcomes },
      NOW,
      statusMap,
      undefined,
      null,
    )
    const panelRows = new Map()
    for (const group of panel.groups) {
      for (const row of group.sessions) {
        panelRows.set(row.id, core.statusOf(row, outcomes, statusMap, core.runningSubagentCount(ctx.sessions.list.getSnapshot(), row.id, statusMap)))
      }
    }

    // Deck side: the cards it actually renders.
    const deck = registered['conversation.session.header.utilities']
    const tree = renderWithHooks(deck, props)
    const isNotice = node => node.props != null && typeof node.props['data-sr-notice'] === 'string'
    const cards = new Map(findNodes(tree, isNotice).map(node => [node.props['data-sr-notice'], node.props['data-sr-status']]))

    // 1) Nothing the deck shows may be absent from the panel.
    for (const id of cards.keys()) {
      assert.ok(panelRows.has(id), 'deck shows a session the panel does not: ' + id)
    }
    // 2) Statuses must agree, with the one documented projection.
    for (const [id, kind] of cards) {
      const status = panelRows.get(id)
      const expected = kind === 'unread' ? kind : innerKind(status)
      assert.equal(kind, expected, 'status disagrees for ' + id + ': panel=' + status + ' deck=' + kind)
    }
    // 3) The ineligible sessions are in neither surface.
    for (const id of ['child', 'blank-one', 'archived-one']) {
      assert.ok(!panelRows.has(id), 'panel listed an ineligible session: ' + id)
      assert.ok(!cards.has(id), 'deck listed an ineligible session: ' + id)
    }
    // 4) And the interesting ones are in both.
    for (const id of ['waiting', 'unread-ok', 'unread-bad']) {
      assert.ok(panelRows.has(id), 'panel lost ' + id)
      assert.ok(cards.has(id), 'deck lost ' + id)
    }
  } finally {
    for (const cleanup of cleanups.reverse()) cleanup()
    globalThis.fetch = previousFetch
  }

  function innerKind(status) {
    if (status === 'pending') return 'pending'
    if (status === 'running' || status === 'subagent') return 'running'
    return 'unread'
  }
})

test('deck geometry constants match the measured DSH header', () => {
  // These are the numbers the deck falls back to when it cannot measure the
  // conversation header. They are asserted here so a DSH upgrade that changes
  // the bar shows up as a failing test rather than as a deck covering the
  // shell's controls.
  //
  // Measured on DSH web, 1920x846, not fullscreen:
  //   title row  top 10, height 30
  //   tabs       top 50, height 25
  //   header     top  0, height 76
  // The deck aligns to the TAB ROW, not to the bottom of the header: that band
  // is the only empty space at the header's right, clear of the shell's own
  // buttons (title row, y 11-39) and of the conversation content below.
  assert.equal(core.NOTIFY_TOP_FALLBACK, 50)
  assert.equal(core.NOTIFY_TOP_GAP, 2)
  // Clear of the title row's controls, above the content area.
  assert.ok(core.NOTIFY_TOP_FALLBACK > 40)
  assert.ok(core.NOTIFY_TOP_FALLBACK < 76)
})

test('catalogRows: one eligibility rule, shared with the panel', () => {
  // The failure this rules out: the deck iterated the whole catalog, so every
  // subagent child became its own "unread session" -- 57 cards while the panel
  // showed 0. The rules now live here, and any surface that lists sessions is
  // expected to come through this function.
  const list = {
    ids: ['parent', 'child', 'blank', 'archived', 'parent'],
    byId: {
      parent: { id: 'parent', displayTitle: 'Parent' },
      child: { id: 'child', displayTitle: 'Child', origin: 'subagent' },
      blank: { id: 'blank', displayTitle: '', blank: true },
      archived: { id: 'archived', displayTitle: 'Archived' },
    },
  }
  const workspaces = { archivedSessionIds: ['archived'], pinnedSessionIds: [] }
  assert.deepEqual(core.catalogRows(list, workspaces).map(r => r.id), ['parent'])

  // Without the archived list the archived row comes back: that filter belongs
  // to the workspaces snapshot, not to the row.
  assert.deepEqual(core.catalogRows(list, { archivedSessionIds: [] }).map(r => r.id), ['parent', 'archived'])

  // Garbage in, empty out -- never a throw.
  assert.deepEqual(core.catalogRows(undefined, undefined), [])
  assert.deepEqual(core.catalogRows({ ids: ['x'], byId: {} }, undefined), [])
})

test('notifyKind: the one intended status projection, stated once', () => {
  // pending outranks everything: it is the only state that is actually waiting
  // for the reader.
  assert.equal(core.notifyKind('pending', false), 'pending')
  assert.equal(core.notifyKind('pending', true), 'pending')
  // A subagent still working is the same prompt as a running parent. This is
  // the ONE place the deck deliberately differs from the panel's own row
  // status, and it is asserted here so the difference stays intentional.
  assert.equal(core.notifyKind('running', false), 'running')
  assert.equal(core.notifyKind('subagent', false), 'running')
  // Finished and unread is worth a card; finished and read is not.
  assert.equal(core.notifyKind('done', true), 'unread')
  assert.equal(core.notifyKind('failed', true), 'unread')
  assert.equal(core.notifyKind('done', false), null)
  assert.equal(core.notifyKind('unknown', false), null)
})

/** Number pairs out of one path's `d` attribute. */
function pathPoints(d) {
  const nums = (String(d).match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
  const out = []
  for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i], y: nums[i + 1] })
  return out
}

test('launcher scene: one desk, three poses, and the rig rules the drawing used', () => {
  const { LX } = core
  const tones = ['running', 'pending', 'unread']
  const figures = Object.fromEntries(tones.map(tone => [tone, core.launcherFigure(tone)]))
  const part = (tree, key) => findNodes(tree, node => node.props != null && node.props.key === key)[0]

  for (const tone of tones) {
    const svg = figures[tone]
    assert.equal(svg.type, 'svg')
    assert.equal(svg.props['data-sr-figure'], tone)
    // All three cards are the same room: same desk, same book.
    assert.equal(svg.props['data-sr-scene'], 'desk')
    assert.equal(findNodes(svg, n => n.props != null && n.props.className === 'sr-lx-page').length, 1)
    assert.equal(findNodes(svg, n => n.props != null && n.props.key === 'head').length, 1)
    assert.equal(findNodes(svg, n => n.props != null && n.props.key === 'frame').length, 1)
    // The rig's own units, mapped by exactly one transform.
    const world = part(svg, 'world')
    assert.equal(world.props.transform,
      `translate(${LX.cx} ${LX.floor}) scale(${LX.scale})`)
  }

  // Structurally different drawings, not three colours of one drawing.
  const shape = svg => findNodes(svg, n => typeof n.props?.d === 'string')
    .map(n => n.props.d).join('|')
  assert.equal(new Set(tones.map(tone => shape(figures[tone]))).size, 3)
  // `done` is the same situation as `unread`, so it is the same drawing.
  assert.equal(shape(core.launcherFigure('done')), shape(figures.unread))
  assert.equal(core.launcherFigure('idle'), null)

  // The desk is DERIVED from the seated skeleton, not typed in: that is the
  // whole reason a hand reaching the desk already has its elbow on it.
  assert.equal(LX.desk.top, -(LX.seat + 14))
  assert.ok(LX.seat > 0 && LX.seat < 40)
})

test('launcher scene: each pose puts the hand where its prop is', () => {
  const { LX } = core
  const part = (tree, key) => findNodes(tree, node => node.props != null && node.props.key === key)[0]
  const pts = key => pathPoints(part(part(tree, 'arms'), key).props.d)
  const book = LX.book
  const bookTop = LX.desk.top - 1.2 - book.h
  let tree = core.launcherFigure('running')

  // 进行中: the writing hand is over the open book and the pen tip reaches it.
  const hand = pts('arm-r').slice(-1)[0]
  assert.ok(hand.x > book.x && hand.x < book.x + book.w, 'writing hand is over the book')
  // The hand rides at PAGE_Y, just above the pages; the pen is what touches them.
  assert.ok(Math.abs(hand.y - LX.page) < 0.01, 'writing hand is at page height')
  const pen = pathPoints(part(part(tree, 'moving'), 'pen').props.d)
  assert.ok(pen[1].y > bookTop && pen[1].y < LX.desk.top, 'pen tip lands on the page')

  // 待确认: the raised hand clears the head, the flat hand rests on the desk.
  tree = core.launcherFigure('pending')
  const head = part(tree, 'head').props
  assert.ok(pts('arm-r').slice(-1)[0].y < head.cy - head.r, 'raised hand is above the head')
  const flat = pts('arm-l').slice(-1)[0]
  assert.ok(Math.abs(flat.y - LX.desk.top) < 1, 'flat hand is on the desk surface')

  // 未读 / 已完成: elbow planted on the desk, hand on the cheek.
  tree = core.launcherFigure('unread')
  const propArm = pts('arm-r')
  // Within 1.5 units (a third of a pixel on the card): widening the clavicle
  // moves the shoulder joint outward, so the IK elbow drifts this much off the
  // computed desk line. Anything past that is a real placement error.
  assert.ok(Math.abs(propArm[1].y - LX.desk.top) < 1.5, 'propping elbow is on the desk')
  const cheek = propArm.slice(-1)[0]
  const gap = Math.hypot(cheek.x - head.cy * 0 - part(tree, 'head').props.cx,
    cheek.y - part(tree, 'head').props.cy)
  const restHead = part(tree, 'head').props
  assert.ok(gap <= restHead.r + 1 && gap >= restHead.r - 1, 'propping hand touches the head rim')
})

test('deck render: five loose cards plus a fold, and nothing while the radar panel is open', async () => {
  // A render test, not just a model test: the deck is a slot component, and
  // the two bugs it actually shipped with (a conditional hook, and reading
  // the layout service through a hook that may not exist) were invisible to
  // assertions about notifyDeck alone.
  const previousFetch = globalThis.fetch
  const outcomes = {}
  const read = {}
  const rows = []
  for (let i = 0; i < 8; i++) {
    const id = 'sess-' + i
    rows.push({ id, displayTitle: 'Task ' + i, updatedAt: NOW - i * 1000, cwd: '/p/ws' })
    outcomes[id] = { kind: 'completed', at: NOW - i * 1000, seq: i }
  }
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ version: 1, baseline: NOW - 100_000, read, outcomes }),
  })

  const byId = {}
  const ids = []
  for (const row of rows) {
    byId[row.id] = row
    ids.push(row.id)
  }
  const registered = {}
  const cleanups = []
  const opened = []
  let panelId = null
  const panelListeners = new Set()
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    locale: {
      bind: () => (key, params) => {},
      register: () => () => {},
    },
    sessions: {
      list: {
        getSnapshot: () => ({ ids, byId, phase: 'ready' }),
        subscribe: () => () => {},
      },
      refresh: async () => {},
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [], archivedSessionIds: [], pinnedSessionIds: [] }),
        subscribe: () => () => {},
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId: panelId }),
        subscribe(fn) {
          panelListeners.add(fn)
          return () => panelListeners.delete(fn)
        },
      },
    },
    uiWorkspace: { openSession(id) { opened.push(id) } },
    slots: {
      inject(slotName, callback) {
        return callback()
      },
      register(options, component) {
        registered[options.name] = component
        return () => {}
      },
    },
  }

  try {
    await api.apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 0))
    const deck = registered['conversation.session.header.utilities']
    assert.equal(typeof deck, 'function', 'the deck registers into the header utility slot')

    // Render through the hook harness so effects actually run: the deck
    // subscribes to the layout service in an effect, and that is exactly the
    // path the conditional-hook bug lived on.
    const tree = renderWithHooks(deck, {})
    // Five loose cards, the rest behind the fold.
    const cards = findNodes(tree, node => node.props != null && typeof node.props['data-sr-notice'] === 'string'
      && String(node.props.className || '').includes('sr-nt-card'))
    assert.equal(cards.length, 5)
    const folded = findNodes(tree, node => String(node.props && node.props.className || '') === 'sr-nt-item')
    assert.equal(folded.length, 3)
    // The fold says how many are behind it.
    assert.equal(tree.props['data-sr-count'], '8')
    const moreButton = findNodes(tree, node => String(node.props && node.props.className || '') === 'sr-nt-more-btn')
    assert.equal(moreButton.length, 1)
    assert.equal(moreButton[0].props['aria-expanded'], 'false')

    // Clicking a card opens that session.
    cards[0].props.onClick()
    assert.deepEqual(opened, [cards[0].props['data-sr-notice']])

    // While the radar panel owns the main area the deck renders nothing: that
    // panel IS the complete browser for this information.
    panelId = 'session-radar'
    for (const listener of panelListeners) listener()
    const whileOpen = renderWithHooks(deck, {})
    assert.equal(findNodes(whileOpen, node => typeof node.props['data-sr-notice'] === 'string').length, 0)
  } finally {
    for (const cleanup of cleanups.reverse()) cleanup()
    globalThis.fetch = previousFetch
  }
})

test('apply: registers both seats with the shared panel id and releases everything', async () => {
  const calls = []
  const cleanups = []
  const fetchCalls = []
  const registered = { options: {} }
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    fetchCalls.push([url, init])
    return { ok: true, json: async () => ({ version: 1, baseline: NOW, read: {}, outcomes: {} }) }
  }

  const ctx = {
    effect(fn, label) {
      calls.push(['effect', label])
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    locale: {
      bind: ns => (key, params) => key,
      register: (ns, locale) => {
        calls.push(['locale.register', ns, locale])
        return () => calls.push(['locale.release', locale])
      },
    },
    sessions: {
      list: {
        getSnapshot: () => ({ ids: [], byId: {}, phase: 'ready' }),
        subscribe: () => () => {},
      },
      refresh: async () => {},
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [], archivedSessionIds: [], pinnedSessionIds: [] }),
        subscribe: () => () => {},
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId: null }),
        subscribe: () => () => {},
      },
    },
    uiWorkspace: { openSession() {} },
    slots: {
      inject(slotName, callback) {
        calls.push(['slots.inject', slotName])
        return callback()
      },
      register(options, component) {
        calls.push(['slots.register', options.name, options.key ?? options.id, options.order ?? null, typeof component])
        registered.options[options.name] = options
        return () => calls.push(['slots.release', options.name])
      },
    },
  }

  try {
    await api.apply(ctx)
  } finally {
    globalThis.fetch = previousFetch
  }

  assert.deepEqual(
    calls.filter(call => call[0] === 'slots.register').map(call => call.slice(1)),
    [
      ['sidebar.panellist', 'session-radar', 30, 'function'],
      ['main', 'session-radar', null, 'function'],
      // The notification deck: hosted by the conversation header's utility row
      // (a session-scoped slot, so the catalog is live when it renders) while
      // styling itself as a viewport-fixed stack.
      ['conversation.session.header.utilities', 'session-radar-notifications', 90, 'function'],
    ],
  )
  assert.deepEqual(
    calls.filter(call => call[0] === 'locale.register').map(call => call.slice(1)),
    [['session-radar', 'zh'], ['session-radar', 'en']],
  )
  assert.equal(fetchCalls[0][0], '/api/dsh-session-radar/state')
  // The sidebar label is a resolver, not a frozen string; at boot it reads
  // "entry.label" because no status is known yet.
  assert.equal(typeof registered.options['sidebar.panellist'].label, 'function')
  assert.equal(registered.options['sidebar.panellist'].label(), 'entry.label')

  for (const cleanup of cleanups.reverse()) assert.doesNotThrow(cleanup)
  assert.equal(calls.some(call => call[0] === 'locale.release'), true)
  assert.equal(calls.some(call => call[0] === 'slots.release'), true)
})
test('runnerPose: a running figure sweeps 0..1 solidly and loops', () => {
  // The edge fade is gone: the lane is inset from the title and the action
  // buttons instead, so the figure must be fully opaque for the whole run.
  const start = core.runnerPose(0, 'run')
  assert.equal(start.phase, 0)
  assert.equal(start.fade, 1)
  for (let t = 0; t < 8; t += 0.37) {
    const { phase, fade } = core.runnerPose(t, 'run')
    assert.ok(phase >= 0 && phase <= 1, `phase in range at ${t}`)
    assert.equal(fade, 1, `opaque at ${t}`)
  }
  // Mid-crossing it is halfway along.
  const mid = core.runnerPose(7.4 / 2, 'run')
  assert.ok(mid.phase > 0.4 && mid.phase < 0.6)
  // The loop restarts rather than stopping at the right end.
  assert.ok(core.runnerPose(7.4, 'run').phase < 0.01)
})

test('runnerPose: a gasping figure waits at the far end of the lane', () => {
  // With no hand-off it stopped where the run would have ended, and it is
  // fully solid.
  const a = core.runnerPose(0, 'gasp')
  const b = core.runnerPose(5.5, 'gasp')
  assert.deepEqual(a, { phase: 1, fade: 1 })
  assert.deepEqual(a, b)
})

test('runnerPose: a gasping figure keeps the position it was handed', () => {
  // Regression: a group that went from running to needing confirmation used to
  // jump to the end of the lane, because the first frame drawn for it was
  // already `gasp` and had no idea where the running figure had got to. The
  // figure is supposed to stop dead and start panting, not teleport.
  assert.equal(core.runnerPose(0, 'gasp', 0.37).phase, 0.37)
  // The hand-off does not make the pose drift: panting is stationary.
  assert.equal(core.runnerPose(9.9, 'gasp', 0.37).phase, 0.37)
  // It is still fully solid either way.
  assert.equal(core.runnerPose(0, 'gasp', 0.37).fade, 1)
  // A running figure ignores the hand-off entirely: its position is the clock.
  assert.equal(core.runnerPose(7.4 / 2, 'run', 0.9).phase, 0.5)
})
