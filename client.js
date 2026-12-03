window.__ModuleLoader__.load({
  id: '@you-renjun/dsh-session-radar',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    /**
     * Official Web-shell primitives. The package is a Web-shell seed word
     * (`PLATFORM_MODULES`), so requesting it needs no bundle of our own and
     * no build step: the shell hands us the very same module instance its
     * own panels render with, which is what keeps the group rows, the state
     * dots and the running shimmer pixel-identical to the rest of the GUI.
     */
    const primitives = require('@deepseek-ai/dsh-client-ui-primitives')
    const relativeTime = primitives.relativeTime
    const TextShimmer = primitives.TextShimmer

    /** Sidebar row id and the key of the main-slot page that row switches to. */
    const PANEL_ID = 'session-radar'
    /** Locale namespace owned by this plugin. */
    const NS = 'session-radar'
    /** Row order among the shell's global panel rows. */
    const PANEL_ORDER = 30
    /** Host ledger read route (root-absolute, shared with the host constant). */
    const STATE_URL = '/api/dsh-session-radar/state'
    /** Host read-mark write route. */
    const READ_URL = '/api/dsh-session-radar/read'
    /** Host group-order write route. */
    const ORDER_URL = '/api/dsh-session-radar/order'
    /** Synthetic workspace group for sessions no workspace owns. */
    const UNGROUPED_ID = '__ungrouped__'
    /** Placeholder title of that group; the UI renders the localized label. */
    const UNGROUPED_TITLE = '未分组'
    /** How often the ledger is re-read while the document is visible. */
    const REFRESH_INTERVAL_MS = 15_000
    /** Coalescing window for read-mark POSTs. */
    const READ_FLUSH_DELAY_MS = 120

    /** The `turn/end` reason kinds the host ledger records. */
    const OUTCOME_KINDS = ['completed', 'aborted', 'blocked', 'error', 'max-tokens', 'interrupted', 'forked']
    const OUTCOME_KIND_SET = new Set(OUTCOME_KINDS)

    /**
     * Pending interaction kinds the shell actually surfaces. Mirrors the
     * official `visiblePendingKind`: other kinds stay invisible to the user, so
     * the radar must not invent a "needs you" state for them either.
     */
    const VISIBLE_PENDING_KINDS = new Set(['approval', 'plan-review', 'question'])

    const ZH = Object.freeze({
      'entry.label': '会话雷达',
      'menu.failed': '失败',
      'menu.pending': '待确认',
      'menu.running': '进行中',
      'menu.unread': '未读',
      'panel.title': '会话雷达',
      'panel.subtitle': '管理工作区中正在运行、已完成与失败的会话',
      'action.refresh': '刷新',
      'action.refreshBusy': '刷新中…',
      'action.refreshFailed': '刷新失败，请重试',
      'action.markAllRead': '全部标为已读',
      'summary.running': '进行中',
      'summary.subagents': '子代理',
      'summary.unread': '未读',
      'summary.failed': '失败',
      'summary.pending': '待确认',
      'group.ungrouped': '未分组',
      'group.drag': '拖动排序',
      'group.more': '工作区操作',
      'group.newSession': '新建会话',
      'group.sessions': '个会话',
      'status.running': '运行中',
      'status.subagent': '子代理运行中',
      'status.done': '已完成',
      'status.failed': '失败',
      'status.pending': '待确认',
      'status.ended': '已结束',
      'status.unknown': '未知',
      'row.unread': '未读',
      'row.markRead': '标为已读',
      'row.pinned': '已置顶',
      'row.more': '更多操作',
      'empty.sessions': '还没有会话',
      'filter.running': '进行中',
      'filter.unread': '未读',
      'filter.pending': '待确认',
      'filter.runningNote': '含子代理',
      'filter.unreadNote': '完成 · 失败',
      'filter.pendingNote': '等待你',
      'filter.active': '正在筛选：',
      'filter.clear': '清除',
      'empty.filtered': '没有符合筛选条件的会话',
      'status.loading': '正在加载会话…',
      'time.justNow': '刚刚',
      'time.minutes': '{n} 分钟前',
      'time.hours': '{n} 小时前',
      'time.days': '{n} 天前',
    })

    const EN = Object.freeze({
      'entry.label': 'Session radar',
      'menu.failed': 'Failed',
      'menu.pending': 'Needs you',
      'menu.running': 'Running',
      'menu.unread': 'Unread',
      'panel.title': 'Session radar',
      'panel.subtitle': 'Running, completed and failed sessions by workspace',
      'action.refresh': 'Refresh',
      'action.refreshBusy': 'Refreshing…',
      'action.refreshFailed': 'Refresh failed, try again',
      'action.markAllRead': 'Mark all read',
      'summary.running': 'Running',
      'summary.subagents': 'Subagents',
      'summary.unread': 'Unread',
      'summary.failed': 'Failed',
      'summary.pending': 'Needs you',
      'group.ungrouped': 'Ungrouped',
      'group.drag': 'Reorder group',
      'group.more': 'Workspace actions',
      'group.newSession': 'New session',
      'group.sessions': 'sessions',
      'status.running': 'Running',
      'status.subagent': 'Subagent running',
      'status.done': 'Done',
      'status.failed': 'Failed',
      'status.pending': 'Needs you',
      'status.ended': 'Ended',
      'status.unknown': 'Unknown',
      'row.unread': 'Unread',
      'row.markRead': 'Mark read',
      'row.pinned': 'Pinned',
      'row.more': 'More actions',
      'empty.sessions': 'No sessions yet',
      'filter.running': 'Running',
      'filter.unread': 'Unread',
      'filter.pending': 'Needs you',
      'filter.runningNote': 'incl. subagents',
      'filter.unreadNote': 'done · failed',
      'filter.pendingNote': 'waiting on you',
      'filter.active': 'Filtering: ',
      'filter.clear': 'Clear',
      'empty.filtered': 'No sessions match this filter',
      'status.loading': 'Loading sessions…',
      'time.justNow': 'Just now',
      'time.minutes': '{n} min ago',
      'time.hours': '{n} h ago',
      'time.days': '{n} d ago',
    })

    /**
     * A timestamp is only usable when it is a positive finite number.
     * @param value - candidate value.
     * @returns whether the value can stand in for a point in time.
     */
    function isPositiveTime(value) {
      return typeof value === 'number' && Number.isFinite(value) && value > 0
    }

    /**
     * Accept either a `ctx.sessions.list` snapshot or a bare row array.
     * @param value - snapshot or rows.
     * @returns `{ ids, byId }` shaped like the catalog snapshot.
     */
    function asListSnapshot(value) {
      if (isRecord(value) && (Array.isArray(value.ids) || isRecord(value.byId))) return value
      if (Array.isArray(value)) {
        const byId = {}
        const ids = []
        for (const row of value) {
          if (!isRecord(row) || typeof row.id !== 'string' || row.id === '') continue
          if (byId[row.id] === undefined) ids.push(row.id)
          byId[row.id] = row
        }
        return { ids, byId }
      }
      return { ids: [], byId: {} }
    }

    /** Whether a value is a plain JSON object (not null, not an array). */
    function isRecord(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }

    /**
     * Whether a session id is safe to keep as a read-map key.
     * @param id - candidate key.
     * @returns whether the key may be stored or sent to the host.
     */
    function isSafeSessionId(id) {
      if (typeof id !== 'string' || id === '') return false
      return !id.includes('/') && !id.includes('\\') && !id.includes('..')
    }

    /**
     * Whether a value is usable as a saved group-order entry.
     *
     * Order entries are workspace ids plus the synthetic `__ungrouped__`
     * bucket, so the same key safety rules apply.
     * @param id - candidate order entry.
     * @returns whether the entry may be stored or sent to the host.
     */
    function isSafeOrderId(id) {
      if (typeof id !== 'string' || id === '' || id.length > 200) return false
      return !id.includes('/') && !id.includes('\\') && !id.includes('..')
    }

    /**
     * Fold an arbitrary value into a deduplicated group order.
     * @param value - decoded `order` value, possibly anything.
     * @returns a new order array (possibly empty, capped at 200).
     */
    function sanitizeOrder(value) {
      if (!Array.isArray(value)) return []
      const order = []
      const seen = new Set()
      for (const entry of value) {
        if (!isSafeOrderId(entry) || seen.has(entry)) continue
        seen.add(entry)
        order.push(entry)
        if (order.length >= 200) break
      }
      return order
    }

    /**
     * Validate one `{ id, at }` read mark from local state.
     * @param entry - candidate.
     * @returns the entry when usable, otherwise undefined.
     */
    function readEntry(entry) {
      if (!isRecord(entry)) return undefined
      if (!isSafeSessionId(entry.id)) return undefined
      if (!isPositiveTime(entry.at)) return undefined
      return { id: entry.id, at: entry.at }
    }

    /**
     * Coerce a host ledger payload (`GET /state`) into the client view shape.
     *
     * A non-object payload is the unloaded view: the sidebar must not claim
     * unread sessions before it has heard from the host. An object payload is
     * loaded even when individual fields are unusable, because the baseline is
     * the only thing that matters for first paint.
     * @param value - decoded JSON value.
     * @param now - fallback baseline.
     * @returns `{ loaded, baseline, read, outcomes }`.
     */
    function sanitizeView(value, now) {
      const fallbackBaseline = isPositiveTime(now) ? now : Date.now()
      if (!isRecord(value)) {
        return { loaded: false, baseline: fallbackBaseline, read: {}, outcomes: {}, order: [] }
      }

      const baseline = isPositiveTime(value.baseline) ? value.baseline : fallbackBaseline

      const read = {}
      if (isRecord(value.read)) {
        for (const id of Object.keys(value.read)) {
          const at = value.read[id]
          if (isSafeSessionId(id) && isPositiveTime(at)) read[id] = at
        }
      }

      const outcomes = {}
      if (isRecord(value.outcomes)) {
        for (const id of Object.keys(value.outcomes)) {
          const entry = value.outcomes[id]
          if (!isSafeSessionId(id) || !isRecord(entry)) continue
          if (!OUTCOME_KIND_SET.has(entry.kind)) continue
          const at = Number(entry.at)
          const seq = Number(entry.seq)
          outcomes[id] = {
            kind: entry.kind,
            at: Number.isFinite(at) && at >= 0 ? at : 0,
            seq: Number.isFinite(seq) && seq >= 0 ? seq : 0,
          }
        }
      }

      return { loaded: true, baseline, read, outcomes, order: sanitizeOrder(value.order) }
    }

    /**
     * Fold `{ id, at }` entries into a read map, monotonically.
     * @param read - current read map (anything tolerated).
     * @param entries - candidate entries.
     * @returns a new read map.
     */
    function mergeRead(read, entries) {
      const next = isRecord(read) ? { ...read } : {}
      for (const entry of Array.isArray(entries) ? entries : []) {
        const valid = readEntry(entry)
        if (valid === undefined) continue
        const current = isPositiveTime(next[valid.id]) ? next[valid.id] : 0
        if (valid.at > current) next[valid.id] = valid.at
      }
      return next
    }

    /** Whether two flat maps carry the same values. */
    function sameMap(a, b) {
      const aKeys = Object.keys(a)
      const bKeys = Object.keys(b)
      if (aKeys.length !== bKeys.length) return false
      for (const key of bKeys) {
        if (a[key] !== b[key]) return false
      }
      return true
    }

    /** Whether two outcome maps carry the same folded entries. */
    function sameOutcomes(a, b) {
      const aKeys = Object.keys(a)
      const bKeys = Object.keys(b)
      if (aKeys.length !== bKeys.length) return false
      for (const key of bKeys) {
        const left = a[key]
        const right = b[key]
        if (!right || !left) return false
        if (left.kind !== right.kind || left.at !== right.at || left.seq !== right.seq) return false
      }
      return true
    }

    /** Whether two group orders are identical. */
    function sameOrder(a, b) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
      for (let index = 0; index < a.length; index += 1) {
        if (a[index] !== b[index]) return false
      }
      return true
    }

    /** Whether two sanitized views are identical (so a refresh need not notify). */
    function sameView(a, b) {
      return a.loaded === b.loaded
        && a.baseline === b.baseline
        && sameMap(a.read, b.read)
        && sameOutcomes(a.outcomes, b.outcomes)
        && sameOrder(a.order, b.order)
    }

    /**
     * Create the client mirror of the host ledger.
     *
     * The host is the source of truth (read marks are shared by every browser on
     * this profile). Local marks are applied optimistically so a click feels
     * instant, then coalesced into one POST; when that POST fails the local
     * state stays put and the next refresh takes the host's answer instead.
     * @param options - injectable fetch/clock and refresh interval (tests).
     * @returns the observable store used by the React surfaces.
     */
    function createRadarState(options = {}) {
      const fetchFn = typeof options.fetch === 'function'
        ? options.fetch
        : (url, init) => globalThis.fetch(url, init)
      const now = typeof options.now === 'function' ? options.now : () => Date.now()

      let snapshot = { loaded: false, baseline: now(), read: {}, outcomes: {}, order: [] }
      let queue = []
      let flushTimer = null
      let pendingOrder = null
      let orderTimer = null
      let disposed = false
      const listeners = new Set()

      const notify = () => {
        for (const listener of Array.from(listeners)) {
          try {
            listener()
          } catch (error) {
            console.warn('[session-radar] state subscriber failed', error)
          }
        }
      }

      /** POST the queued marks; failures keep the optimistic local state. */
      const flushPending = () => {
        if (flushTimer !== null) {
          clearTimeout(flushTimer)
          flushTimer = null
        }
        if (queue.length === 0) return Promise.resolve(true)
        const entries = queue
        queue = []
        const request = (async () => {
          try {
            const response = await fetchFn(READ_URL, {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json', accept: 'application/json' },
              body: JSON.stringify({ entries }),
            })
            return !!(response && response.ok)
          } catch {
            return false
          }
        })()
        return request
      }

      const scheduleFlush = () => {
        if (disposed) return
        if (flushTimer !== null) clearTimeout(flushTimer)
        flushTimer = setTimeout(() => {
          flushTimer = null
          void flushPending()
        }, READ_FLUSH_DELAY_MS)
        if (flushTimer !== null && typeof flushTimer.unref === 'function') flushTimer.unref()
      }

      /** POST the newest queued order; last-wins, failures keep local state. */
      const flushOrder = () => {
        if (orderTimer !== null) {
          clearTimeout(orderTimer)
          orderTimer = null
        }
        if (pendingOrder === null) return Promise.resolve(true)
        const order = pendingOrder
        pendingOrder = null
        return (async () => {
          try {
            const response = await fetchFn(ORDER_URL, {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json', accept: 'application/json' },
              body: JSON.stringify({ order }),
            })
            return !!(response && response.ok)
          } catch {
            return false
          }
        })()
      }

      const scheduleOrderFlush = () => {
        if (disposed) return
        if (orderTimer !== null) clearTimeout(orderTimer)
        orderTimer = setTimeout(() => {
          orderTimer = null
          void flushOrder()
        }, READ_FLUSH_DELAY_MS)
        if (orderTimer !== null && typeof orderTimer.unref === 'function') orderTimer.unref()
      }

      return {
        /** Interval the page polls at; owned here so both halves agree. */
        refreshInterval: Number.isFinite(options.interval) ? options.interval : REFRESH_INTERVAL_MS,
        /** Stable current view; the reference changes only on a real commit. */
        getSnapshot() {
          return snapshot
        },
        /** @param listener - called after a committed change. */
        subscribe(listener) {
          if (typeof listener !== 'function') return () => {}
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        /**
         * Re-read the host ledger.
         * @returns whether a loaded view is in hand (unchanged payloads still count).
         */
        async refresh() {
          if (disposed) return false
          // Pending writes would be clobbered by the response otherwise.
          if (queue.length > 0) await flushPending()
          if (pendingOrder !== null) await flushOrder()
          let body
          try {
            const response = await fetchFn(STATE_URL, {
              credentials: 'same-origin',
              headers: { accept: 'application/json' },
            })
            if (!response || !response.ok) return false
            body = await response.json()
          } catch {
            return false
          }
          if (disposed) return false
          const next = sanitizeView(body, now())
          if (!next.loaded) return false
          if (sameView(snapshot, next)) return true
          snapshot = next
          notify()
          return true
        },
        /**
         * Mark sessions read locally now, and send them to the host shortly.
         * @param entries - `[{ id, at }]`; invalid entries are dropped.
         * @returns whether the local view changed.
         */
        markRead(entries) {
          if (disposed) return false
          const list = []
          for (const entry of Array.isArray(entries) ? entries : []) {
            const valid = readEntry(entry)
            if (valid !== undefined) list.push(valid)
          }
          if (list.length === 0) return false
          const read = mergeRead(snapshot.read, list)
          if (sameMap(read, snapshot.read)) return false
          snapshot = { ...snapshot, read }
          notify()
          for (const entry of list) queue.push(entry)
          scheduleFlush()
          return true
        },
        /**
         * Save the group order locally now, and send it to the host shortly.
         * @param order - candidate group ids; invalid entries are dropped.
         * @returns whether the local order changed.
         */
        markOrder(order) {
          if (disposed) return false
          const next = sanitizeOrder(order)
          if (sameOrder(next, snapshot.order)) return false
          snapshot = { ...snapshot, order: next }
          notify()
          pendingOrder = next
          scheduleOrderFlush()
          return true
        },
        /** Stop polling and flush whatever is still queued. */
        dispose() {
          if (disposed) return
          if (flushTimer !== null) {
            clearTimeout(flushTimer)
            flushTimer = null
          }
          if (orderTimer !== null) {
            clearTimeout(orderTimer)
            orderTimer = null
          }
          void flushPending()
          void flushOrder()
          disposed = true
          listeners.clear()
        },
      }
    }

    /**
     * Normalize whatever a caller passes as read state into the model shape.
     * @param value - client state snapshot, possibly absent.
     * @param now - fallback baseline.
     * @returns `{ loaded, baseline, read, outcomes }`.
     */
    function normalizeReadState(value, now) {
      const source = isRecord(value) ? value : {}
      const baseline = isPositiveTime(source.baseline)
        ? source.baseline
        : (isPositiveTime(now) ? now : 0)
      const read = {}
      if (isRecord(source.read)) {
        for (const id of Object.keys(source.read)) {
          const at = source.read[id]
          if (isSafeSessionId(id) && isPositiveTime(at)) read[id] = at
        }
      }
      const outcomes = {}
      if (isRecord(source.outcomes)) {
        for (const id of Object.keys(source.outcomes)) {
          const entry = source.outcomes[id]
          if (!isSafeSessionId(id) || !isRecord(entry)) continue
          if (!OUTCOME_KIND_SET.has(entry.kind)) continue
          const at = Number(entry.at)
          const seq = Number(entry.seq)
          outcomes[id] = {
            kind: entry.kind,
            at: Number.isFinite(at) && at >= 0 ? at : 0,
            seq: Number.isFinite(seq) && seq >= 0 ? seq : 0,
          }
        }
      }
      return { loaded: source.loaded === true, baseline, read, outcomes, order: sanitizeOrder(source.order) }
    }

    /**
     * Project one outcome kind onto a display status.
     * @param kind - folded outcome kind, possibly absent.
     * @returns failed / done / ended / unknown.
     */
    function statusOfOutcome(kind) {
      if (kind === 'error') return 'failed'
      if (kind === 'completed') return 'done'
      if (typeof kind === 'string' && OUTCOME_KIND_SET.has(kind)) return 'ended'
      return 'unknown'
    }

    /**
     * Whether a session is running right now.
     *
     * The catalog's `running` flag lags the live session-status stream: a
     * session that just started can still read `running: false` in
     * `ctx.sessions.list` while the shell's own sidebar already shows it
     * running. The slot's live status map wins whenever it has a boolean
     * answer for this id; anything else falls back to the catalog row.
     * @param row - session catalog row, possibly absent.
     * @param statusMap - live `ReadonlyMap<SessionId, { running }>`, possibly absent.
     * @returns whether the session is running.
     */
    function runningOf(row, statusMap) {
      if (!isRecord(row)) return false
      const id = typeof row.id === 'string' ? row.id : ''
      if (id !== '' && statusMap instanceof Map) {
        const entry = statusMap.get(id)
        if (isRecord(entry) && typeof entry.running === 'boolean') return entry.running
      }
      return row.running === true
    }

    /**
     * Whether a session is waiting for the user (an approval, a plan review or
     * a question). Such a session is not running, and it is not "completed
     * unread" either: it is a third, amber state.
     *
     * Only the three kinds the shell renders count; any other interaction kind
     * is ignored rather than surfaced.
     * @param row - session catalog row, possibly absent.
     * @param statusMap - live status map from the slot hook, possibly absent.
     * @returns whether the session awaits user interaction.
     */
    function pendingOf(row, statusMap) {
      if (!isRecord(row)) return false
      const id = typeof row.id === 'string' ? row.id : ''
      if (id === '' || !(statusMap instanceof Map)) return false
      const entry = statusMap.get(id)
      if (!isRecord(entry)) return false
      const interaction = entry.pendingInteraction
      if (!isRecord(interaction)) return false
      return VISIBLE_PENDING_KINDS.has(interaction.kind)
    }

    /**
     * Count the direct subagents of one session that are running.
     *
     * Mirrors the shell's own `runningChildCount`: it reads the parent's
     * `subagentCatalog` projection and counts children whose live status (or,
     * without one, the catalog row) says `running`. Only direct children count:
     * a running grandchild belongs to its own parent, never to this one.
     * @param listSnapshot - `ctx.sessions.list` snapshot (`byId`, `projectionsBySession`).
     * @param parentId - the session whose children are counted.
     * @param statusMap - live session status map, possibly absent.
     * @returns how many direct children are running (0 when unknown).
     */
    function runningSubagentCount(listSnapshot, parentId, statusMap) {
      if (!isRecord(listSnapshot) || typeof parentId !== 'string' || parentId === '') return 0
      const projections = listSnapshot.projectionsBySession
      const entry = isRecord(projections) ? projections[parentId] : undefined
      const values = isRecord(entry) ? entry.values : undefined
      const catalog = isRecord(values) ? values.subagentCatalog : undefined
      if (!Array.isArray(catalog)) return 0
      const byId = isRecord(listSnapshot.byId) ? listSnapshot.byId : {}
      let count = 0
      for (const child of catalog) {
        if (!isRecord(child) || typeof child.id !== 'string' || child.id === '') continue
        const live = statusMap instanceof Map ? statusMap.get(child.id) : undefined
        const fromStatus = isRecord(live) ? live.running : undefined
        const row = byId[child.id]
        const fallback = isRecord(row) ? row.running : undefined
        if ((fromStatus ?? fallback) === true) count += 1
      }
      return count
    }

    /**
     * Accept either a per-row count map or one scalar count.
     * @param row - session row.
     * @param subagentCount - Map<id, number> or a number.
     * @returns the non-negative count for this row.
     */
    function subagentCountOf(row, subagentCount) {
      if (subagentCount instanceof Map) {
        const value = isRecord(row) && typeof row.id === 'string' ? Number(subagentCount.get(row.id)) : 0
        return Number.isFinite(value) && value > 0 ? value : 0
      }
      const value = Number(subagentCount)
      return Number.isFinite(value) && value > 0 ? value : 0
    }

    /**
     * Status of one session row.
     *
     * Priority: waiting for the user first, then a live turn, then a stored
     * outcome. A turn stays open while the agent awaits an answer, so the live
     * status reports `running: true` AND a `pendingInteraction` at the same
     * time; the shell paints that session amber ("needs you"), and the radar
     * must agree instead of calling it running.
     * @param row - session catalog row, possibly absent.
     * @param outcomes - host outcome map.
     * @param statusMap - live status map from the slot hook, increasing precision.
     * @param subagentCount - running direct subagents (map or scalar).
     * @returns pending / running / subagent / done / failed / ended / unknown.
     */
    function statusOf(row, outcomes, statusMap, subagentCount) {
      if (!isRecord(row)) return 'unknown'
      if (pendingOf(row, statusMap)) return 'pending'
      if (runningOf(row, statusMap)) return 'running'
      // Official semantics: subagents are their own state, never folded into
      // running. The parent's turn is over; only its children keep working.
      if (subagentCountOf(row, subagentCount) > 0) return 'subagent'
      const entry = isRecord(outcomes) && typeof row.id === 'string' ? outcomes[row.id] : undefined
      return statusOfOutcome(isRecord(entry) ? entry.kind : undefined)
    }

    /**
     * Whether a row should be presented as unread.
     *
     * Running rows never are (their eventual ending carries the news). The
     * effective read instant is the baseline floored against the stored mark, so
     * a fresh profile does not report its whole history as unread.
     * @param row - session catalog row, possibly absent.
     * @param readState - `{ loaded, baseline, read }`.
     * @param statusMap - live status map from the slot hook, increasing precision.
     * @param subagentCount - running direct subagents (map or scalar).
     * @returns whether the row is unread.
     */
    function isUnreadRow(row, readState, statusMap, subagentCount, outcomes) {
      if (!isRecord(row)) return false
      if (runningOf(row, statusMap) || pendingOf(row, statusMap)) return false
      if (subagentCountOf(row, subagentCount) > 0) return false
      if (!isRecord(readState) || readState.loaded !== true) return false
      const id = typeof row.id === 'string' ? row.id : ''
      // Unread means "something happened after the last time this was opened".
      //
      // DSH itself defines no unread state -- the sidebar has no such concept,
      // and the green dot people see there comes from a third-party plugin, not
      // from the shell. So this rule is ours: the clock that matters is the
      // later of the catalog's `updatedAt` and the session's own outcome time.
      // Using `updatedAt` alone hid the common case in this very list: you open
      // a session while it is still working, the mark lands a few seconds before
      // the finish, and the finished result therefore counts as already seen.
      const updatedAt = Number(row.updatedAt)
      const entry = id !== '' && isRecord(outcomes) ? outcomes[id] : undefined
      const outcomeAt = isRecord(entry) ? Number(entry.at) : 0
      const changedAt = Math.max(
        Number.isFinite(updatedAt) ? updatedAt : 0,
        Number.isFinite(outcomeAt) ? outcomeAt : 0,
      )
      if (changedAt <= 0) return false
      const marked = id !== '' && isRecord(readState.read) ? Number(readState.read[id] ?? 0) : 0
      const baseline = Number(readState.baseline)
      return changedAt > Math.max(Number.isFinite(marked) ? marked : 0, Number.isFinite(baseline) ? baseline : 0)
    }

    /**
     * The instant a read mark should carry for one session.
     *
     * Must mirror `isUnreadRow` exactly. If marking used `updatedAt` while the
     * unread test used `max(updatedAt, outcome.at)`, opening a session that had
     * just finished would write a mark older than its own finish and the row
     * would immediately turn unread again -- a mark that never sticks.
     * @param row - session catalog row, possibly absent.
     * @param outcomes - outcome map, possibly absent.
     * @returns the epoch milliseconds to store as the read mark.
     */
    function readMarkFor(row, outcomes) {
      const updatedAt = isRecord(row) ? Number(row.updatedAt) : NaN
      const id = isRecord(row) && typeof row.id === 'string' ? row.id : ''
      const entry = id !== '' && isRecord(outcomes) ? outcomes[id] : undefined
      const outcomeAt = isRecord(entry) ? Number(entry.at) : 0
      const changedAt = Math.max(
        Number.isFinite(updatedAt) ? updatedAt : 0,
        Number.isFinite(outcomeAt) ? outcomeAt : 0,
      )
      return changedAt
    }

    /**
     * Only top-level sessions belong on the radar: blank rows have nothing to
     * open and subagent rows are implementation detail of a parent session.
     * @param row - a catalog row, possibly absent.
     * @returns whether the row is an eligible top-level session.
     */
    function isTopLevelEntry(row) {
      return isRecord(row) && row.blank !== true && row.origin !== 'subagent'
    }

    /**
     * Turn a session-list snapshot into an array of rows.
     * @param list - `ctx.sessions.list` snapshot.
     * @returns the rows in catalog order.
     */
    function sessionRows(list) {
      if (!isRecord(list)) return []
      const ids = Array.isArray(list.ids) ? list.ids : []
      const byId = isRecord(list.byId) ? list.byId : {}
      const rows = []
      for (const id of ids) {
        const row = byId[id]
        if (isRecord(row)) rows.push(row)
      }
      return rows
    }

    /** Descending `updatedAt`, missing values treated as 0. */
    function byUpdatedDesc(a, b) {
      return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)
    }

    /** Newest usable `updatedAt` in a row list. */
    function latestUpdatedAt(sessions) {
      let latest = 0
      for (const row of sessions) {
        const at = Number(row.updatedAt)
        if (Number.isFinite(at) && at > latest) latest = at
      }
      return latest
    }

    /**
     * Bucket eligible rows by workspace.
     *
     * Order follows `workspaces.items`; the first workspace that lists a session
     * owns it (the host's own manual order is already deduplicated, this only
     * hardens against a stale snapshot). Everything unowned falls into one
     * ungrouped bucket, and empty workspaces are omitted.
     * @param rows - session catalog rows.
     * @param workspaces - `ctx.workspaces.list` snapshot.
     * @param archivedIds - archived session ids to hide.
     * @returns `[{ id, title, path, sessions }]`.
     */
    function groupSessions(rows, workspaces, archivedIds) {
      const archived = archivedIds instanceof Set
        ? archivedIds
        : new Set(Array.isArray(archivedIds) ? archivedIds : [])

      const byId = new Map()
      const eligible = []
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!isTopLevelEntry(row)) continue
        const id = typeof row.id === 'string' ? row.id : ''
        if (id === '' || byId.has(id)) continue
        if (archived.has(id)) continue
        byId.set(id, row)
        eligible.push(row)
      }

      const items = isRecord(workspaces) && Array.isArray(workspaces.items) ? workspaces.items : []
      const assigned = new Set()
      const groups = []
      for (const item of items) {
        if (!isRecord(item)) continue
        const id = typeof item.workspaceId === 'string' ? item.workspaceId : ''
        if (id === '') continue
        const sessions = []
        const sessionIds = Array.isArray(item.sessionIds) ? item.sessionIds : []
        for (const sessionId of sessionIds) {
          if (assigned.has(sessionId)) continue
          const row = byId.get(sessionId)
          if (row === undefined) continue
          assigned.add(sessionId)
          sessions.push(row)
        }
        if (sessions.length === 0) continue
        groups.push({
          id,
          title: typeof item.title === 'string' ? item.title : id,
          path: typeof item.path === 'string' ? item.path : '',
          sessions,
        })
      }

      const rest = eligible.filter(row => !assigned.has(row.id))
      if (rest.length > 0) {
        groups.push({ id: UNGROUPED_ID, title: UNGROUPED_TITLE, path: '', sessions: rest })
      }
      return groups
    }

    /** Sort rank of one session row: running 0, pending 1, unread 2, read 3. */
    function rankOf(row, outcomes, readState, statusMap, subagentCounts) {
      const status = statusOf(row, outcomes, statusMap, subagentCounts)
      if (status === 'running') return 0
      if (status === 'pending') return 1
      if (status === 'subagent') return 2
      return isUnreadRow(row, readState, statusMap, subagentCounts, outcomes) ? 3 : 4
    }

    /**
     * Order sessions inside a group: running, then unread, then the rest, each
     * newest first.
     * @param sessions - rows.
     * @param outcomes - outcome map (unread failures are already unread).
     * @param readState - read view.
     * @param statusMap - live status map, for running-first ordering.
     * @returns a new array.
     */
    function orderSessions(sessions, outcomes, readState, statusMap, subagentCounts, pinned) {
      const rows = (Array.isArray(sessions) ? sessions : []).filter(isRecord)
      const sorted = rows.slice().sort((a, b) => {
        const rankA = rankOf(a, outcomes, readState, statusMap, subagentCounts)
        const rankB = rankOf(b, outcomes, readState, statusMap, subagentCounts)
        if (rankA !== rankB) return rankA - rankB
        return byUpdatedDesc(a, b)
      })
      if (!(pinned instanceof Set) || pinned.size === 0) return sorted
      // Official behaviour: the pinned block leads its own workspace group, in
      // the same relative order the radar already computed.
      const leading = []
      const rest = []
      for (const row of sorted) {
        if (typeof row.id === 'string' && pinned.has(row.id)) leading.push(row)
        else rest.push(row)
      }
      return leading.concat(rest)
    }

    /**
     * Per-group counters the card header and the summary row render.
     * @param sessions - already-ordered rows.
     * @param outcomes - outcome map.
     * @param readState - read view.
     * @param statusMap - live status map, for the running and pending counts.
     * @returns `{ running, pending, unread, failed, unreadFailed }`.
     */
    function groupCounts(sessions, outcomes, readState, statusMap, subagentCounts) {
      const counts = { running: 0, pending: 0, subagents: 0, unread: 0, failed: 0, unreadFailed: 0 }
      for (const row of sessions) {
        const status = statusOf(row, outcomes, statusMap, subagentCounts)
        const unread = isUnreadRow(row, readState, statusMap, subagentCounts, outcomes)
        if (status === 'running') counts.running += 1
        if (status === 'pending') counts.pending += 1
        if (status === 'subagent') counts.subagents += 1
        if (unread) counts.unread += 1
        if (status === 'failed') {
          counts.failed += 1
          // A failure the reader already saw is history, not a red badge.
          if (unread) counts.unreadFailed += 1
        }
      }
      return counts
    }

    /**
     * Order groups: anything running first, then anything waiting for the
     * user, then any group with unread or failed sessions, then by the newest
     * activity in the group. Ties keep the workspace's own order.
     * @param groups - output of `groupSessions`.
     * @param outcomes - outcome map.
     * @param readState - read view.
     * @param statusMap - live status map, for running-first ordering.
     * @param order - saved group ids; when present it wins over layering.
     * @param subagentCounts - running direct-child counts per session.
     * @param pinned - session ids pinned on the host, leading their group.
     * @returns a new array; each group's sessions are ordered too.
     */
    function orderGroups(groups, outcomes, readState, statusMap, order, subagentCounts, pinned) {
      const list = (Array.isArray(groups) ? groups : [])
        .filter(isRecord)
        .map(group => ({
          ...group,
          sessions: orderSessions(group.sessions, outcomes, readState, statusMap, subagentCounts, pinned),
        }))
      const decorated = list.map((group, index) => ({
        group,
        counts: groupCounts(group.sessions, outcomes, readState, statusMap, subagentCounts),
        index,
      }))
      decorated.sort((a, b) => {
        const runningA = a.counts.running > 0
        const runningB = b.counts.running > 0
        if (runningA !== runningB) return runningA ? -1 : 1
        // A session waiting for the user outranks one that merely finished.
        const pendingA = a.counts.pending > 0
        const pendingB = b.counts.pending > 0
        if (pendingA !== pendingB) return pendingA ? -1 : 1
        const subagentA = a.counts.subagents > 0
        const subagentB = b.counts.subagents > 0
        if (subagentA !== subagentB) return subagentA ? -1 : 1
        // A failure is news even when it has been read: the group carries a
        // red state the reader should not have to hunt for.
        const newsA = a.counts.unread > 0 || a.counts.failed > 0
        const newsB = b.counts.unread > 0 || b.counts.failed > 0
        if (newsA !== newsB) return newsA ? -1 : 1
        const newest = latestUpdatedAt(b.group.sessions) - latestUpdatedAt(a.group.sessions)
        if (newest !== 0) return newest
        return a.index - b.index
      })
      const automatic = decorated.map(entry => entry.group)

      // A saved order is a user preference: honour it exactly, and append any
      // group it does not know about (a new workspace) by the automatic layer.
      const ids = sanitizeOrder(order)
      if (ids.length === 0) return automatic
      const rank = new Map()
      ids.forEach((id, index) => {
        if (!rank.has(id)) rank.set(id, index)
      })
      const listed = []
      const unlisted = []
      for (const group of automatic) {
        if (rank.has(group.id)) listed.push(group)
        else unlisted.push(group)
      }
      listed.sort((a, b) => rank.get(a.id) - rank.get(b.id))
      return listed.concat(unlisted)
    }

    /**
     * Move one group id relative to another.
     *
     * HTML5 drop semantics: dropping a group onto one that sits below it puts
     * it after the target; dropping onto one above it puts it before.
     * @param ids - current order.
     * @param fromId - id being dragged.
     * @param toId - id it was dropped on.
     * @returns a new order array (a copy when the move is impossible).
     */
    function moveGroupId(ids, fromId, toId, below = null) {
      const list = (Array.isArray(ids) ? ids : []).filter(id => typeof id === 'string')
      const from = list.indexOf(fromId)
      const to = list.indexOf(toId)
      if (from === -1 || to === -1 || from === to) return list.slice()
      const next = list.slice()
      next.splice(from, 1)
      const target = next.indexOf(toId)
      // Without a pointer verdict (keyboard, or a drop that reports no position)
      // fall back to the direction rule that has always made a drag feel right:
      // moving down lands after the target, moving up lands before it. An
      // explicit `below` from the pointer overrides that in either direction.
      const after = below === null ? from < to : below
      next.splice(after ? target + 1 : target, 0, fromId)
      return next
    }

    /** Quick-entry filters above the group list. */
    const ROW_FILTERS = new Set(['running', 'unread', 'pending'])

    /**
     * Normalize a filter id from state or a caller.
     * @param value - candidate filter id.
     * @returns `running` / `unread` / `pending`, or null for "no filter".
     */
    function sanitizeFilter(value) {
      return ROW_FILTERS.has(value) ? value : null
    }

    /**
     * Project the catalog, the workspace list and the host ledger into the page
     * model. Every input is tolerated as missing.
     * @param rows - session catalog rows.
     * @param workspaces - `ctx.workspaces.list` snapshot.
     * @param readState - client ledger view.
     * @param now - fallback baseline.
     * @param statusMap - live session status map, so running matches the shell.
     * @param order - saved group order, when the user reordered cards.
     * @param filter - optional quick-entry filter (`running` / `unread` / `pending`).
     * @returns `{ groups, counts }`: counts stay global, groups are filtered.
     */
    function buildViewModel(listSnapshot, workspaces, readState, now, statusMap, order, filter) {
      const list = asListSnapshot(listSnapshot)
      const rows = sessionRows(list)
      const view = normalizeReadState(readState, now)
      const archived = isRecord(workspaces) && Array.isArray(workspaces.archivedSessionIds)
        ? workspaces.archivedSessionIds
        : []

      const pinnedIds = isRecord(workspaces) && Array.isArray(workspaces.pinnedSessionIds)
        ? new Set(workspaces.pinnedSessionIds.filter(id => typeof id === 'string'))
        : new Set()

      const subagentCounts = new Map()
      for (const row of rows) {
        const count = runningSubagentCount(list, typeof row.id === 'string' ? row.id : '', statusMap)
        if (count > 0) subagentCounts.set(row.id, count)
      }

      const ordered = orderGroups(
        groupSessions(rows, workspaces, archived),
        view.outcomes,
        view,
        statusMap,
        sanitizeOrder(order === undefined ? view.order : order),
        subagentCounts,
        pinnedIds,
      )

      const counts = { running: 0, pending: 0, subagents: 0, unread: 0, failed: 0, unreadFailed: 0 }
      const groups = ordered.map(group => {
        const local = groupCounts(group.sessions, view.outcomes, view, statusMap, subagentCounts)
        counts.running += local.running
        counts.pending += local.pending
        counts.subagents += local.subagents
        counts.unread += local.unread
        counts.failed += local.failed
        counts.unreadFailed += local.unreadFailed
        return {
          ...group,
          counts: { ...local, total: group.sessions.length },
          // The ungrouped bucket is a catch-all: it stays collapsed until the
          // user asks for it, however much news it holds.
          defaultOpen: group.id !== UNGROUPED_ID
            && (local.running > 0 || local.pending > 0 || local.subagents > 0
              || local.unread > 0 || local.failed > 0),
        }
      })
      const activeFilter = sanitizeFilter(filter)
      if (activeFilter === null) return { groups, counts }

      // Counts above the list always describe the whole catalog; only the
      // groups below are narrowed, and every surviving group opens so the
      // matching sessions are visible without another click.
      const keep = row => {
        const status = statusOf(row, view.outcomes, statusMap, subagentCounts)
        if (activeFilter === 'running') return status === 'running' || status === 'subagent'
        if (activeFilter === 'pending') return status === 'pending'
        return isUnreadRow(row, view, statusMap, subagentCounts, view.outcomes)
      }
      const filtered = []
      for (const group of groups) {
        const sessions = group.sessions.filter(keep)
        if (sessions.length === 0) continue
        const local = groupCounts(sessions, view.outcomes, view, statusMap, subagentCounts)
        filtered.push({
          ...group,
          sessions,
          counts: { ...local, total: sessions.length },
          defaultOpen: true,
        })
      }
      return { groups: filtered, counts }
    }

    /**
     * Sidebar badge tone: red only when an UNREAD failure exists (a failure the
     * reader has already seen is history), green for any other unread work,
     * none when everything is read. The page's failed total stays independent.
     * @param model - output of `buildViewModel`, possibly absent.
     * @returns `red` | `green` | `none`.
     */
    function badgeTone(model) {
      const counts = isRecord(model) && isRecord(model.counts) ? model.counts : undefined
      if (counts === undefined) return 'none'
      if ((Number(counts.unreadFailed) || 0) > 0) return 'red'
      if ((Number(counts.unread) || 0) > 0) return 'green'
      return 'none'
    }

    /**
     * Aggregated status for the sidebar entry.
     *
     * The menu is a summary, so subagents fold into running here (the panel
     * keeps them as their own state). Only a failure the reader has NOT seen
     * yet reaches this layer: a read failure is history (the panel still
     * counts it). Unread failures outrank plain unread completions.
     * @param model - output of `buildViewModel`, possibly absent.
     * @returns pending / running / failed / unread / idle.
     */
    function menuStatusOf(model) {
      const counts = isRecord(model) && isRecord(model.counts) ? model.counts : undefined
      if (counts === undefined) return 'idle'
      const pending = Number(counts.pending) || 0
      const running = Number(counts.running) || 0
      const subagents = Number(counts.subagents) || 0
      const unreadFailed = Number(counts.unreadFailed) || 0
      const unread = Number(counts.unread) || 0
      if (pending > 0) return 'pending'
      if (running > 0 || subagents > 0) return 'running'
      if (unreadFailed > 0) return 'failed'
      if (unread > 0) return 'unread'
      return 'idle'
    }

    /** Menu statuses that append a suffix to the row label. */
    const MENU_STATUSES = new Set(['pending', 'running', 'failed', 'unread'])

    /**
     * Resolve the sidebar row text for one menu status.
     * @param status - `menuStatusOf` result.
     * @param t - namespace-bound translate function.
     * @returns `entry.label`, or `entry.label · menu.<status>`.
     */
    function menuLabelText(status, t) {
      const label = t('entry.label')
      if (!MENU_STATUSES.has(status)) return label
      return label + ' · ' + t('menu.' + status)
    }

    /**
     * Whether the document asks for reduced motion.
     * @returns true when the platform reports `prefers-reduced-motion: reduce`.
     */
    function prefersReducedMotion() {
      try {
        return typeof window !== 'undefined'
          && window !== null
          && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
      } catch {
        return false
      }
    }

    /** Pad a date component to two digits without relying on Intl. */
    function pad2(value) {
      return value < 10 ? '0' + value : String(value)
    }

    /**
     * Render a local `YYYY-MM-DD` date for anything older than a week.
     * @param ts - epoch milliseconds.
     * @returns the date, or an empty string when the timestamp is unusable.
     */
    function formatDate(ts) {
      if (!Number.isFinite(ts)) return ''
      const date = new Date(ts)
      if (Number.isNaN(date.getTime())) return ''
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
    }

    /**
     * Relative time with graceful fallbacks: minutes, hours, days, then a date.
     * A timestamp in the future reads as "just now" instead of a negative age.
     * @param ts - epoch milliseconds.
     * @param now - current epoch milliseconds.
     * @param t - namespace-bound translate function.
     * @returns localized relative time text.
     */
    function formatRelative(ts, now, t) {
      // The bucket boundaries are the shell's, not ours: `relativeTime` is the
      // same helper the rest of the GUI uses, so a session never claims a
      // different age here than it would on a card elsewhere. Only the wording
      // stays local, and past a week the radar deliberately switches to an
      // absolute date instead of "3 months ago".
      const { unit, n } = relativeTime(ts, now)
      if (unit === 'now') return t('time.justNow')
      if (unit === 'minutes') return t('time.minutes', { n })
      if (unit === 'hours') return t('time.hours', { n })
      if (unit === 'days' && n < 7) return t('time.days', { n })
      return formatDate(ts)
    }

    /**
     * Resolve the Session the main view currently shows, from the catalog's
     * per-source ownership counts. Ported from the task-board shared helper.
     * @param byId - session catalog rows.
     * @returns the main-view session id, or undefined.
     */
    function mainViewSessionId(byId) {
      if (byId === undefined || byId === null) return undefined
      for (const row of Object.values(byId)) {
        if (row !== undefined && row !== null && (row.retainedBy?.mainView ?? 0) > 0) return row.id
      }
      return undefined
    }

    /**
     * Last path segment of a working directory, trailing separators removed.
     * @param cwd - absolute or relative path.
     * @returns the basename, or an empty string.
     */
    function baseName(cwd) {
      if (typeof cwd !== 'string' || cwd === '') return ''
      const trimmed = cwd.replace(/[\\/]+$/, '')
      if (trimmed === '') return ''
      const parts = trimmed.split(/[\\/]+/)
      return parts[parts.length - 1] || ''
    }

    /** Session title preference: the display projection, then the raw title. */
    function titleOf(row) {
      if (!row) return ''
      if (typeof row.displayTitle === 'string' && row.displayTitle !== '') return row.displayTitle
      if (typeof row.title === 'string' && row.title !== '') return row.title
      return row.id
    }

    const CSS = `
[data-dsh-session-radar],
[data-dsh-session-radar] * {
  box-sizing: border-box;
}
[data-dsh-session-radar] {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  /* A raised surface rather than the base token: glass and wallpaper themes
     make the base token transparent, which would leave this text unreadable. */
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
}
/* Layout order is deliberate, top to bottom:
   1. a single-line header — the panel's name and its two actions, nothing else,
      because a title block that wraps costs the scrolling list a whole row;
   2. the three counters, which are the panel's real dashboard and the reason
      someone opens it;
   3. the active-filter bar, which only appears underneath the counters so the
      control and the state it describes stay adjacent;
   4. the workspace groups, which take every pixel that is left. */
[data-dsh-session-radar] .sr-header {
  display: flex;
  flex: none;
  flex-wrap: nowrap;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
[data-dsh-session-radar] .sr-heading {
  display: flex;
  flex: 1 1 auto;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
[data-dsh-session-radar] .sr-title {
  flex: none;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
/* The subtitle rides on the title's baseline instead of under it: the same
   information, one line saved, and it truncates rather than pushing the
   actions onto a second row. */
[data-dsh-session-radar] .sr-subtitle {
  overflow: hidden;
  margin: 0;
  font-size: 12px;
  line-height: 1.35;
  color: var(--dsw-alias-label-tertiary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 6px;
}
[data-dsh-session-radar] .sr-button {
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}
[data-dsh-session-radar] .sr-button:hover:not(:disabled) {
  border-color: var(--dsw-alias-brand-primary);
}
[data-dsh-session-radar] .sr-button:disabled {
  opacity: 0.55;
  cursor: default;
}
/* A failure banner belongs above everything, not wedged inside the header
   flex line where it wraps into the actions. */
[data-dsh-session-radar] .sr-status {
  flex: none;
  margin: 0;
  padding: 6px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  font-size: 12px;
  color: var(--dsw-alias-state-error-primary);
}
[data-dsh-session-radar] .sr-status.is-error {
  font-weight: 600;
}
[data-dsh-session-radar] .sr-filters {
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
[data-dsh-session-radar] .sr-filter {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 8px 9px 7px;
  container-type: inline-size;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}
[data-dsh-session-radar] .sr-filter:hover {
  border-color: var(--dsw-alias-border-l3);
}
[data-dsh-session-radar] .sr-filter:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
[data-dsh-session-radar] .sr-filter.is-running.is-active,
[data-dsh-session-radar] .sr-filter.is-unread.is-active {
  border-color: var(--dsw-alias-state-success-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}
[data-dsh-session-radar] .sr-filter.is-pending.is-active {
  border-color: var(--dsw-alias-state-warn-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
}
[data-dsh-session-radar] .sr-filter-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
[data-dsh-session-radar] .sr-filter-head {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
[data-dsh-session-radar] .sr-filter-label {
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-filter-count {
  font-size: 20px;
  font-weight: 650;
  line-height: 1.15;
}
[data-dsh-session-radar] .sr-filter.is-running .sr-filter-count,
[data-dsh-session-radar] .sr-filter.is-unread .sr-filter-count {
  color: var(--dsw-alias-state-success-primary);
}
[data-dsh-session-radar] .sr-filter.is-pending .sr-filter-count {
  color: var(--dsw-alias-state-warn-primary);
}
[data-dsh-session-radar] .sr-filter-note {
  min-height: 14px;
  overflow: hidden;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-filter-art {
  flex: none;
  width: 140px;
  height: 56px;
  margin-left: auto;
  opacity: 0.9;
  pointer-events: none;
}
[data-dsh-session-radar] .sr-filter-art-canvas {
  display: block;
  opacity: 1;
}
@container (max-width: 240px) {
  [data-dsh-session-radar] .sr-filter-art {
    display: none;
  }
}
[data-dsh-session-radar] .sr-art-bounce {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: dsh-sr-bounce 1.8s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-art-spark {
  transform-box: fill-box;
  transform-origin: center;
  animation: dsh-sr-spark 1.8s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-art-sway {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: dsh-sr-sway 2.4s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-art-dizzy {
  transform-box: fill-box;
  transform-origin: center;
  animation: dsh-sr-dizzy 2.4s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-art-breathe {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: dsh-sr-breathe 3s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-art-halo {
  transform-box: fill-box;
  transform-origin: center;
  animation: dsh-sr-halo 3s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-art-burst {
  transform-box: fill-box;
  transform-origin: center;
  animation: dsh-sr-burst 1.8s ease-in-out infinite;
}
@keyframes dsh-sr-bounce {
  0%, 12%, 100% { transform: translateY(0) rotate(0deg); }
  34% { transform: translateY(-9px) rotate(3deg); }
  52% { transform: translateY(0) rotate(0deg); }
  64% { transform: translateY(-4px) rotate(-2deg); }
  80% { transform: translateY(0) rotate(0deg); }
}
@keyframes dsh-sr-spark {
  0%, 100% { opacity: 0.25; transform: scale(0.7); }
  40% { opacity: 1; transform: scale(1.25); }
  62% { opacity: 0.9; transform: scale(1.05); }
}
@keyframes dsh-sr-sway {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  22% { transform: translateY(2px) rotate(-4.5deg); }
  50% { transform: translateY(0.6px) rotate(3.2deg); }
  76% { transform: translateY(2px) rotate(-1.8deg); }
}
@keyframes dsh-sr-dizzy {
  0%, 100% { opacity: 0.35; transform: rotate(-18deg) scale(0.92); }
  50% { opacity: 1; transform: rotate(18deg) scale(1.2); }
}
@keyframes dsh-sr-breathe {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-4px) rotate(1.2deg); }
}
@keyframes dsh-sr-halo {
  0%, 100% { opacity: 0.2; transform: scale(0.8); }
  50% { opacity: 0.8; transform: scale(1.18); }
}
@keyframes dsh-sr-burst {
  0%, 38%, 100% { opacity: 0; transform: scale(0.7); }
  52% { opacity: 0.8; transform: scale(1.3); }
  70% { opacity: 0; transform: scale(1.6); }
}
[data-dsh-session-radar] .sr-filter-bar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
[data-dsh-session-radar] .sr-filter-clear {
  padding: 2px 4px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
[data-dsh-session-radar] .sr-filter-clear:hover {
  text-decoration: underline;
}
[data-dsh-session-radar] .sr-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  padding: 12px;
  overflow: auto;
}
[data-dsh-session-radar] .sr-loading,
[data-dsh-session-radar] .sr-empty {
  margin: 0;
  padding: 28px 14px;
  font-size: 13px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
}
/*
 * Group cards are hand-built, deliberately not the shell's DisclosureRow: it
 * renders its children conditionally, so an opening card cannot animate.
 * TextShimmer and relativeTime are still reused -- they are leaf widgets with
 * no layout of their own to fight. Everything else below is ours: the glyphs,
 * the counter strip, the collapsible shell and the drag feedback, all styled
 * from the same tone variable.
 */
/* ---------------------------------------------------------------------------
   Group card — hand-built, not a themed DisclosureRow.

   Direction: industrial utility. The card is a machined panel, not a rounded
   chip: a hairline top edge that lights up in the state colour, a 3px rail on
   the left that behaves like a status lamp, and counters in tabular figures so
   a column of numbers reads as a column. The one playful thing is the open
   animation: the body springs past its own height and settles, because that is
   the only motion that explains where the extra rows came from.
   --------------------------------------------------------------------------- */
[data-dsh-session-radar] .sr-group {
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  overflow: hidden;
  /* Only compositor-friendly properties transition here. */
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease,
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
}
/* The state lamp: a full-height rail on the left edge. Every tone is a variable
   so the four states never need a separate rule each. */
[data-dsh-session-radar] .sr-group::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  border-radius: 10px 0 0 10px;
  background: var(--sr-tone-color, var(--dsw-alias-state-idle-primary));
  opacity: 0.55;
  transition: opacity 160ms ease;
  pointer-events: none;
}
[data-dsh-session-radar] .sr-group[data-tone="running"] { --sr-tone-color: var(--dsw-alias-state-success-primary); }
[data-dsh-session-radar] .sr-group[data-tone="pending"] { --sr-tone-color: var(--dsw-alias-state-warn-primary); }
[data-dsh-session-radar] .sr-group[data-tone="failed"] { --sr-tone-color: var(--dsw-alias-state-error-primary); }
[data-dsh-session-radar] .sr-group[data-tone="idle"] { --sr-tone-color: var(--dsw-alias-state-idle-primary); }
[data-dsh-session-radar] .sr-group:hover {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-3);
}
[data-dsh-session-radar] .sr-group:hover::after,
[data-dsh-session-radar] .sr-group[data-open]::after {
  opacity: 1;
}
[data-dsh-session-radar] .sr-group[data-open] {
  border-color: color-mix(in srgb, var(--sr-tone-color) 34%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--sr-tone-color) 4%, var(--dsw-alias-bg-layer-2));
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--sr-tone-color) 22%, transparent),
    0 2px 10px -4px rgba(0, 0, 0, 0.5);
}
[data-dsh-session-radar] .sr-group.is-alert {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
}

/* -- drag feedback --------------------------------------------------------- */
/* Three states, all driven by classes the drag handlers already set. They share
   the compositor-only rule: only transform, opacity and colour move, so a
   20-card list does not reflow while the pointer sweeps it.

   1. is-dragging    the card being carried dims its header.
   2. is-drop-target the card under the pointer becomes the slot: it glows.
   3. is-settling    the card that just landed snaps into its new slot.

   The landing side is deliberately not a state. Splitting the target into an
   upper and a lower half made one gesture produce two different orders, and
   which one you got depended on a few pixels of cursor height -- invisible, and
   not something anyone should have to aim for. The target card is the verdict. */
/* Fading the whole card turned an expanded 7-session card into a grey slab.
   The signal belongs to the header, which is what the pointer is carrying;
   the body only quiets down, it does not disappear. */
[data-dsh-session-radar] .sr-group.is-dragging {
  border-style: dashed;
  transform: scale(0.988);
  transition:
    opacity 140ms ease,
    transform 140ms ease;
}
[data-dsh-session-radar] .sr-group.is-dragging > .sr-group-head {
  opacity: 0.4;
}
/* Blue, not the brand token: this theme resolves --dsw-alias-brand-primary to
   near-white (#f9fafb), which as a drop highlight is indistinguishable from a
   plain border. The business state colour is the one that stays visibly blue in
   every theme, and it never collides with the four status tones. */
/* The verdict is the card itself, so the highlight is the whole card. The old
   seam marked one inner edge to say which side the card would land on; with the
   landing side gone there is no side left to mark, and a bar on an arbitrary
   edge would simply be wrong. The border thickens into the business blue, the
   card lifts a step, and that is the entire promise: drop here and this is the
   slot you take. */
[data-dsh-session-radar] .sr-group.is-drop-target {
  border-color: var(--dsw-alias-state-business-primary);
  box-shadow:
    inset 0 0 0 1px var(--dsw-alias-state-business-primary),
    0 0 18px -4px color-mix(in srgb, var(--dsw-alias-state-business-primary) 55%, transparent);
  transform: scale(1.008);
  transition:
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 160ms ease,
    box-shadow 160ms ease;
}
/* Cards are parked at their old position with this offset for exactly one frame
   after a drop, then released from it: the transition is what carries them into
   their new slot. It is a transform, so the reorder never triggers layout, and
   because every card ends on a real laid-out position the list cannot drift. */
[data-dsh-session-radar] .sr-group[style*='--sr-flip'] {
  transform: translateY(var(--sr-flip, 0px));
  /* Parking must be instant. The base card rule transitions transform, so
     without this the card would animate *into* the offset and then animate
     back out of it -- a full round trip that reads as a shove. The FLIP offset
     exists only to be a start position; the motion is the release, below. */
  transition: none !important;
}
[data-dsh-session-radar] .sr-group.is-releasing {
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1) !important;
}
[data-dsh-session-radar] .sr-group.is-settling {
  animation: dsh-session-radar-settle 300ms cubic-bezier(0.34, 1.4, 0.64, 1);
}
@keyframes dsh-session-radar-settle {
  0% {
    transform: scale(0.97);
  }
  60% {
    transform: scale(1.008);
  }
  100% {
    transform: scale(1);
  }
}

/* -- header ---------------------------------------------------------------- */
[data-dsh-session-radar] .sr-group-head {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 60px;
  padding: 0 10px 0 6px;
  box-sizing: border-box;
}
/* The runner fills the header and sits under everything else in it. It is
   pointer-transparent so it can never eat a click meant for the grip or the
   toggle, and it is clipped by the card's own overflow so a figure at the
   edge cannot bleed past the rounded corner. */
[data-dsh-session-radar] .sr-group-runner {
  position: absolute;
  inset: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  display: block;
}
/* Every real control in the header needs to paint above the runner. The
   toggle already stretches, so raising the three action types plus the chip
   strip covers the whole interactive surface. */
[data-dsh-session-radar] .sr-group-head > :not(.sr-group-runner) {
  position: relative;
  z-index: 1;
}
/* The grip now leads the card, so it owns the gutter the toggle used to. It is
   dimmed at rest and lights up on hover or keyboard focus, which keeps the
   header quiet without making the reorder handle a secret. */
[data-dsh-session-radar] .sr-group-head > .sr-group-action.is-grip {
  flex: none;
  width: 20px;
  height: 26px;
  margin-right: 0;
  border-radius: 5px;
  color: var(--dsw-alias-label-tertiary);
  opacity: 0.5;
  cursor: grab;
}
[data-dsh-session-radar] .sr-group:hover .sr-group-head > .sr-group-action.is-grip,
[data-dsh-session-radar] .sr-group-head > .sr-group-action.is-grip:focus-visible {
  opacity: 1;
}
[data-dsh-session-radar] .sr-group-head > .sr-group-action.is-grip:active {
  cursor: grabbing;
}
[data-dsh-session-radar] .sr-group-toggle {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  height: 60px;
  padding: 0 8px 0 6px;
  border: 0;
  background: none;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
[data-dsh-session-radar] .sr-group-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
  border-radius: 6px;
}
/* The counters and the actions are pushed to the trailing edge as one block; a
   spacer keeps the chevron adjacent to the name it belongs to. */
[data-dsh-session-radar] .sr-group-toggle > .sr-group-meta {
  margin-right: auto;
}
[data-dsh-session-radar] .sr-group-glyph {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
}
/* The name shrinks before the counters do: a long workspace path must never
   push the numbers out of the card. */
[data-dsh-session-radar] .sr-group-name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  font-weight: 600;
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-group-meta {
  flex: none;
  font-size: var(--dsh-content-font-size-secondary, 11px);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
/* Chevron: a chevron drawn from two borders, rotated on open. No icon font, no
   SVG, and the rotation is a transform so it stays on the compositor. */
[data-dsh-session-radar] .sr-group-chevron {
  position: relative;
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-label-tertiary);
  transition: transform 260ms cubic-bezier(0.16, 1, 0.3, 1), color 160ms ease;
}
[data-dsh-session-radar] .sr-group-chevron::before {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
}
/* No rule under the header. It was drawn in the group's tone colour at 14%,
   which read as a second, quieter status bar competing with the state rail on
   the left edge. The rail already says what the group is doing; a line under
   the header only made the card look underlined. */
/* Rows hang off the title, not off the card edge: the indent is what says the
   list belongs to this group rather than to the sidebar. */
[data-dsh-session-radar] .sr-group[data-open] .sr-group-shell .sr-list {
  padding-left: 34px;
}
[data-dsh-session-radar] .sr-group[data-open] .sr-group-chevron {
  color: var(--sr-tone-color);
  transform: rotate(180deg);
}
[data-dsh-session-radar] .sr-group-toggle:hover .sr-group-chevron {
  color: var(--dsw-alias-label-secondary);
}

/* -- group actions --------------------------------------------------------- */
/* Without this block the three controls render as bare browser buttons: grey
   chips butted against each other, which is exactly how they used to look.
   They sit at low opacity rather than none: a control that has to be
   discovered before it can be used is a control that will not be found. */
[data-dsh-session-radar] .sr-group-actions {
  display: flex;
  flex: none;
  align-items: center;
  /* 4px between targets: big enough that the three read as separate controls
     and not as one grey blob, small enough to stay a tight trailing cluster. */
  gap: 4px;
  padding-right: 2px;
}
/* The new-session and overflow targets are sized to their icons. The base
   22px box was cut for a 13px glyph; the glyphs are now 17 and 18, so the hit
   area grows with them rather than leaving a big icon in a small button. The
   grip keeps its own 20x26 box and is deliberately unaffected. */
[data-dsh-session-radar] .sr-group-actions > .sr-group-action {
  width: 29px;
  height: 29px;
  border-radius: 6px;
  /* The buttons grew with their glyphs; this keeps a mid-transition frame from
     squeezing the chip strip into them, which showed up as the unread pill
     sliding under the + for one paint. */
  flex: 0 0 auto;
}
/* The chip strip gives way before it overlaps anything: it is data, and losing
   a few pixels of padding reads far better than a pill rendered on top of a
   button. */
[data-dsh-session-radar] .sr-group-chips {
  min-width: 0;
  overflow: hidden;
}
[data-dsh-session-radar] .sr-group-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  /* Quiet, never hidden. Hiding these on idle made the drag handle a secret:
     there is no other way to start a reorder, so it has to be findable at
     rest. Hovering only promotes the colour. */
  opacity: 0.55;
  transition:
    opacity 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}
[data-dsh-session-radar] .sr-group:hover .sr-group-action,
[data-dsh-session-radar] .sr-group:focus-within .sr-group-action,
[data-dsh-session-radar] .sr-group[data-open] .sr-group-action {
  opacity: 1;
}
[data-dsh-session-radar] .sr-group-action:hover {
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
}
[data-dsh-session-radar] .sr-group-action:focus-visible {
  opacity: 1;
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

/* -- drag ghost ------------------------------------------------------------ */
/* The ghost is the thing that follows the pointer while a card is dragged. It
   has to look like the card it stands for, otherwise a drag reads as "a small
   icon is flying around" rather than "I am moving this group". */
[data-dsh-session-radar] .sr-ghost {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 180px;
  max-width: 320px;
  height: 34px;
  padding: 0 12px 0 10px;
  box-sizing: border-box;
  /* The ghost lives outside any card, so it cannot inherit the tone variable;
     the brand colour is the honest fallback and reads as "this is in motion". */
  border: 1px solid var(--dsw-alias-brand-primary);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.4),
    0 8px 24px -8px rgba(0, 0, 0, 0.7);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  pointer-events: none;
  transform: translate3d(0, 0, 0);
  will-change: transform;
}
[data-dsh-session-radar] .sr-ghost-grip {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  letter-spacing: -1px;
}
[data-dsh-session-radar] .sr-ghost-title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* -- counters -------------------------------------------------------------- */
/* Hand-drawn counters instead of the official Tag: the tag pill is a rounded
   badge, and four of them in a row read as a tag cloud. These are inline pairs
   separated by a middot, in tabular figures, so the strip scans as data. */
[data-dsh-session-radar] .sr-group-chips {
  display: flex;
  flex: none;
  /* A hairline separates data from controls: everything left of it describes
     the group, everything right of it acts on it. */
  padding-right: 4px;
  margin-right: 4px;
  border-right: 1px solid var(--dsw-alias-border-l1);
  align-items: center;
  gap: 0;
  font-size: var(--dsh-content-font-size-secondary, 11px);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  padding: 0 7px;
  border-left: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  line-height: 14px;
}
[data-dsh-session-radar] .sr-chip:first-child {
  border-left: 0;
}
[data-dsh-session-radar] .sr-chip-n {
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
[data-dsh-session-radar] .sr-chip[data-tone="success"] .sr-chip-n { color: var(--dsw-alias-state-success-primary); }
[data-dsh-session-radar] .sr-chip[data-tone="warning"] .sr-chip-n { color: var(--dsw-alias-state-warn-primary); }
[data-dsh-session-radar] .sr-chip[data-tone="danger"] .sr-chip-n { color: var(--dsw-alias-state-error-primary); }

/* -- body: the spring ------------------------------------------------------ */
/* grid-template-rows 0fr -> 1fr lets the browser compute the open height from
   the content itself. No measuring, no max-height guess, one layout pass. */
/* One mechanism: the grid pair. It gives an exact, content-derived height and
   settles on the true value, so nothing has to measure the DOM or guess a
   max-height. A zero min-height on the body is what lets the track collapse
   the way to zero underneath its own content. */
[data-dsh-session-radar] .sr-group-shell {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 300ms cubic-bezier(0.34, 1.4, 0.64, 1);
}
[data-dsh-session-radar] .sr-group[data-open] .sr-group-shell {
  grid-template-rows: 1fr;
}
[data-dsh-session-radar] .sr-group-body {
  min-height: 0;
  overflow: hidden;
}
/* Rows fade and slide in staggered by index. Delayed only while opening: on
   close the body collapses underneath them, so waiting would look like a hang. */
[data-dsh-session-radar] .sr-group-shell .sr-row {
  opacity: 0;
  transform: translateY(-4px);
  transition:
    opacity 180ms ease,
    transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
  transition-delay: calc(var(--sr-row-i, 0) * 28ms);
}
[data-dsh-session-radar] .sr-group[data-open] .sr-group-shell .sr-row {
  opacity: 1;
  transform: none;
}
[data-dsh-session-radar] .sr-list {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 6px 8px;
}
[data-dsh-session-radar] .sr-row {
  display: flex;
  align-items: center;
  gap: 4px;
  border-radius: 6px;
}
[data-dsh-session-radar] .sr-row.is-running {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dsw-alias-state-success-primary) 20%, transparent),
    transparent 62%
  );
}
[data-dsh-session-radar] .sr-row.is-subagent {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent),
    transparent 62%
  );
}
[data-dsh-session-radar] .sr-row.is-pending {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent),
    transparent 62%
  );
}
[data-dsh-session-radar] .sr-row {
  position: relative;
  overflow: hidden;
}
[data-dsh-session-radar] .sr-row.is-running::before,
[data-dsh-session-radar] .sr-row.is-subagent::before,
[data-dsh-session-radar] .sr-row.is-pending::before {
  content: '';
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 0;
  width: 3px;
  border-radius: 2px;
  pointer-events: none;
}
[data-dsh-session-radar] .sr-row.is-running::before {
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 6px color-mix(in srgb, var(--dsw-alias-state-success-primary) 70%, transparent);
  animation: dsh-session-radar-bar 1.7s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-row.is-subagent::before {
  background: var(--dsw-alias-state-success-primary);
  opacity: 0.65;
}
[data-dsh-session-radar] .sr-row.is-pending::before {
  background: var(--dsw-alias-state-warn-primary);
  box-shadow: 0 0 6px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 70%, transparent);
}
@keyframes dsh-session-radar-bar {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}
[data-dsh-session-radar] .sr-row:hover {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent);
}
[data-dsh-session-radar] .sr-row-status.is-running,
[data-dsh-session-radar] .sr-row-status.is-subagent {
  color: var(--dsw-alias-state-success-primary);
  font-weight: 600;
}
[data-dsh-session-radar] .sr-row-status.is-pending {
  color: var(--dsw-alias-state-warn-primary);
  font-weight: 600;
}
[data-dsh-session-radar] .sr-row-status.is-failed {
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}
[data-dsh-session-radar] .sr-row-main {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
[data-dsh-session-radar] .sr-row-main:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
/* -- status glyphs --------------------------------------------------------- */
/* One drawing per state, shared by the filter cards, the group headers and the
   rows (and the sidebar entry). Stroke-only SVG on a 16-unit grid, so the marks
   stay crisp at 12 and 14px and inherit their colour from the host theme. */
[data-dsh-session-radar] .sr-ig {
  flex: none;
  display: block;
  overflow: visible;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
[data-dsh-session-radar] .sr-ig.is-running {
  animation: dsh-session-radar-spin 2.4s linear infinite;
}
@keyframes dsh-session-radar-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
[data-dsh-session-radar] .sr-row-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
[data-dsh-session-radar] .sr-row-titleline {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
[data-dsh-session-radar] .sr-pin {
  display: inline-flex;
  flex: none;
  color: var(--dsw-alias-brand-primary);
  opacity: 0.9;
}
[data-dsh-session-radar] .sr-row-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-row.is-unread .sr-row-title {
  font-weight: 600;
}
[data-dsh-session-radar] .sr-row-meta {
  display: flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-row-status {
  flex: none;
}
[data-dsh-session-radar] .sr-row-folder {
  overflow: hidden;
  text-overflow: ellipsis;
}
[data-dsh-session-radar] .sr-unread-tag {
  flex: none;
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  color: var(--dsw-alias-brand-primary);
}
[data-dsh-session-radar] .sr-row-time {
  flex: none;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
[data-dsh-session-radar] .sr-row-action {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.12s ease;
}
[data-dsh-session-radar] .sr-row:hover .sr-row-action,
[data-dsh-session-radar] .sr-row-action:focus-visible {
  opacity: 1;
}
[data-dsh-session-radar] .sr-row-action:hover {
  border-color: var(--dsw-alias-border-l2);
  color: var(--dsw-alias-brand-primary);
}
[data-dsh-session-radar] .sr-row-more {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease;
}
[data-dsh-session-radar] .sr-row:hover .sr-row-more,
[data-dsh-session-radar] .sr-row-more:focus-visible {
  opacity: 1;
}
[data-dsh-session-radar] .sr-row-more:hover {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
  color: var(--dsw-alias-brand-primary);
}
[data-dsh-session-radar] .sr-row-more:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}
@media (hover: none) {
  [data-dsh-session-radar] .sr-row-action,
  [data-dsh-session-radar] .sr-row-more {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-dsh-session-radar] .sr-ig.is-running {
    animation: none;
  }
  /* The drag states keep their colour; only the movement goes. The drop target
     still announces itself through the blue border, which needs no motion. */
  [data-dsh-session-radar] .sr-group.is-settling {
    animation: none;
  }
  [data-dsh-session-radar] .sr-group.is-drop-target,
  [data-dsh-session-radar] .sr-group.is-dragging {
    transform: none;
  }
  /* The reorder still lands everywhere it should, it just teleports: without
     the release transition the FLIP offset resolves on the next paint. */
  [data-dsh-session-radar] .sr-group.is-releasing {
    transition: none !important;
  }
  [data-dsh-session-radar] .sr-filter-art * {
    animation: none !important;
  }
  /* The card still opens and closes, it just gets there instantly. Removing the
     transition is enough: the grid track and the row opacity follow the same
     data-open attribute, so state stays correct with no motion. */
  [data-dsh-session-radar] .sr-group,
  [data-dsh-session-radar] .sr-group-shell,
  [data-dsh-session-radar] .sr-group-chevron,
  [data-dsh-session-radar] .sr-group-shell .sr-row {
    transition: none;
  }
}
`

    /**
     * Subscribe a React component to one observable snapshot.
     * @param observable - `{ subscribe, getSnapshot }`.
     * @returns the current snapshot.
     */
    function useStore(observable) {
      return React.useSyncExternalStore(
        callback => observable.subscribe(callback),
        () => observable.getSnapshot(),
        () => observable.getSnapshot(),
      )
    }

    /** Shared empty status map for renderings without the slot hook. */
    const EMPTY_STATUS = new Map()

    /**
     * Live per-session status from the slot's `GlobalStandardProps`.
     *
     * `useSessionStatus` is a hook the shell hands to every root-scope slot
     * component, so its presence is stable for the whole component lifetime:
     * the real slot always injects it, while tests and any non-slot rendering
     * simply omit it. Calling it conditionally would break hook ordering, hence
     * the "missing hook means empty map" branch rather than a skipped call.
     * @param props - the slot component props.
     * @returns the current `ReadonlyMap<SessionId, { running, ... }>`.
     */
    function useLiveStatus(props) {
      const hook = props && typeof props.useSessionStatus === 'function' ? props.useSessionStatus : null
      return hook === null ? EMPTY_STATUS : (hook(snapshot => snapshot) || EMPTY_STATUS)
    }

    /**
     * The model every surface renders from: catalog + workspaces + host ledger
     * + the shell's live session status.
     * @param store - the client ledger mirror.
     * @param ctx - client root context.
     * @param props - the slot component props (carries `useSessionStatus`).
     * @param filter - quick-entry filter applied to the groups, when set.
     * @returns `{ list, model, read, statusMap }` where model is memoized.
     */
    function useRadarData(store, ctx, props, filter) {
      const list = useStore(ctx.sessions.list)
      const workspaces = useStore(ctx.workspaces.list)
      const read = useStore(store)
      const statusMap = useLiveStatus(props)
      const activeFilter = sanitizeFilter(filter)
      const model = React.useMemo(
        () => buildViewModel(list, workspaces, read, Date.now(), statusMap, undefined, activeFilter),
        [list, workspaces, read, statusMap, activeFilter],
      )
      return { list, model, read, statusMap, workspaces }
    }

    /** The check glyph on a row's mark-read action. */
    function checkGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 12,
        height: 12,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'M3.5 8.5 6.5 11.5 12.5 4.5' }))
    }

    /** The official row "more" trigger: three dots, filled with currentColor. */
    function moreGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 18,
        height: 18,
        fill: 'currentColor',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('circle', { key: 'a', cx: 3.4, cy: 8, r: 1.15 }),
        h('circle', { key: 'b', cx: 8, cy: 8, r: 1.15 }),
        h('circle', { key: 'c', cx: 12.6, cy: 8, r: 1.15 }),
      )
    }

    /** The group header "new session" glyph. */
    function plusGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 17,
        height: 17,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', { d: 'M8 3.2v9.6M3.2 8h9.6' }),
      )
    }

    /** The small pushpin that marks a host-pinned session row. */
    function pinGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 11,
        height: 11,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', { d: 'M6.2 2.2h3.6l-.5 3.6 1.8 1.8v1.2H4.9V7.6l1.8-1.8-.5-3.6Z' }),
        h('path', { d: 'M8 8.8v4.2' }),
      )
    }

    /** The six-dot drag handle. */
    /**
     * One status glyph for every place the panel states a status: the sidebar
     * entry, the filter cards, a group header and each session row. It is
     * deliberately the same drawing everywhere so a colour alone never has to
     * carry meaning. 14px is the group/filter size; rows pass 12.
     * @param state - running, pending, failed, unread, done or unknown.
     * @param size - edge length in pixels.
     * @returns the glyph element, or null for an unknown state.
     */
    function glyphIcon(state, size) {
      const edge = typeof size === 'number' ? size : 14
      const inner = statusGlyph(state, prefersReducedMotion())
      if (inner === null) return null
      return h('svg', {
        className: 'sr-ig is-' + state,
        viewBox: '0 0 16 16',
        width: edge,
        height: edge,
        'aria-hidden': 'true',
      }, inner)
    }

    function gripGlyph() {
      const dots = []
      for (const cx of [5.5, 10.5]) {
        for (const cy of [4, 8, 12]) {
          dots.push(h('circle', { key: cx + ':' + cy, cx, cy, r: 1.15 }))
        }
      }
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 12,
        height: 12,
        fill: 'currentColor',
        'aria-hidden': 'true',
      }, dots)
    }

    /**
    /** Status colors shared by the sidebar glyphs. */
    const GLYPH_SUCCESS = 'var(--dsw-alias-state-success-primary)'
    const GLYPH_WARN = 'var(--dsw-alias-state-warn-primary)'
    const GLYPH_ERROR = 'var(--dsw-alias-state-error-primary)'
    const GLYPH_MUTED = 'var(--dsw-alias-label-tertiary)'

    /**
     * A whole 16px glyph per menu status — never a badge stuck on a shared
     * icon. Each state keeps its own silhouette so it stays readable at the
     * sidebar's real size: running = spinning arc, pending = question ring,
     * failed = crossed ring, unread = checked ring, idle = the radar.
     * @param status - `menuStatusOf` result.
     * @param reduceMotion - drop SMIL when the platform asks for less motion.
     * @returns a `g` element, or null for the idle radar.
     */
    function statusGlyph(status, reduceMotion) {
      const glyph = []
      if (status === 'running') {
        glyph.push(h('circle', {
          key: 'arc',
          cx: 8,
          cy: 8,
          r: 5.4,
          stroke: GLYPH_SUCCESS,
          strokeWidth: 1.8,
          strokeDasharray: '25 9',
          strokeDashoffset: '-5',
        }))
        if (!reduceMotion) {
          glyph.push(h('animateTransform', {
            key: 'spin',
            attributeName: 'transform',
            type: 'rotate',
            from: '0 8 8',
            to: '360 8 8',
            dur: '2.4s',
            repeatCount: 'indefinite',
          }))
        }
      } else if (status === 'pending') {
        glyph.push(h('circle', {
          key: 'ring', cx: 8, cy: 8, r: 5.6, stroke: GLYPH_WARN, strokeWidth: 1.5,
        }))
        glyph.push(h('path', {
          key: 'ask',
          d: 'M6.2 6.1a1.8 1.8 0 0 1 3.5.2c0 1.4-1.7 1.6-1.7 2.9',
          stroke: GLYPH_WARN,
          strokeWidth: 1.5,
        }))
        glyph.push(h('circle', {
          key: 'ask-dot', cx: 8, cy: 11.6, r: 0.62, fill: GLYPH_WARN, stroke: 'none',
        }))
        if (!reduceMotion) {
          glyph.push(h('animate', {
            key: 'breathe',
            attributeName: 'opacity',
            values: '1;0.5;1',
            dur: '2.6s',
            repeatCount: 'indefinite',
          }))
        }
      } else if (status === 'failed') {
        glyph.push(h('circle', {
          key: 'ring', cx: 8, cy: 8, r: 5.6, stroke: GLYPH_ERROR, strokeWidth: 1.5,
        }))
        glyph.push(h('path', {
          key: 'cross-a', d: 'M5.9 5.9 10.1 10.1', stroke: GLYPH_ERROR, strokeWidth: 1.7,
        }))
        glyph.push(h('path', {
          key: 'cross-b', d: 'M10.1 5.9 5.9 10.1', stroke: GLYPH_ERROR, strokeWidth: 1.7,
        }))
      } else if (status === 'unread' || status === 'done') {
        glyph.push(h('circle', {
          key: 'ring', cx: 8, cy: 8, r: 5.6, stroke: GLYPH_SUCCESS, strokeWidth: 1.5,
        }))
        glyph.push(h('path', {
          key: 'check', d: 'M5.6 8.2 7.4 10 10.4 6.4', stroke: GLYPH_SUCCESS, strokeWidth: 1.7,
        }))
      } else if (status === 'ended' || status === 'unknown') {
        // A hollow ring with a dash: the session produced no outcome we can
        // vouch for, so it gets a mark that claims nothing.
        glyph.push(h('circle', {
          key: 'ring', cx: 8, cy: 8, r: 5.6, stroke: GLYPH_MUTED, strokeWidth: 1.5,
        }))
        glyph.push(h('path', {
          key: 'dash', d: 'M5.9 8h4.2', stroke: GLYPH_MUTED, strokeWidth: 1.6,
        }))
      } else {
        return null
      }
      return h('g', { key: 'glyph' }, glyph)
    }

    /**
     * Build the sidebar glyph. It subscribes to all three stores, so the status
     * appears and disappears without the page being open. Every menu status
     * swaps in its own whole icon instead of adding a corner badge.
     * @param store - the client ledger mirror.
     * @param ctx - client root context.
     * @param onMenuStatus - receives the aggregated status for the row label.
     * @returns a memoized icon component.
     */
    function makeIcon(store, ctx, onMenuStatus) {
      const SessionRadarIcon = React.memo(function SessionRadarIcon(props) {
        const size = props && typeof props.size === 'number' ? props.size : 16
        const active = !!(props && props.active)
        const { model } = useRadarData(store, ctx, props)
        const menuStatus = menuStatusOf(model)

        // Report upward so the apply closure can re-resolve the sidebar label.
        // onMenuStatus is created once per activation, so this effect is stable.
        React.useEffect(() => {
          if (typeof onMenuStatus === 'function') onMenuStatus(menuStatus)
        }, [menuStatus, onMenuStatus])

        const reduceMotion = prefersReducedMotion()
        const glyph = statusGlyph(menuStatus, reduceMotion)
        // Idle keeps the brand radar; every other state is its own full glyph.
        const children = glyph === null
          ? [
            h('circle', { key: 'ring', cx: 8, cy: 8, r: 5.4 }),
            h('path', { key: 'sweep', d: 'M8 8 11.6 4.4' }),
            h('circle', {
              key: 'center',
              cx: 8,
              cy: 8,
              r: 1.1,
              fill: 'currentColor',
              stroke: 'none',
            }),
          ]
          : [glyph]

        return h('svg', {
          'data-dsh-panel-entry': PANEL_ID,
          'data-sr-status': menuStatus,
          viewBox: '0 0 16 16',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: '1.3',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          opacity: active ? 1 : 0.86,
        }, children)
      })
      return SessionRadarIcon
    }

    /**
     * Pick the card illustration for each quick-entry card. Running covers
     * "main turn finished, subagent still working"; unread celebrates when only
     * completions are unread, slumps when only failures are, and shows BOTH
     * figures when the card holds a mix.
     * @param counts - the model's global counts, possibly absent.
     * @returns `{ running, unread, pending }` scene ids or null.
     */
    function cardScenes(counts) {
      const value = isRecord(counts) ? counts : {}
      const running = (Number(value.running) || 0) + (Number(value.subagents) || 0)
      const unread = Number(value.unread) || 0
      const unreadFailed = Number(value.unreadFailed) || 0
      const pending = Number(value.pending) || 0
      let unreadScene = null
      if (unread > 0) {
        if (unreadFailed === 0) unreadScene = 'victory'
        else if (unreadFailed >= unread) unreadScene = 'defeat'
        else unreadScene = 'mixed'
      }
      return {
        running: running > 0 ? 'fight' : null,
        unread: unreadScene,
        pending: pending > 0 ? 'zen' : null,
      }
    }

    /** Scene colors (same tokens as the cards). */
    const ART_SUCCESS = 'var(--dsw-alias-state-success-primary)'
    const ART_ERROR = 'var(--dsw-alias-state-error-primary)'
    const ART_WARN = 'var(--dsw-alias-state-warn-primary)'
    // The literal the success token resolves to in this theme. Canvas needs a
    // real colour, and this is what the token stands for if resolution fails.
    const ART_SUCCESS_FALLBACK = 'rgb(34, 197, 94)'
    // Same for the pending tone the gasping figure wears. Canvas cannot resolve
    // var() itself, and a missing fallback would silently paint black.
    const ART_WARN_FALLBACK = 'rgb(245, 158, 11)'

    /** Ground line shared by every card vignette, tinted like the stage. */
    function artGround(tone) {
      return h('path', {
        key: 'ground',
        d: 'M8 38H100',
        stroke: tone,
        strokeWidth: 1.6,
        opacity: 0.34,
        style: { filter: 'drop-shadow(0 0 1.5px ' + tone + ')' },
      })
    }

    /** Victory pose: arms up in a V, fists and a pair of sparkles. */
    function victoryFigure() {
      return h('g', {
        className: 'sr-art-bounce',
        stroke: ART_SUCCESS,
        style: { filter: 'drop-shadow(0 0 1.8px ' + ART_SUCCESS + ')' },
      },
        h('circle', { cx: 50, cy: 9, r: 3.4, fill: ART_SUCCESS, stroke: 'none' }),
        h('path', { d: 'M50 12.4V25' }),
        h('path', { d: 'M50 25 43 38' }),
        h('path', { d: 'M50 25 57 38' }),
        h('path', { d: 'M50 15 41 7' }),
        h('path', { d: 'M50 15 59 7' }),
        h('circle', { cx: 40, cy: 6, r: 1.6, fill: ART_SUCCESS, stroke: 'none' }),
        h('circle', { cx: 60, cy: 6, r: 1.6, fill: ART_SUCCESS, stroke: 'none' }),
      )
    }

    function victorySparkles() {
      return [
        h('ellipse', {
          key: 'burst',
          className: 'sr-art-burst',
          cx: 50,
          cy: 37.4,
          rx: 11,
          ry: 2.3,
          stroke: ART_SUCCESS,
          strokeWidth: 1.3,
          opacity: 0,
        }),
        h('g', { key: 'sparkles', className: 'sr-art-spark', stroke: 'none', fill: ART_SUCCESS },
          h('path', { d: 'M68 11l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2Z', opacity: 0.8 }),
          h('path', { d: 'M31 17l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z', opacity: 0.55 }),
        ),
      ]
    }

    /** Defeat pose: down on one knee, one hand braced on the ground. */
    function defeatFigure() {
      return h('g', {
        className: 'sr-art-sway',
        stroke: ART_ERROR,
        style: { filter: 'drop-shadow(0 0 1.8px ' + ART_ERROR + ')' },
      },
        h('circle', { cx: 50, cy: 17.5, r: 3.2, fill: ART_ERROR, stroke: 'none' }),
        h('path', { d: 'M50 20.7 55 30' }),
        h('path', { d: 'M55 30 49 37' }),
        h('path', { d: 'M55 30 64 36' }),
        h('path', { d: 'M51 23 46 30 48 36' }),
        h('path', { d: 'M53 24 58 30' }),
      )
    }

    function defeatDizzy() {
      return h('g', { className: 'sr-art-dizzy', stroke: ART_ERROR, strokeWidth: 1.5, opacity: 0.7 },
        h('path', { d: 'M58 9l4 4M62 9l-4 4' }),
        h('path', { d: 'M65 14l3 3M68 14l-3 3', opacity: 0.6 }),
      )
    }


    /* ---------------------------------------------------------------------
     * The runner sprite.
     *
     * A group card whose sessions are still working paints a stick figure
     * running left to right across the header, under the text. When the card
     * is asking for confirmation the same figure stops dead, hands on knees,
     * breathing hard and sweating. Decorative only: it carries a state the
     * glyph and the chips already state, and it is there for the peripheral
     * sense of "something is alive in this card", not for reading.
     *
     * One timer drives every canvas on the page. A per-card requestAnimationFrame
     * loop would have meant one frame callback per working card, each with its
     * own bookkeeping, and the cost would scale with how many projects the user
     * happens to have busy. A single shared clock keeps that cost flat and makes
     * "pause when the tab is hidden" a one-line rule instead of a per-canvas
     * subscription. Three or four concurrent cards is the realistic ceiling
     * here, so this is caution rather than a measured bottleneck.
     * ------------------------------------------------------------------- */

    // Every mounted runner canvas, plus the one frame callback that draws them.
    const runnerCanvases = new Set()
    let runnerFrame = 0
    let runnerOrigin = 0
    // True while the loop is parked because reduced motion is on.
    let runnerPaused = false
    // Where the last drawn frame left the figure, in phase units. A card that
    // changes state mid-run must be able to keep its position: a group that
    // stops for confirmation is drawn for the first time with mode `gasp`, and
    // without a hand-off it would appear at the far end of the lane instead of
    // where the running figure actually was.
    let runnerHandoffPhase = null

    // Seconds a figure takes to cross the card. Slow enough to stay peripheral;
    // at this speed the figure reads as background motion rather than an alert.
    const RUNNER_CROSS_SECONDS = 7.4
    // The figure runs solid, with no edge fade. Fading was only ever a patch
    // for the pop at x=0; inset the span instead and the edges look deliberate.
    // Padding after the title: the run starts this far clear of the text it
    // would otherwise lap over, and the resting pose stops this far short of
    // the action buttons on the right.
    const RUNNER_START_GAP = 24
    const RUNNER_END_GAP = 40

    /**
     * Resolve a CSS colour, including a var() reference, to something canvas
     * can actually paint with.
     *
     * Canvas parses strokeStyle as a colour value; it does not consult the
     * cascade, so handing it "var(--x)" is silently ignored and the previous
     * value stays. Reading the property through getComputedStyle is the only
     * way to turn a theme token into a paint colour.
     * @param value - a CSS colour or var() reference.
     * @param fallback - literal colour to use when resolution fails.
     * @returns the resolved colour, or the fallback.
     */
    // Memoised colour lookups. Keyed by the CSS value, so the theme token is
    // resolved at most once per colour rather than once per frame.
    const canvasColorCache = new Map()

    function canvasColor(value, fallback) {
      // Resolving a colour means touching the DOM, and that forces a style
      // recalc. Doing it inside the draw ran it twice per frame and was the
      // reason the animation stuttered. The theme does not change between
      // frames, so the result is memoised for the life of the page.
      const cached = canvasColorCache.get(value)
      if (cached !== undefined) return cached
      try {
        if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
          return fallback
        }
        const probe = document.createElement('span')
        probe.style.color = value
        probe.style.display = 'none'
        document.body.appendChild(probe)
        const resolved = getComputedStyle(probe).color
        probe.remove()
        // An unresolvable var() leaves the inherited colour behind, which is
        // indistinguishable from success, so require something that parses.
        if (typeof resolved === 'string' && resolved !== '' && resolved !== 'rgba(0, 0, 0, 0)') {
          canvasColorCache.set(value, resolved)
          return resolved
        }
        return fallback
      } catch {
        return fallback
      }
    }
    /* ---------------------------------------------------------------------
     * Pose model.
     *
     * The runner is built the way a rig is built: a skeleton of angles rather
     * than a set of hand-placed coordinates, and a short list of key poses
     * blended together. The earlier version drove every joint from a single
     * sine wave, which is what made the motion feel wrong -- real running is
     * not a smooth oscillation, it is four distinct poses (contact, float,
     * contact, float) with the body lifting between them. Smoothstep between
     * key poses reproduces that; a sine cannot.
     * ------------------------------------------------------------------- */

    // Angles are degrees away from straight down, so a limb angle reads as
    // "how far forward this limb is" and poses stay legible without maths.
    const RUNNER_LIMB = {
      // Proportions in figure units, normalised so the torso is 1. Short arms
      // on purpose: long arms on a compact body swing like oars and read as
      // walking rather than running. Values are the reference rig scaled up
      // so that at a 60px header the joints stay visibly separate.
      arm: 19,
      thigh: 12.5,
      shin: 12.5,
      torso: 19,
      neck: 4.6,
      headR: 3.9,
    }

    const RUNNER_POSE_KEYS = [
      // Contact: right leg forward and planted, left leg trailing behind,
      // arms opposed to the legs. This is the pose the stride starts on.
      {
        t: 0,
        y: 0, lean: 12, head: -6,
        armF: -50, armB: 50,
        legF: [50, 15], legB: [-30, -55],
      },
      // Float: both feet off the ground, body at its highest, arms passing
      // straight down. Without this frame the figure never leaves the floor
      // and the run turns into a shuffle.
      {
        t: 0.175,
        y: -2.6, lean: 10, head: -4,
        armF: 0, armB: 0,
        legF: [20, -10], legB: [-10, -40],
      },
      // Contact, mirrored: the other leg leads and the arms have swapped.
      {
        t: 0.35,
        y: 0, lean: 12, head: -6,
        armF: 50, armB: -50,
        legF: [-30, -55], legB: [50, 15],
      },
      // Float, mirrored.
      {
        t: 0.525,
        y: -2.6, lean: 10, head: -4,
        armF: 0, armB: 0,
        legF: [-10, -40], legB: [20, -10],
      },
      // Loop back to the first pose.
      {
        t: 0.7,
        y: 0, lean: 12, head: -6,
        armF: -50, armB: 50,
        legF: [50, 15], legB: [-30, -55],
      },
    ]

    // Seconds for one full stride (both legs), matching the key list above.
    const RUNNER_CYCLE_SECONDS = 0.7

    const runnerLerp = (a, b, u) => a + (b - a) * u

    /** Blend two key poses. `u` is already eased. */
    function blendRunnerPose(a, b, u) {
      return {
        y: runnerLerp(a.y, b.y, u),
        lean: runnerLerp(a.lean, b.lean, u),
        head: runnerLerp(a.head, b.head, u),
        armF: runnerLerp(a.armF, b.armF, u),
        armB: runnerLerp(a.armB, b.armB, u),
        legF: [runnerLerp(a.legF[0], b.legF[0], u), runnerLerp(a.legF[1], b.legF[1], u)],
        legB: [runnerLerp(a.legB[0], b.legB[0], u), runnerLerp(a.legB[1], b.legB[1], u)],
      }
    }

    /**
     * Sample the run cycle at one instant.
     * @param seconds - elapsed seconds; any value, wrapped internally.
     * @returns the blended pose.
     */
    function sampleRunnerPose(seconds) {
      const keys = RUNNER_POSE_KEYS
      const cycle = ((seconds % RUNNER_CYCLE_SECONDS) + RUNNER_CYCLE_SECONDS) % RUNNER_CYCLE_SECONDS
      const t = cycle / RUNNER_CYCLE_SECONDS * 0.7
      let i = 0
      while (i < keys.length - 2 && keys[i + 1].t <= t) i += 1
      const k0 = keys[i]
      const k1 = keys[i + 1]
      let u = (t - k0.t) / (k1.t - k0.t)
      u = u < 0 ? 0 : u > 1 ? 1 : u
      // Smoothstep: ease in and out of every key pose, so the contact frames
      // snap and the float frames drift, which is what weight looks like.
      u = u * u * (3 - 2 * u)
      return blendRunnerPose(k0, k1, u)
    }

    /**
     * The gasping pose, held still.
     *
     * Same skeleton as the run, so the two states read as one character: the
     * spine folds forward, the arms take the weight on the knees, and the head
     * hangs. `breath` lifts the shoulders on a slow cycle.
     */
    // Seconds for one full breath. Slow on purpose: a bent-over figure that
    // bobs quickly reads as panicking, and at this size the whole gesture has
    // to be legible in a glance.
    const RUNNER_BREATH_SECONDS = 2.4

    // Exhaled, halfway, inhaled, halfway. The lean opens slightly as the
    // chest fills, which is the only motion besides the arms and sweat.
    const RUNNER_BREATH_KEYS = [
      { t: 0.0, lean: 54, head: 30 },
      { t: 0.6, lean: 50, head: 25 },
      { t: 1.2, lean: 46, head: 20 },
      { t: 1.8, lean: 50, head: 25 },
      { t: 2.4, lean: 54, head: 30 },
    ]

/** Sample the breath cycle. Smoothstep between keys, like the run. */
    function sampleBreath(seconds) {
      const keys = RUNNER_BREATH_KEYS
      const t = ((seconds % RUNNER_BREATH_SECONDS) + RUNNER_BREATH_SECONDS) % RUNNER_BREATH_SECONDS
      let i = 0
      while (i < keys.length - 2 && keys[i + 1].t <= t) i += 1
      const k0 = keys[i]
      const k1 = keys[i + 1]
      let u = (t - k0.t) / (k1.t - k0.t)
      u = u < 0 ? 0 : u > 1 ? 1 : u
      u = u * u * (3 - 2 * u)
      return { lean: runnerLerp(k0.lean, k1.lean, u), head: runnerLerp(k0.head, k1.head, u) }
    }

    /**
     * The gasping pose.
     *
     * Leg angles are deliberately mismatched, but only slightly: both thighs
     * reach forward and both shins stay close to vertical, so the figure
     * stands on its feet with the weight on its knees rather than squatting.
     * The earlier pair folded the shins back hard, which read as sitting on a
     * chair. The back leg sits a little lower and a little further back so the
     * two knees do not land on one horizontal line, which is what kept the
     * older pose flat.
     *
     * @returns the pose plus the angles the arms need to reach the knees.
     */
    function gaspRunnerPose(seconds) {
      const breath = sampleBreath(seconds)
      return {
        y: 0,
        lean: breath.lean,
        head: breath.head,
        // Handed to the draw as raw knee angles: the arm is aimed along
        // shoulder->knee so the hand lands on the joint rather than near it.
        legF: [42, -5],
        legB: [22, -12],
      }
    }

    /**
     * Draw one frame of a runner canvas.
     * @param ctx - the canvas 2d context, already scaled to CSS pixels.
     * @param w - CSS width.
     * @param h - CSS height.
     * @param phase - 0..1 position across the card.
     * @param mode - `run` or `gasp`.
     * @param time - seconds, for the pose cycle and the sweat drops.
     */
    function drawRunnerFigure(ctx, w, h, phase, mode, time, entry) {
      // Sized off the header, not the card width: a 1600px wide card must not
      // get a giant. 60px header -> a figure roughly 34px tall.
      const scale = Math.max(0.6, Math.min(1.35, h / 60))
      const figureW = 30 * scale
      // The run is a lane, not the whole card. `phase` is remapped here from
      // 0..1 into the pixel span between the lane's two ends, so the figure
      // starts clear of the title, stops short of the controls, and never
      // needs to fade at an edge. Every caller can keep thinking in phase.
      const laneStart = laneStartX(w, entry)
      const laneEnd = laneEndX(w, entry)
      const x = laneStart + phase * (laneEnd - laneStart)

      // A figure waiting on the user is drawn in the pending tone, so the
      // colour agrees with the card it is standing in. A running figure keeps
      // the success tone it has always had.
      const ink = mode === 'gasp'
        ? canvasColor(ART_WARN, ART_WARN_FALLBACK)
        : canvasColor(ART_SUCCESS, ART_SUCCESS_FALLBACK)
      // The far side of the body uses the same colour at the same opacity. It
      // used to be drawn dimmer to separate front from back, but the figure is
      // meant to be a solid silhouette; the stroke widths alone carry depth.
      const farInk = ink
      // Fully opaque. The figure is no longer washed out: it is meant to read
      // as an object in the card, not as a watermark under the title.
      const baseAlpha = 1

      const pose = mode === 'gasp' ? gaspRunnerPose(time) : sampleRunnerPose(time)
      // Angles are measured from straight down, which is why `down` and `up`
      // exist: a limb at 0 points at the floor, at 90 points horizontally.
      const RAD = Math.PI / 180
      const down = a => [Math.sin(a * RAD), Math.cos(a * RAD)]
      const up = a => [Math.sin(a * RAD), -Math.cos(a * RAD)]

      // Origin at the hip, with the float lift folded in.
      const hipX = x
      // The rig reaches about 24 points below the hip at full extension, so
      // the hip sits far enough off the floor that no stride frame is clipped.
      const hipY = h - 26 * scale + pose.y * scale

      const td = up(pose.lean)
      const neckX = hipX + td[0] * RUNNER_LIMB.torso * scale
      const neckY = hipY + td[1] * RUNNER_LIMB.torso * scale
      // The arms hang from a shoulder a fifth of the way down the spine, not
      // from the neck. Drawing them from the neck is what made the earlier
      // poses read as a scarecrow: the arms left the body at head height.
      const shoulderX = neckX + (hipX - neckX) * 0.2
      const shoulderY = neckY + (hipY - neckY) * 0.2
      const hd = up(pose.lean + pose.head)
      const headX = neckX + hd[0] * RUNNER_LIMB.neck * scale
      const headY = neckY + hd[1] * RUNNER_LIMB.neck * scale

      /** Two-segment limb: hip/shoulder -> joint -> end. */
      const limb = (ox, oy, angles) => {
        const d1 = down(angles[0])
        const midX = ox + d1[0] * RUNNER_LIMB.thigh * scale
        const midY = oy + d1[1] * RUNNER_LIMB.thigh * scale
        const d2 = down(angles[1])
        return {
          midX,
          midY,
          endX: midX + d2[0] * RUNNER_LIMB.shin * scale,
          endY: midY + d2[1] * RUNNER_LIMB.shin * scale,
        }
      }

      /** Single-segment arm, hanging from the shoulder at a given angle. */
      const arm = (angle) => {
        const d = down(angle)
        return {
          x: shoulderX + d[0] * RUNNER_LIMB.arm * scale,
          y: shoulderY + d[1] * RUNNER_LIMB.arm * scale,
        }
      }

      /**
       * Arm aimed at a joint, for hands-on-knees.
       *
       * The angle is solved from the shoulder-to-knee vector, so the hand
       * lands on the knee at every frame instead of approximately. A fixed
       * angle was only ever right for one breath position and drifted off the
       * knee as the pose moved.
       */
      const armTo = (targetX, targetY) => {
        const dx = targetX - shoulderX
        const dy = targetY - shoulderY
        const len = Math.hypot(dx, dy) || 1
        // Land the hand on the joint: clip the shoulder->knee distance to the
        // arm length so a short arm stops short rather than overshooting.
        const reach = Math.min(len, RUNNER_LIMB.arm * scale)
        return { x: shoulderX + (dx / len) * reach, y: shoulderY + (dy / len) * reach }
      }

      const line = (ax, ay, bx, by, colour, width, alpha) => {
        ctx.globalAlpha = alpha
        ctx.strokeStyle = colour
        ctx.lineWidth = width * scale
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
        ctx.stroke()
      }

      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      const legF = limb(hipX, hipY, pose.legF)
      const legB = limb(hipX, hipY, pose.legB)
      // Running swings the arms; gasping plants the hands on the knees.
      const armFEnd = mode === 'gasp' ? armTo(legF.midX, legF.midY) : arm(pose.armF)
      const armBEnd = mode === 'gasp' ? armTo(legB.midX, legB.midY) : arm(pose.armB)

      // Far limbs first, thinner and dimmer, so the near ones read as in front.
      // Widths are the 1.5/2.1/2.6 set raised by 40%: at 60px the default
      // figure read as a wire outline. The ratio between the three stays as
      // it was, so the near/far depth cue survives the extra weight.
      const farW = 2.1
      line(hipX, hipY, legB.midX, legB.midY, farInk, farW, baseAlpha)
      line(legB.midX, legB.midY, legB.endX, legB.endY, farInk, farW, baseAlpha)
      line(shoulderX, shoulderY, armBEnd.x, armBEnd.y, farInk, farW, baseAlpha)

      // Torso: the heaviest line, which is what holds the figure together.
      line(hipX, hipY, neckX, neckY, ink, 3.6, baseAlpha)

      // Near leg.
      line(hipX, hipY, legF.midX, legF.midY, ink, 2.9, baseAlpha)
      line(legF.midX, legF.midY, legF.endX, legF.endY, ink, 2.9, baseAlpha)

      // Head.
      ctx.globalAlpha = baseAlpha
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(headX, headY, RUNNER_LIMB.headR * scale, 0, Math.PI * 2)
      ctx.fill()

      // Near arm.
      line(shoulderX, shoulderY, armFEnd.x, armFEnd.y, ink, 2.9, baseAlpha)

      // Sweat only when out of breath: two drops leaving the head, falling and
      // fading. At this alpha they register as effort, not as a particle show.
      if (mode === 'gasp') {
        for (let i = 0; i < 2; i += 1) {
          const drip = ((time * 0.55 + i * 0.5) % 1)
          const dropX = headX + (i === 0 ? -4.5 : 5) * scale
          const dropY = headY + (2.4 + drip * 9) * scale
          ctx.globalAlpha = baseAlpha * (1 - drip)
          ctx.fillStyle = ink
          ctx.beginPath()
          ctx.arc(dropX, dropY, 1.3 * scale, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      ctx.globalAlpha = 1
    }

    /**
     * Left end of the run, in header pixels.
     *
     * The start is per card, never global: workspace names differ in length by
     * hundreds of pixels, so one shared offset either runs the figure through
     * a long name or leaves it floating in open space after a short one. The
     * header measures its own text block and stores the result on the entry;
     * this falls back to the gap alone only for the frame before that lands.
     * @param w - canvas width, used to keep a narrow card on screen.
     * @param entry - the canvas entry whose measured start is in use.
     */
    function laneStartX(w, entry) {
      // `laneStart` already includes the gap: the header stores the measured
      // text edge plus RUNNER_START_GAP, so both are applied exactly once. The
      // gap alone is the fallback for a card that has not measured yet.
      const start = entry !== null && entry !== undefined && typeof entry.laneStart === 'number'
        ? entry.laneStart
        : RUNNER_START_GAP
      // The lane is only meaningful if there is room for it; on a narrow card
      // clamping keeps the figure on screen instead of pinning start and end
      // to the same spot and hiding it.
      return Math.max(0, Math.min(start, w * 0.5))
    }

    /**
     * Right end of the run: the action buttons keep this much breathing room.
     * @param w - canvas width.
     * @param entry - the canvas entry, whose lane start bounds this one.
     */
    function laneEndX(w, entry) {
      return Math.max(laneStartX(w, entry) + 1, w - RUNNER_END_GAP)
    }

    /**
     * Measure where the run may begin, from the header's own children.
     *
     * The counter is what has to be cleared, not the title: the header reads
     * "name · N 个会话", and starting after the name alone put the figure
     * between the two pieces of text. The counter's right edge is the end of
     * the header's text block, so that is the measurement.
     * @param head - the `.sr-group-head` element.
     * @param meta - the `.sr-group-meta` counter, or null when absent.
     * @param actions - the `.sr-group-actions` element, or null for UNGROUPED.
     * @returns the text block's right edge in header-relative pixels, or 0
     *   when it cannot be measured.
     */
    function measureLaneStart(head, meta, actions) {
      let right = null
      if (meta !== null && meta !== undefined) {
        right = meta.getBoundingClientRect().right
      } else if (actions !== null && actions !== undefined) {
        right = actions.getBoundingClientRect().left
      }
      if (right === null) return 0
      const headLeft = head.getBoundingClientRect().left
      return Math.max(0, right - headLeft)
    }

    /**
     * Where the figure is and how solid it is, for one instant.
     *
     * A running figure sweeps 0..1 across the card's lane and loops. There is
     * no opacity ramp at either edge: the lane is inset far enough from both
     * ends that arriving and leaving are visibly deliberate rather than faded
     * away. A gasping figure stays where the run left it, so the two states
     * read as one actor who stopped rather than a second one arriving.
     * @param seconds - elapsed seconds on the shared clock.
     * @param mode - `run` or `gasp`.
     * @param handoff - phase the last frame left the figure at, used by
     *   `gasp` when it has to place a figure it has never drawn. Omit to
     *   stop at the end of the lane.
     * @returns phase in 0..1 and an opacity multiplier in 0..1. The figure is
     *   never faded, so the multiplier is always 1; it stays in the shape
     *   because the draw loop composites with it.
     */
    function runnerPose(seconds, mode, handoff) {
      if (mode === 'gasp') return { phase: typeof handoff === 'number' ? handoff : 1, fade: 1 }
      const raw = (seconds % RUNNER_CROSS_SECONDS) / RUNNER_CROSS_SECONDS
      // Clamp: a negative or over-1 phase would draw off-canvas.
      return { phase: Math.min(1, Math.max(0, raw)), fade: 1 }
    }
    /**
     * Draw every registered runner canvas.
     * @param now - wall-clock milliseconds from the shared clock.
     * @param still - optional fixed seconds value, for the reduced-motion
     *   frame. It skips the clock entirely, because a timestamp would be
     *   consumed by the runnerOrigin initialiser and collapse to zero.
     */
    function drawRunnerFrame(now, still) {
      if (runnerOrigin === 0) runnerOrigin = now
      const seconds = typeof still === 'number' ? still : (now - runnerOrigin) / 1000
      runnerCanvases.forEach(entry => {
        const { canvas, mode } = entry
        const ctx = entry.ctx
        if (ctx === null) return
        const dpr = entry.dpr
        const w = entry.w
        const h = entry.h
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        const handoff = typeof entry.hold === 'number' ? entry.hold : runnerHandoffPhase
        const { phase, fade } = runnerPose(seconds, mode, handoff)
        // Remember where this frame sits. The static poses (gasp) never move,
        // so their own phase is the right value to hand on: a figure that
        // stopped last week must not fall back to the end of the lane.
        entry.phase = phase
        ctx.globalAlpha = Math.max(0, fade)
        drawRunnerFigure(ctx, w, h, phase, mode, seconds, entry)
        ctx.globalAlpha = 1
      })
    }

    function pumpRunner() {
      runnerFrame = 0
      if (runnerCanvases.size === 0) return
      // Reduced motion cannot be expressed as a CSS query here, because the
      // motion comes from requestAnimationFrame rather than a transition.
      // Draw one still frame and stop: the figure still marks a live card, but
      // nothing on screen moves. This mirrors what startFightScene does.
      if (prefersReducedMotion()) {
        drawRunnerFrame(0, RUNNER_CROSS_SECONDS / 2)
        // The loop ends here, so record why: a later preference change must
        // be able to start it again, or the figure stays frozen for the rest
        // of the session after one reduced-motion visit.
        runnerPaused = true
        return
      }
      runnerPaused = false
      // A hidden tab keeps firing rAF in some browsers; skip the draw and let
      // the next visible frame resume. The loop stays alive so returning to the
      // tab does not need a remount.
      if (typeof document !== 'undefined' && document.hidden !== true) {
        drawRunnerFrame(performance.now())
      }
      runnerFrame = requestAnimationFrame(pumpRunner)
    }

    /** Restart the loop when reduced motion is turned back off. */
    function resumeRunnerIfPaused() {
      if (!runnerPaused || runnerCanvases.size === 0) return
      if (prefersReducedMotion()) return
      runnerPaused = false
      if (runnerFrame === 0) runnerFrame = requestAnimationFrame(pumpRunner)
    }

    function addRunnerCanvas(entry) {
      // Carry the position over from whatever was drawn last, but only for a
      // figure that has never drawn a frame of its own. A running figure has
      // its position dictated by the clock, so handing it a remembered phase
      // would make it stutter at whatever offset the previous card ended on.
      if (entry.mode === 'gasp' && runnerHandoffPhase === null) {
        let last = null
        runnerCanvases.forEach(previous => {
          if (typeof previous.phase === 'number') last = previous.phase
        })
        if (last !== null) runnerHandoffPhase = last
      }
      runnerCanvases.add(entry)
      if (runnerPaused && !prefersReducedMotion()) runnerPaused = false
      if (runnerFrame === 0 && !runnerPaused) runnerFrame = requestAnimationFrame(pumpRunner)
      let media = null
      try {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
          media = window.matchMedia('(prefers-reduced-motion: reduce)')
          if (typeof media.addEventListener === 'function') {
            media.addEventListener('change', resumeRunnerIfPaused)
          }
        }
      } catch {
        media = null
      }
      return () => {
        runnerCanvases.delete(entry)
        try {
          if (media !== null && typeof media.removeEventListener === 'function') {
            media.removeEventListener('change', resumeRunnerIfPaused)
          }
        } catch {
          // A disposed query rejects the removal; nothing to do.
        }
        if (runnerCanvases.size === 0 && runnerFrame !== 0) {
          cancelAnimationFrame(runnerFrame)
          runnerFrame = 0
          runnerOrigin = 0
          runnerPaused = false
        }
      }
    }

    /**
     * The per-card background runner. Mounted only for live cards, sized to the
     * header it sits behind, and removed as soon as the card is no longer live.
     * @param mode - `run` while working, `gasp` while waiting on the user.
     * @param laneRef - per-card object holding the measured lane start. It is
     *   a plain object on purpose: it survives the remount that a mode change
     *   causes, so a figure that stops for confirmation keeps its lane.
     */
    function RunnerCanvas({ mode, laneRef }) {
      const ref = React.useRef(null)
      // The lane belongs to the card, so it is measured here, from the header
      // this canvas actually lives in, rather than from a panel-wide slot.
      const byId = id => {
        const head = ref.current === null ? null : ref.current.closest('.sr-group-head')
        return head === null ? null : head.querySelector('[data-sr-' + id + ']')
      }
      // The figure's position belongs to the card, not to the canvas: a state
      // change remounts the component (the element is keyed by mode), but the
      // character is supposed to stay exactly where it was standing.
      const hold = React.useRef(null)
      React.useEffect(() => {
        const canvas = ref.current
        if (canvas === null) return undefined
        const entry = {
          canvas,
          ctx: null,
          dpr: 1,
          w: 0,
          h: 0,
          mode,
          phase: undefined,
          hold: hold.current,
          // Where this card's own text block ends, plus the gap. Per canvas,
          // because every workspace name has a different width. Seeded from
          // the ref so a remount starts where the previous canvas left off.
          laneStart: laneRef !== undefined && laneRef !== null && typeof laneRef.laneStart === 'number'
            ? laneRef.laneStart
            : undefined,
        }
        // Measure this card's own text block. A lane cannot be read before the
        // nodes exist, and the runner mounts as the header's first child,
        // ahead of the counter it needs, so the first attempt may legitimately
        // find nothing; the ResizeObserver retries once layout settles.
        // Written back to laneRef so the position survives a remount.
        const syncLane = () => {
          const head = canvas.parentElement
          if (head === null) return
          const measured = measureLaneStart(head, byId('meta'), null)
          if (measured <= 0) return
          entry.laneStart = measured + RUNNER_START_GAP
          const ref = laneRef === undefined || laneRef === null ? null : laneRef
          if (ref !== null) ref.laneStart = entry.laneStart
        }
        const resize = () => {
          const rect = canvas.getBoundingClientRect()
          syncLane()
          const dpr = window.devicePixelRatio || 1
          // A zero-width canvas would throw on setTransform maths later; the
          // header always has width but a hidden tab can report 0.
          const w = Math.max(1, Math.round(rect.width))
          const h = Math.max(1, Math.round(rect.height))
          if (w === entry.w && h === entry.h && dpr === entry.dpr) return
          entry.w = w
          entry.h = h
          entry.dpr = dpr
          canvas.width = Math.round(w * dpr)
          canvas.height = Math.round(h * dpr)
          entry.ctx = canvas.getContext('2d')
        }
        resize()
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
        if (observer !== null) observer.observe(canvas)
        else window.addEventListener('resize', resize)
        const remove = addRunnerCanvas(entry)
        return () => {
          // Park the position before the canvas goes away, so the replacement
          // draws the same character in the same spot instead of wherever its
          // own mode would otherwise put it.
          if (typeof entry.phase === 'number') hold.current = entry.phase
          remove()
          if (observer !== null) observer.disconnect()
          else window.removeEventListener('resize', resize)
        }
      }, [mode])
      return h('canvas', {
        ref,
        className: 'sr-group-runner',
        'data-sr-runner': mode,
        'aria-hidden': 'true',
      })
    }

    /**
     * The running card's fighting vignette. A 1000x560 virtual stage is cropped
     * to the duel itself (380x152) and scaled into the 140x56 art slot, so the
     * figures stay legible. Colours come from the card's theme tokens; reduced
     * motion draws one impact frame instead of starting the loop.
     * @param canvas - mounted canvas element.
     * @param fixedTime - optional single frame time (previews/tests).
     * @returns cleanup for the animation loop.
     */
    function startFightScene(canvas, fixedTime) {
      const GROUND = 470
      const A_X = 450
      const B_X = 550
      const CROP = { x: 310, y: 340, w: 380, h: 152 }
      const CSS_W = 140
      const CSS_H = 56
      const RAD = Math.PI / 180
      const S = {
        hipH: 56,
        torso: 46,
        neck: 12,
        headR: 11,
        upperArm: 26,
        foreArm: 24,
        thigh: 28,
        shin: 28,
      }
      const GUARD = {
        x: 0, y: 0, lean: 10, head: -4,
        armF: [20, 150], armB: [5, 172],
        legF: [14, 2], legB: [-16, -2],
      }
      const P = over => Object.assign({}, GUARD, over)

      // One full exchange: jab, slip, counter, roundhouse.
      const A_KEYS = [
        { t: 0.00, p: P({}) },
        { t: 0.52, p: P({}) },
        { t: 0.72, p: P({ x: -8, lean: 2, head: -8,
          armF: [30, 128], armB: [0, 168],
          legF: [10, 4], legB: [-20, -6] }) },
        { t: 0.90, p: P({ x: 28, lean: 24, head: 6,
          armF: [88, 90], armB: [16, 152],
          legF: [28, 8], legB: [-24, -12] }) },
        { t: 1.06, p: P({ x: 26, lean: 23, head: 5,
          armF: [86, 94], armB: [16, 152],
          legF: [28, 8], legB: [-24, -12] }) },
        { t: 1.35, p: P({}) },
        { t: 1.58, p: P({ x: -6, lean: -8, head: 18,
          armF: [34, 126], armB: [16, 150],
          legF: [8, 0], legB: [-24, -8] }) },
        { t: 1.85, p: P({ x: -3, lean: -2, head: 8,
          armF: [26, 140], armB: [10, 160],
          legF: [10, 2], legB: [-22, -6] }) },
        { t: 2.15, p: P({}) },
        { t: 2.42, p: P({ x: 6, lean: 0, head: -6,
          armF: [40, 128], armB: [2, 170],
          legF: [40, 14], legB: [-18, -4] }) },
        { t: 2.72, p: P({ x: 40, lean: -16, head: -12,
          armF: [30, 140], armB: [-14, 172],
          legF: [86, 88], legB: [-18, -6] }) },
        { t: 2.88, p: P({ x: 40, lean: -18, head: -12,
          armF: [28, 142], armB: [-16, 174],
          legF: [88, 90], legB: [-18, -6] }) },
        { t: 3.20, p: P({ x: 6, lean: 4, head: -6,
          armF: [26, 146], armB: [-4, 168],
          legF: [34, 12], legB: [-18, -4] }) },
        { t: 3.55, p: P({}) },
        { t: 3.95, p: P({}) },
      ]

      const B_KEYS = [
        { t: 0.00, p: P({}) },
        { t: 0.72, p: P({}) },
        { t: 0.86, p: P({ x: -4, y: 30, lean: -14, head: -16,
          armF: [20, 150], armB: [0, 172],
          legF: [66, -58], legB: [58, -66] }) },
        { t: 1.06, p: P({ x: -4, y: 32, lean: -14, head: -16,
          armF: [20, 150], armB: [0, 172],
          legF: [66, -58], legB: [58, -66] }) },
        { t: 1.28, p: P({ x: 0, lean: 4, head: -8,
          armF: [30, 130], armB: [0, 168],
          legF: [12, 4], legB: [-18, -6] }) },
        { t: 1.45, p: P({ x: 18, lean: 24, head: 6,
          armF: [88, 90], armB: [16, 152],
          legF: [26, 8], legB: [-22, -10] }) },
        { t: 1.62, p: P({ x: 18, lean: 24, head: 6,
          armF: [88, 90], armB: [16, 152],
          legF: [26, 8], legB: [-22, -10] }) },
        { t: 1.92, p: P({}) },
        { t: 2.55, p: P({}) },
        { t: 2.76, p: P({ x: -6, lean: -10, head: -10,
          armF: [24, 144], armB: [6, 162],
          legF: [12, 2], legB: [-24, -8] }) },
        { t: 2.92, p: P({ x: -30, lean: -26, head: -20,
          armF: [10, 150], armB: [-14, 170],
          legF: [6, -4], legB: [-34, -14] }) },
        { t: 3.18, p: P({ x: -20, lean: -14, head: -10,
          armF: [16, 148], armB: [-4, 166],
          legF: [10, 2], legB: [-28, -10] }) },
        { t: 3.55, p: P({}) },
        { t: 3.95, p: P({}) },
      ]

      const PERIOD = 3.95
      const HITS = [
        { t: 1.50, x: 462, y: 372, size: 30 },
        { t: 2.80, x: 548, y: 414, size: 34 },
      ]

      const down = a => [Math.sin(a * RAD), Math.cos(a * RAD)]
      const up = a => [Math.sin(a * RAD), -Math.cos(a * RAD)]
      const lerp = (a, b, u) => a + (b - a) * u
      const blend = (a, b, u) => ({
        x: lerp(a.x, b.x, u),
        y: lerp(a.y, b.y, u),
        lean: lerp(a.lean, b.lean, u),
        head: lerp(a.head, b.head, u),
        armF: [lerp(a.armF[0], b.armF[0], u), lerp(a.armF[1], b.armF[1], u)],
        armB: [lerp(a.armB[0], b.armB[0], u), lerp(a.armB[1], b.armB[1], u)],
        legF: [lerp(a.legF[0], b.legF[0], u), lerp(a.legF[1], b.legF[1], u)],
        legB: [lerp(a.legB[0], b.legB[0], u), lerp(a.legB[1], b.legB[1], u)],
      })
      const sample = (keys, t) => {
        const last = keys.length - 2
        let index = 0
        while (index < last && keys[index + 1].t <= t) index += 1
        const k0 = keys[index]
        const k1 = keys[index + 1]
        let u = (t - k0.t) / (k1.t - k0.t)
        u = u < 0 ? 0 : u > 1 ? 1 : u
        u = u * u * (3 - 2 * u)
        return blend(k0.p, k1.p, u)
      }
      const cyclicAge = (t, t0, period) => {
        let delta = (t - t0) % period
        if (delta < 0) delta += period
        return delta
      }

      let style = null
      try {
        style = getComputedStyle(canvas)
      } catch (error) {
        style = null
      }
      const token = (name, fallback) => {
        const value = style === null ? '' : style.getPropertyValue(name).trim()
        return value === '' ? fallback : value
      }
      const main = token('--dsw-alias-state-success-primary', '#22c55e')
      const muted = token('--dsw-alias-label-secondary', '#9aa7b8')
      const spark = token('--dsw-alias-label-primary', '#eef3fa')
      const withAlpha = (color, alpha) => {
        const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)
        if (match === null) return color
        const raw = match[1].length === 3
          ? match[1].split('').map(ch => ch + ch).join('')
          : match[1]
        const value = parseInt(raw, 16)
        return 'rgba(' + ((value >> 16) & 255) + ',' + ((value >> 8) & 255) + ',' + (value & 255) + ',' + alpha + ')'
      }

      const dpr = Math.min(typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1, 2)
      canvas.width = Math.round(CSS_W * dpr)
      canvas.height = Math.round(CSS_H * dpr)
      const c = canvas.getContext('2d')
      if (c === null) return () => {}
      const scale = CSS_W / CROP.w

      const line = (a, b, color, width) => {
        c.strokeStyle = color
        c.lineWidth = width
        c.beginPath()
        c.moveTo(a.x, a.y)
        c.lineTo(b.x, b.y)
        c.stroke()
      }

      const drawShadow = (x, width) => {
        const gradient = c.createRadialGradient(x, GROUND + 4, 0, x, GROUND + 4, width)
        gradient.addColorStop(0, withAlpha(main, 0.22))
        gradient.addColorStop(1, withAlpha(main, 0))
        c.fillStyle = gradient
        c.beginPath()
        c.ellipse(x, GROUND + 4, width, width * 0.28, 0, 0, Math.PI * 2)
        c.fill()
      }

      const drawFighter = (baseX, facing, pose, color, dim) => {
        c.save()
        c.translate(baseX, GROUND)
        c.scale(facing, 1)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        const hip = { x: pose.x, y: -S.hipH + pose.y }
        const torsoDir = up(pose.lean)
        const neck = {
          x: hip.x + torsoDir[0] * S.torso,
          y: hip.y + torsoDir[1] * S.torso,
        }
        const headDir = up(pose.lean + pose.head)
        const head = {
          x: neck.x + headDir[0] * S.neck,
          y: neck.y + headDir[1] * S.neck,
        }
        const seg = (origin, angle, l1, l2) => {
          const d1 = down(angle[0])
          const d2 = down(angle[1])
          const mid = { x: origin.x + d1[0] * l1, y: origin.y + d1[1] * l1 }
          return { mid, end: { x: mid.x + d2[0] * l2, y: mid.y + d2[1] * l2 } }
        }
        const legB = seg(hip, pose.legB, S.thigh, S.shin)
        const legF = seg(hip, pose.legF, S.thigh, S.shin)
        const armB = seg(neck, pose.armB, S.upperArm, S.foreArm)
        const armF = seg(neck, pose.armF, S.upperArm, S.foreArm)

        c.shadowColor = color
        c.shadowBlur = 6
        line(hip, legB.mid, dim, 8)
        line(legB.mid, legB.end, dim, 8)
        line(neck, armB.mid, dim, 7)
        line(armB.mid, armB.end, dim, 7)

        c.shadowBlur = 12
        line(hip, neck, color, 9)
        line(hip, legF.mid, color, 9)
        line(legF.mid, legF.end, color, 9)

        c.beginPath()
        c.arc(head.x, head.y, S.headR, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
        c.shadowBlur = 0

        c.shadowBlur = 12
        line(neck, armF.mid, color, 8)
        line(armF.mid, armF.end, color, 8)
        c.restore()
      }

      const drawImpact = (x, y, k, size) => {
        const alpha = 1 - k
        const r = size * (0.25 + k * 1.25)
        c.save()
        c.globalAlpha = alpha
        c.lineCap = 'round'
        c.shadowColor = spark
        c.shadowBlur = 16
        c.strokeStyle = spark
        for (let i = 0; i < 11; i += 1) {
          const angle = (i / 11) * Math.PI * 2 + k * 0.7
          const r0 = r * 0.38
          const r1 = r * (0.85 + 0.35 * Math.abs(Math.sin(i * 2.3)))
          c.lineWidth = 3.4 * (1 - k) + 0.6
          c.beginPath()
          c.moveTo(x + Math.cos(angle) * r0, y + Math.sin(angle) * r0)
          c.lineTo(x + Math.cos(angle) * r1, y + Math.sin(angle) * r1)
          c.stroke()
        }
        c.globalAlpha = alpha * 0.55
        c.strokeStyle = withAlpha(main, 0.9)
        c.lineWidth = 2.5 * (1 - k) + 0.5
        c.beginPath()
        c.arc(x, y, r * 0.95, 0, Math.PI * 2)
        c.stroke()
        c.globalAlpha = alpha * 0.9
        c.fillStyle = spark
        c.beginPath()
        c.arc(x, y, size * 0.16 * (1 - k), 0, Math.PI * 2)
        c.fill()
        c.restore()
      }

      const drawScene = t => {
        const poseA = sample(A_KEYS, t)
        const poseB = sample(B_KEYS, t)

        c.save()
        const glow = c.createRadialGradient(500, GROUND, 20, 500, GROUND, 320)
        glow.addColorStop(0, withAlpha(main, 0.1))
        glow.addColorStop(1, withAlpha(main, 0))
        c.fillStyle = glow
        c.beginPath()
        c.ellipse(500, GROUND, 320, 30, 0, 0, Math.PI * 2)
        c.fill()
        c.restore()

        c.save()
        const floor = c.createLinearGradient(240, 0, 760, 0)
        floor.addColorStop(0, withAlpha(main, 0))
        floor.addColorStop(0.18, withAlpha(main, 0.32))
        floor.addColorStop(0.82, withAlpha(main, 0.32))
        floor.addColorStop(1, withAlpha(main, 0))
        c.strokeStyle = floor
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(240, GROUND)
        c.lineTo(760, GROUND)
        c.stroke()
        c.restore()

        drawShadow(A_X + poseA.x * 0.5, 40)
        drawShadow(B_X - poseB.x * 0.5, 40)
        drawFighter(A_X, 1, poseA, main, withAlpha(main, 0.36))
        drawFighter(B_X, -1, poseB, muted, withAlpha(muted, 0.4))

        for (const hit of HITS) {
          const age = cyclicAge(t, hit.t, PERIOD)
          if (age < 0.4) drawImpact(hit.x, hit.y, age / 0.4, hit.size)
        }
      }

      const render = t => {
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.clearRect(0, 0, canvas.width, canvas.height)
        c.setTransform(dpr * scale, 0, 0, dpr * scale, -CROP.x * scale * dpr, -CROP.y * scale * dpr)
        drawScene(t)
      }

      if (typeof fixedTime === 'number') {
        render(fixedTime)
        return () => {}
      }
      if (prefersReducedMotion()) {
        render(1.5)
        return () => {}
      }

      let frame = 0
      let origin = 0
      const tick = now => {
        if (origin === 0) origin = now
        render(((now - origin) / 1000) % PERIOD)
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
      return () => cancelAnimationFrame(frame)
    }

    /** React wrapper around the canvas scene: owns the element and its loop. */
    function FightCanvas() {
      const ref = React.useRef(null)
      React.useEffect(() => {
        const canvas = ref.current
        if (canvas === null) return undefined
        return startFightScene(canvas)
      }, [])
      return h('canvas', {
        ref,
        className: 'sr-filter-art sr-filter-art-canvas',
        'data-sr-art': 'fight',
        'data-sr-canvas': 'fight',
        'aria-hidden': 'true',
      })
    }

    /**
     * One animated vignette for a quick-entry card. The duel is a cropped canvas
     * scene (see `startFightScene`); every other scene is a 108x44 SVG driven by
     * CSS keyframes. Purely decorative, no text and no interaction.
     * @param scene - `fight` / `victory` / `defeat` / `mixed` / `zen`.
     * @returns the illustration element.
     */
    function cardArt(scene) {
      if (scene === 'fight') return h(FightCanvas, { key: 'fight', 'data-sr-art': 'fight' })
      const tone = scene === 'defeat' ? ART_ERROR : (scene === 'zen' ? ART_WARN : ART_SUCCESS)
      const art = [artGround(tone)]
      if (scene === 'victory') {
        art.push(victoryFigure())
        art.push(...victorySparkles())
      } else if (scene === 'defeat') {
        art.push(defeatFigure())
        art.push(defeatDizzy())
      } else if (scene === 'mixed') {
        // Left half celebrates, right half is out cold: the same two poses,
        // each on its own loop so the card never looks frozen.
        art.push(h('g', { key: 'party', transform: 'translate(-24 0)' },
          victoryFigure(),
          ...victorySparkles(),
        ))
        art.push(h('g', { key: 'beaten', transform: 'translate(30 0)' },
          defeatFigure(),
          defeatDizzy(),
        ))
      } else if (scene === 'zen') {
        art.push(h('g', { key: 'breath', className: 'sr-art-halo', stroke: ART_WARN, strokeWidth: 1.3, opacity: 0.4 },
          h('path', { d: 'M46 6Q54 2 62 6' }),
        ))
        art.push(h('g', {
          key: 'sitter',
          className: 'sr-art-breathe',
          stroke: ART_WARN,
          style: { filter: 'drop-shadow(0 0 1.8px ' + ART_WARN + ')' },
        },
          h('circle', { cx: 54, cy: 11, r: 3.3, fill: ART_WARN, stroke: 'none' }),
          h('path', { d: 'M54 14.3V25' }),
          h('path', { d: 'M54 25 42 33' }),
          h('path', { d: 'M54 25 66 33' }),
          h('path', { d: 'M42 33 52 36' }),
          h('path', { d: 'M66 33 56 36' }),
          h('path', { d: 'M54 18 46 25 43 31' }),
          h('path', { d: 'M54 18 62 25 65 31' }),
          h('circle', { cx: 42.5, cy: 31.5, r: 1.3, fill: ART_WARN, stroke: 'none' }),
          h('circle', { cx: 65.5, cy: 31.5, r: 1.3, fill: ART_WARN, stroke: 'none' }),
        ))
      }
      return h('svg', {
        className: 'sr-filter-art',
        viewBox: '0 0 108 44',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        'data-sr-art': scene,
      }, h('g', { transform: 'translate(54 22) scale(1.18) translate(-54 -22)' }, art))
    }

    /**
     * Read the shared context-menu service without assuming how it was bound.
     * The plugin injects `contextMenus`; this guard keeps the rows inert (never
     * throwing) if a host ships without the menu feature.
     * @param ctx - client root context.
     * @returns the `ContextMenus` service, or undefined.
     */
    function contextMenuService(ctx) {
      try {
        if (ctx !== null && typeof ctx === 'object' && typeof ctx.get === 'function') {
          return ctx.get('contextMenus')
        }
        return ctx !== null && typeof ctx === 'object' ? ctx.contextMenus : undefined
      } catch {
        return undefined
      }
    }

    /**
     * Build the main-column page: workspace cards of sessions, with unread marks
     * that live on the host and therefore agree across browsers.
     * @param store - the client ledger mirror.
     * @param ctx - client root context.
     * @param t - namespace-bound translate function.
     * @returns a memoized panel component.
     */
    function makePanel(store, ctx, t) {
      const SessionRadarPanel = React.memo(function SessionRadarPanel(props) {
        const [filter, setFilter] = React.useState(null)
        const { list, model, read, statusMap, workspaces } = useRadarData(store, ctx, props, filter)
        const pinnedIds = React.useMemo(
          () => new Set(isRecord(workspaces) && Array.isArray(workspaces.pinnedSessionIds)
            ? workspaces.pinnedSessionIds.filter(id => typeof id === 'string')
            : []),
          [workspaces],
        )
        const [refreshing, setRefreshing] = React.useState(false)
        const [refreshFailed, setRefreshFailed] = React.useState(false)
        const [expanded, setExpanded] = React.useState({})
        React.useEffect(() => { setExpanded({}) }, [filter])
        const [dragging, setDragging] = React.useState(null)
        const [dropTarget, setDropTarget] = React.useState(null)
        // The ghost is a hand-rolled clone of the grabbed card: HTML5 drag
        // images cannot tilt, follow with lag, or animate out, and their look
        // is owned by the browser. Keeping our own layer means the lift reads
        // the same in every engine. `null` while no drag is in flight.
        const [ghost, setGhost] = React.useState(null)
        const [settling, setSettling] = React.useState(null)
        const ghostTimer = React.useRef(null)
        // Live geometry for the reorder preview. Cards are not a uniform height:
        // an expanded group is hundreds of pixels tall, a collapsed one is ~62.
        // Shifting by "slots times a constant stride" therefore drifts the moment
        // a tall card sits between the source and the target, so the offsets are
        // measured once when the drag starts and reused for every frame of it.
        // transform does not change layout, so that one reading stays valid.
        const listRef = React.useRef(null)
        // Positions captured at the instant of the drop, keyed by group id. The
        // list is re-ordered immediately afterwards; once React has painted the
        // new sequence, each card is offset back to where it used to be and then
        // released, so it slides from its old slot into its new one. This is the
        // FLIP trick: one coordinate system the whole way, which is what stops
        // the double-snap that a pre-computed offset suffered from.
        const flipFrom = React.useRef(null)
        // Handles for the parts of a card header that bound the runner's lane.
        // Declared once here and shared by every card rather than one per row:
        // the lane is a single global measurement, and the runner reads the
        // most recently mounted header, which is the card it is drawing in.
        // One lane slot per card, not one for the whole panel. Workspace names
        // differ in length by hundreds of pixels, so a shared start would run
        // the figure through a long name; the lane belongs to the card.
        const laneRefs = React.useRef(new Map())
        const laneRefFor = id => {
          let slot = laneRefs.current.get(id)
          if (slot === undefined) {
            // A plain mutable box, not a ref: it only has to carry one number
            // across the remount a mode change causes, and it is read during
            // render, which a ref would not survive.
            slot = { laneStart: undefined }
            laneRefs.current.set(id, slot)
          }
          return slot
        }

        const [flip, setFlip] = React.useState(null)
        const [releasing, setReleasing] = React.useState(false)
        const now = Date.now()

        // `dragover` fires continuously while a drag is in flight, and it is the
        // only event that reports coordinates reliably in every browser during
        // HTML5 drag (drag events on the source stop once the drag starts).
        // Following it keeps the ghost glued to the cursor without a rAF loop.
        // FLIP release. `flipFrom` is filled at drop time with the pre-drop
        // position of every card; by the time this effect runs React has already
        // put each card in its new slot, so the difference between the two is
        // exactly how far each one has to travel backwards before it is let go.
        React.useLayoutEffect(() => {
          const from = flipFrom.current
          if (from === null) return
          const list = listRef.current
          if (list === null) {
            flipFrom.current = null
            return
          }
          const deltas = {}
          let any = false
          for (const card of list.querySelectorAll('.sr-group')) {
            const id = card.getAttribute('data-sr-group')
            const before = from.get(id)
            if (before === undefined) continue
            const d = before - card.getBoundingClientRect().top
            if (Math.abs(d) < 0.5) continue
            deltas[id] = d
            any = true
          }
          flipFrom.current = null
          if (!any) return
          // Park the cards where they used to be (no transition yet), then
          // release on the next frame so the browser has a start position to
          // interpolate from. Without the second frame the change is collapsed
          // into one style recalculation and nothing animates.
          setFlip(deltas)
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              setReleasing(true)
              setFlip(null)
              setTimeout(() => setReleasing(false), 300)
            })
          })
        }, [model.groups])

        const ghostActive = ghost !== null
        React.useEffect(() => {
          if (!ghostActive) return undefined
          const follow = event => {
            setGhost(current => current === null
              ? null
              : { ...current, x: event.clientX, y: event.clientY - current.offsetY })
          }
          document.addEventListener('dragover', follow, true)
          return () => document.removeEventListener('dragover', follow, true)
        }, [ghostActive])

        const openRow = row => {
          try {
            store.markRead([{ id: row.id, at: readMarkFor(row, read.outcomes) }])
            ctx.uiWorkspace.openSession(row.id)
          } catch (error) {
            console.warn('[session-radar] failed to open session', row.id, error)
          }
        }

        const markRead = row => {
          try {
            store.markRead([{ id: row.id, at: readMarkFor(row, read.outcomes) }])
          } catch (error) {
            console.warn('[session-radar] failed to mark session read', row.id, error)
          }
        }

        const refresh = () => {
          if (refreshing) return
          setRefreshing(true)
          setRefreshFailed(false)
          const pending = []
          try {
            const sessionRefresh = ctx.sessions.refresh()
            if (sessionRefresh && typeof sessionRefresh.then === 'function') pending.push(sessionRefresh)
          } catch (error) {
            setRefreshFailed(true)
            setRefreshing(false)
            console.warn('[session-radar] session refresh failed', error)
            return
          }
          pending.push(store.refresh())
          Promise.all(pending).then(
            () => setRefreshing(false),
            error => {
              setRefreshing(false)
              setRefreshFailed(true)
              console.warn('[session-radar] refresh failed', error)
            },
          )
        }

        const markAllRead = () => {
          const entries = []
          for (const group of model.groups) {
            for (const row of group.sessions) {
              const subagentCount = runningSubagentCount(list, row.id, statusMap)
              if (isUnreadRow(row, read, statusMap, subagentCount, read.outcomes)) {
                entries.push({ id: row.id, at: readMarkFor(row, read.outcomes) })
              }
            }
          }
          try {
            store.markRead(entries)
          } catch (error) {
            console.warn('[session-radar] failed to mark all read', error)
          }
        }

        /**
         * Open the official session context menu (pin, rename, fork, copy id,
         * archive, plus whatever other plugins contribute such as favorite /
         * move / delete). Our rows reuse the host's contributions verbatim
         * instead of re-implementing any of them.
         * @param event - the trigger event; the row is captured from its target.
         * @param row - session row the menu should act on.
         * @param anchorToButton - anchor under the button, or at the pointer.
         */
        const openRowMenu = (event, row, anchorToButton) => {
          const menus = contextMenuService(ctx)
          if (!menus || typeof menus.open !== 'function') return
          event.preventDefault()
          event.stopPropagation()
          const target = {
            kind: 'session',
            value: { sessionId: row.id, displayTitle: titleOf(row) },
          }
          if (!anchorToButton) {
            menus.open(target, { x: event.clientX, y: event.clientY })
            return
          }
          const active = menus.active && typeof menus.active.getSnapshot === 'function'
            ? menus.active.getSnapshot()
            : null
          if (active !== null && active.kind === 'session'
            && active.value.sessionId === row.id && typeof menus.close === 'function') {
            menus.close()
            return
          }
          const rect = event.currentTarget.getBoundingClientRect()
          menus.open(target, { x: rect.left, y: rect.bottom }, {
            button: 'session-radar:' + row.id,
          })
        }

        const renderRow = (row, rowIndex) => {
          const subagentCount = runningSubagentCount(list, row.id, statusMap)
          const status = statusOf(row, read.outcomes, statusMap, subagentCount)
          const unread = isUnreadRow(row, read, statusMap, subagentCount, read.outcomes)
          const isPinned = pinnedIds.has(row.id)
          const running = status === 'running'
          const pending = status === 'pending'
          const subagent = status === 'subagent'
          const rowClass = ['sr-row']
          if (unread) rowClass.push('is-unread')
          if (running) rowClass.push('is-running')
          if (pending) rowClass.push('is-pending')
          if (subagent) rowClass.push('is-subagent')
          const folder = baseName(row.cwd)
          // status.subagent already says "Subagent running"; the dot uses the
          // same hollow green ring as the shell for this separate state.
          const statusLabel = t('status.' + status)
          const meta = h('span', { className: 'sr-row-meta' },
            h('span', { className: 'sr-row-status is-' + status }, statusLabel),
            folder === '' ? null : h('span', { className: 'sr-row-folder' }, ' · ' + folder),
          )
          const updatedAt = Number(row.updatedAt)
          const timeTitle = Number.isFinite(updatedAt) ? new Date(updatedAt).toLocaleString() : ''
          return h('div', {
            className: rowClass.join(' '),
            key: row.id,
            // Feeds the open animation: each row's delay is its own index times
            // a fixed step, so a twelve-session card unfolds as a sweep rather
            // than popping in as one block.
            style: { '--sr-row-i': String(rowIndex) },
            onContextMenu: event => openRowMenu(event, row, false),
          },
            h('button', {
              type: 'button',
              className: 'sr-row-main',
              'data-sr-open': row.id,
              title: titleOf(row),
              onClick: () => openRow(row),
            },
              // The same drawing as the group header and the sidebar entry,
              // one size down. A subagent run shares the running glyph: the
              // status word underneath already says which of the two it is.
              glyphIcon(subagent ? 'running' : status, 12),
              h('span', { className: 'sr-row-text' },
                h('span', { className: 'sr-row-titleline' },
                  isPinned
                    ? h('span', {
                      className: 'sr-pin',
                      'data-sr-pin': row.id,
                      title: t('row.pinned'),
                      'aria-label': t('row.pinned'),
                    }, pinGlyph())
                    : null,
                  h('span', { className: 'sr-row-title' }, titleOf(row)),
                ),
                meta,
              ),
              unread ? h('span', { className: 'sr-unread-tag' }, t('row.unread')) : null,
              h('span', { className: 'sr-row-time', title: timeTitle },
                formatRelative(updatedAt, now, t)),
            ),
            unread
              ? h('button', {
                type: 'button',
                className: 'sr-row-action',
                'data-sr-mark': row.id,
                'aria-label': t('row.markRead'),
                title: t('row.markRead'),
                onClick: event => {
                  event.stopPropagation()
                  markRead(row)
                },
              }, checkGlyph())
              : null,
            h('button', {
              type: 'button',
              className: 'sr-row-more',
              'data-sr-more': row.id,
              'aria-haspopup': 'menu',
              'aria-label': t('row.more'),
              title: t('row.more'),
              onClick: event => openRowMenu(event, row, true),
            }, moreGlyph()),
          )
        }

        // The dragged card's index, used to turn a drop position into a signed
        // slot count for every other card. Cheap: one indexOf per render, and
        // only while a drag is actually in flight.
        const draggingIndex = dragging === null
          ? -1
          : model.groups.findIndex(item => item.id === dragging)

        const renderGroup = (group, groupIndex) => {
          const open = expanded[group.id] !== undefined ? expanded[group.id] : group.defaultOpen
          // Derived once per card: the whole-glyph tone rule, and the stagger
          // index the style layer feeds to each session row.
          const tone = group.counts.pending > 0
            ? 'pending'
            : (group.counts.failed > 0 ? 'failed' : (group.counts.running + group.counts.subagents > 0 ? 'running' : 'idle'))
          const openIndex = groupIndex
          const onToggle = () => setExpanded(previous => ({ ...previous, [group.id]: !open }))
          const title = group.id === UNGROUPED_ID
            ? t('group.ungrouped')
            : (group.title || baseName(group.path) || group.id)
          const pathLabel = group.path !== '' ? baseName(group.path) : ''
          // A workspace title often IS the folder name; printing both reads as
          // "dsh-explore  dsh-explore". Fall back to the session count instead.
          const meta = pathLabel !== '' && pathLabel !== title
            ? pathLabel
            : String(group.counts.total) + ' ' + t('group.sessions')
          // Workspace-level actions reuse the official target family, so rename,
          // reveal, copy/open path, archive and delete all arrive from the host
          // and the other installed plugins with no local implementation.
          const openWorkspaceMenu = event => {
            event.preventDefault()
            event.stopPropagation()
            const menus = contextMenuService(ctx)
            if (!menus || typeof menus.open !== 'function') return
            const active = menus.active && typeof menus.active.getSnapshot === 'function'
              ? menus.active.getSnapshot()
              : null
            if (active !== null && active.kind === 'workspace'
              && active.value.workspaceId === group.id && typeof menus.close === 'function') {
              menus.close()
              return
            }
            const rect = event.currentTarget.getBoundingClientRect()
            menus.open({
              kind: 'workspace',
              value: { workspaceId: group.id, path: group.path, displayTitle: title },
            }, { x: rect.left, y: rect.bottom }, { button: 'session-radar-workspace:' + group.id })
          }
          const createSessionIn = event => {
            event.preventDefault()
            event.stopPropagation()
            // Create, and nothing else. This used to also force the card open,
            // which meant a click on the + reached two different pieces of
            // state: a button that starts a session should not silently decide
            // whether the list is expanded, and doing both made the fold look
            // like it had reacted to the wrong click.
            const ui = ctx.uiWorkspace
            if (!ui || typeof ui.startSession !== 'function') return
            try {
              ui.startSession(group.id)
            } catch (error) {
              console.warn('[session-radar] failed to start a session', group.id, error)
            }
          }
          const running = group.counts.running > 0
          const pending = group.counts.pending > 0
          const subagents = group.counts.subagents > 0
          const live = running || pending || subagents
          // An unread failure is the loudest state: red thin border wins over
          // any thickening that running/pending/subagents/unread would ask for.
          const alert = group.counts.unreadFailed > 0
          const cardClass = ['sr-group']
          if (alert) cardClass.push('is-alert')
          if (dragging === group.id) cardClass.push('is-dragging')
          // Nothing moves while the pointer is down. The old build previewed the
          // reorder live, which meant the list rearranged itself under a hand
          // that had not let go -- it read as the plugin acting before it had
          // been told to. Dragging now only paints the landing seam; movement
          // happens once, after the drop, from the FLIP offset.
          const delta = flip === null ? 0 : (flip[group.id] || 0)
          if (dropTarget === group.id) cardClass.push('is-drop-target')
          if (settling === group.id) cardClass.push('is-settling')
          if (releasing) cardClass.push('is-releasing')
          // The whole-glyph rule from the status cards, carried over verbatim:
          // a group wears exactly one state, picked by the same priority the
          // sidebar entry uses (pending > running/subagent > unread failure >
          // unread). The glyph is our own, not the shell's StateDot: the same
          // drawings the sidebar entry uses, so a group and the entry above it
          // speak one visual language instead of two.
          const glyphState = pending
            ? 'pending'
            : (running || subagents ? 'running' : (alert ? 'failed' : (group.counts.unread > 0 ? 'unread' : null)))
          const glyph = glyphIcon(glyphState, 14)
          // Was: the official Tag owned the counter pill, whose tones mapped
          // the four states the radar reports, so the local chip styling (and
          // its four colour overrides) is gone. `quiet` is the unread counter,
          // which must stay visually behind the actionable states.
          // A counter pair: the label is quiet, the number carries the tone.
          // Tabular figures line the numbers up down the whole list.
          const chip = (tone, key, label, count) => h('span', {
            className: 'sr-chip',
            'data-tone': tone,
            key,
          },
            h('span', { className: 'sr-chip-n' }, String(count)),
            h('span', { className: 'sr-chip-l' }, label),
          )
          const chipStrip = group.counts.total === 0
            ? null
            : h('span', { className: 'sr-group-chips' },
              // Plain number-over-label pairs instead of the official Tag. A Tag
              // is a rounded badge; four in a row read as a tag cloud and the
              // counts lose their column alignment. These read as data.
              group.counts.running > 0
                ? chip('success', 'running', t('summary.running'), group.counts.running)
                : null,
              group.counts.pending > 0
                ? chip('warning', 'pending', t('summary.pending'), group.counts.pending)
                : null,
              group.counts.failed > 0
                ? chip('danger', 'failed', t('summary.failed'), group.counts.failed)
                : null,
              group.counts.unread > 0
                ? chip('quiet', 'unread', t('summary.unread'), group.counts.unread)
                : null,
            )
          return h('section', {
            className: cardClass.join(' '),
            // The tone drives the left rail and the open-state wash. It is the
            // most urgent state in the group, not the most numerous one.
            'data-tone': tone,
            // This attribute is the single source of truth for both states:
            // every open/closed rule in the stylesheet hangs off it, so a
            // click that flips `expanded` has to reach the DOM through here.
            'data-open': open ? '' : undefined,
            'aria-expanded': open ? 'true' : 'false',
            // A card only reads the shift while a drag is live. Writing the
            // variable unconditionally would leave a stale offset behind after
            // a drop, so it is emitted as 0 and the transition carries it home.
            style: delta === 0 ? undefined : { '--sr-flip': delta + 'px' },
            key: group.id,
            'data-sr-group': group.id,
            onDragOver: event => {
              if (dragging === null || dragging === group.id) return
              event.preventDefault()
              if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
              // The card under the pointer is the whole verdict. Splitting it in
              // halves made the same gesture produce two different orders
              // depending on a few pixels of cursor height, which is precisely
              // the kind of detail a person cannot see and should not have to
              // aim for: land on a card, take that card's slot.
              setDropTarget(current => (current === group.id ? current : group.id))
            },
            onDragLeave: event => {
              // Dragleave also fires when the pointer crosses into a child, so
              // only clear when it truly left the card's box.
              const next = event.relatedTarget
              if (next !== null && next !== undefined
                && typeof event.currentTarget.contains === 'function'
                && event.currentTarget.contains(next)) return
              if (dropTarget === group.id) setDropTarget(null)
            },
            onDrop: event => {
              event.preventDefault()
              const from = (event.dataTransfer && event.dataTransfer.getData('text/plain')) || dragging
              setDragging(null)
              setDropTarget(null)
              setGhost(null)
              if (typeof from !== 'string' || from === '' || from === group.id) return
              const ids = model.groups.map(item => item.id)
              // No `below` verdict: moveGroupId falls back to the direction rule,
              // which lands the dragged card in the target's slot and slides
              // everything between them one step towards the hole it left.
              const next = moveGroupId(ids, from, group.id)
              let changed = next.length !== ids.length
              if (!changed) changed = next.some((id, index) => id !== ids[index])
              if (!changed) return
              // Capture where every card sits right now, commit the new order
              // immediately, and let the layout effect below turn that into a
              // slide. Committing first and animating second is what keeps one
              // coordinate system: there is never a frame where the DOM order
              // and the applied offsets disagree.
              const list = listRef.current
              if (list !== null) {
                const tops = new Map()
                for (const card of list.querySelectorAll('.sr-group')) {
                  tops.set(card.getAttribute('data-sr-group'), card.getBoundingClientRect().top)
                }
                flipFrom.current = tops
              }
              store.markOrder(next)
              setSettling(from)
              if (ghostTimer.current !== null) clearTimeout(ghostTimer.current)
              ghostTimer.current = setTimeout(() => {
                setSettling(null)
                ghostTimer.current = null
              }, 320)
            },
          },
            // Hand-built card. The official DisclosureRow renders its children
            // conditionally, so an opening card cannot animate and every row
            // reads as static. Owning the DOM lets one wrapper carry the
            // height, the stagger and the spring together.
            h('div', { className: 'sr-group-head', 'data-sr-head': group.id },
              // The runner is the header's own background layer. It is the
              // first child so the grip, the title and the chips all paint
              // over it, and it is only mounted for live cards: an idle card
              // pays nothing at all for a feature it would not show.
              live
                ? h(RunnerCanvas, {
                  key: 'runner',
                  mode: pending ? 'gasp' : 'run',
                  laneRef: laneRefFor(group.id),
                })
                : null,
              // The grip leads the card. It is the only way to reorder a group,
              // and a control you have to hunt for on the far edge of a 1600px
              // row may as well not exist. Toning it down rather than hiding it
              // keeps the header quiet without hiding the affordance.
              group.id === UNGROUPED_ID ? null : h('button', {
                type: 'button',
                className: 'sr-group-action is-grip',
                draggable: true,
                'data-sr-grip': group.id,
                'aria-label': t('group.drag'),
                title: t('group.drag'),
                onDragStart: event => {
                  setDragging(group.id)
                  setSettling(null)
                  if (event.dataTransfer) {
                    event.dataTransfer.setData('text/plain', group.id)
                    event.dataTransfer.effectAllowed = 'move'
                    // The browser still draws its own image; hide it so the
                    // only thing following the pointer is our ghost.
                    try {
                      const blank = document.createElement('canvas')
                      blank.width = 1
                      blank.height = 1
                      event.dataTransfer.setDragImage(blank, 0, 0)
                    } catch (error) {
                      console.warn('[session-radar] could not blank the drag image', error)
                    }
                  }
                  // Anchor the ghost to the header the user actually
                  // grabbed, not to the whole expanded card: a 12-session
                  // card would otherwise cover the list it is dropping into.
                  const source = event.currentTarget
                  const card = source === null || source === undefined ? null : source.closest('.sr-group')
                  // The first frame must not use event.clientX/clientY. During
                  // a real HTML5 drag those fields are not required to carry the
                  // pointer: Chromium reports the element origin, so the ghost
                  // was born in the top-left of the viewport and only jumped to
                  // the cursor once the first dragover arrived. The grip is
                  // guaranteed to be under the pointer when the drag starts, so
                  // its geometry is both reliable and already the right answer.
                  const gripRect = source === null || source === undefined
                    ? null
                    : source.getBoundingClientRect()
                  const rect = card === null ? null : card.getBoundingClientRect()
                  // A drag must never be silently inert: if the card cannot
                  // be measured we still show the ghost, using a sane width
                  // instead of returning early and leaving the cursor bare.
                  const width = rect !== null && rect.width > 0 ? rect.width : 220
                  const cardTop = rect === null ? 0 : rect.top
                  const pointerX = gripRect === null ? 0 : gripRect.left + gripRect.width / 2
                  const pointerY = gripRect === null
                    ? cardTop + 30
                    : gripRect.top + gripRect.height / 2
                  // offsetY is the distance from the card's top edge to the
                  // pointer, so every later dragover can pin the ghost to the
                  // same relative spot instead of letting it drift under the
                  // cursor as the list scrolls.
                  const offsetY = Math.max(0, pointerY - cardTop)
                  setGhost({
                    id: group.id,
                    title,
                    width,
                    height: 34,
                    x: pointerX,
                    y: pointerY - offsetY,
                    offsetY,
                    left: rect === null ? 0 : rect.left,
                  })
                },
                onDragEnd: () => {
                  setDragging(null)
                  setDropTarget(null)
                  setGhost(null)
                },
                onClick: event => event.stopPropagation(),
              }, gripGlyph()),
              h('button', {
                type: 'button',
                className: 'sr-group-toggle',
                'aria-expanded': open ? 'true' : 'false',
                onClick: onToggle,
              },
                glyph === null ? null : h('span', { className: 'sr-group-glyph' }, glyph),
                h('span', { className: 'sr-group-name' },
                  h(TextShimmer, { active: running || subagents }, title),
                ),
                h('span', { className: 'sr-group-meta', 'data-sr-meta': group.id }, meta),
                h('span', { className: 'sr-group-chevron', 'aria-hidden': 'true' }),
              ),
              chipStrip,
              group.id === UNGROUPED_ID ? null : h('span', { className: 'sr-group-actions' },

                  h('button', {
                    type: 'button',
                    className: 'sr-group-action',
                    'data-sr-group-new': group.id,
                    'aria-label': t('group.newSession'),
                    title: t('group.newSession'),
                    onClick: createSessionIn,
                  }, plusGlyph()),
                  h('button', {
                    type: 'button',
                    className: 'sr-group-action',
                    'data-sr-group-menu': group.id,
                    'aria-haspopup': 'menu',
                    'aria-label': t('group.more'),
                    title: t('group.more'),
                    onClick: openWorkspaceMenu,
                  }, moreGlyph()),
                ),
            ),
            // A grid wrapper animates 0fr to 1fr. The browser resolves the real
            // height itself, so nothing measures the DOM while the card opens.
            h('div', { className: 'sr-group-shell' },
              h('div', { className: 'sr-group-body' },
                h('div', { className: 'sr-list' }, group.sessions.map(renderRow)),
              ),
            ),
          )
        }

        const scenes = cardScenes(model.counts)
        const loading = !read.loaded && isRecord(list) && list.phase === 'pending' && model.groups.length === 0

        return h('div', { 'data-dsh-session-radar': '' },
          h('style', null, CSS),
          // Refresh failures are announced before the header so they cannot be
          // mistaken for part of the title block, and they push the counters
          // down rather than overlaying them.
          refreshFailed
            ? h('p', { className: 'sr-status is-error', role: 'status' }, t('action.refreshFailed'))
            : null,
          h('header', { className: 'sr-header' },
            h('div', { className: 'sr-heading' },
              h('h1', { className: 'sr-title' }, t('panel.title')),
              h('p', { className: 'sr-subtitle' }, t('panel.subtitle')),
            ),
            h('div', { className: 'sr-actions' },
              h('button', {
                type: 'button',
                className: 'sr-button',
                disabled: refreshing,
                onClick: refresh,
              }, refreshing ? t('action.refreshBusy') : t('action.refresh')),
              model.counts.unread === 0
                ? null
                : h('button', {
                  type: 'button',
                  className: 'sr-button',
                  onClick: markAllRead,
                }, t('action.markAllRead')),
            ),
          ),
          h('div', { className: 'sr-filters' },
            h('button', {
              type: 'button',
              className: 'sr-filter is-running' + (filter === 'running' ? ' is-active' : ''),
              'data-sr-filter': 'running',
              'data-sr-count': String(model.counts.running + model.counts.subagents),
              'data-sr-active': filter === 'running' ? '1' : '0',
              'aria-pressed': filter === 'running' ? 'true' : 'false',
              onClick: () => setFilter(filter === 'running' ? null : 'running'),
            },
              h('span', { className: 'sr-filter-main' },
                h('span', { className: 'sr-filter-head' },
                  glyphIcon('running', 14),
                  h('span', { className: 'sr-filter-label' }, t('filter.running')),
                ),
                h('span', { className: 'sr-filter-count' }, String(model.counts.running + model.counts.subagents)),
                h('span', { className: 'sr-filter-note' }, t('filter.runningNote')),
              ),
              scenes.running === null ? null : cardArt(scenes.running),
            ),
            h('button', {
              type: 'button',
              className: 'sr-filter is-unread' + (filter === 'unread' ? ' is-active' : ''),
              'data-sr-filter': 'unread',
              'data-sr-count': String(model.counts.unread),
              'data-sr-active': filter === 'unread' ? '1' : '0',
              'aria-pressed': filter === 'unread' ? 'true' : 'false',
              onClick: () => setFilter(filter === 'unread' ? null : 'unread'),
            },
              h('span', { className: 'sr-filter-main' },
                h('span', { className: 'sr-filter-head' },
                  glyphIcon('unread', 14),
                  h('span', { className: 'sr-filter-label' }, t('filter.unread')),
                ),
                h('span', { className: 'sr-filter-count' }, String(model.counts.unread)),
                h('span', { className: 'sr-filter-note' }, t('filter.unreadNote')),
              ),
              scenes.unread === null ? null : cardArt(scenes.unread),
            ),
            h('button', {
              type: 'button',
              className: 'sr-filter is-pending' + (filter === 'pending' ? ' is-active' : ''),
              'data-sr-filter': 'pending',
              'data-sr-count': String(model.counts.pending),
              'data-sr-active': filter === 'pending' ? '1' : '0',
              'aria-pressed': filter === 'pending' ? 'true' : 'false',
              onClick: () => setFilter(filter === 'pending' ? null : 'pending'),
            },
              h('span', { className: 'sr-filter-main' },
                h('span', { className: 'sr-filter-head' },
                  glyphIcon('pending', 14),
                  h('span', { className: 'sr-filter-label' }, t('filter.pending')),
                ),
                h('span', { className: 'sr-filter-count' }, String(model.counts.pending)),
                h('span', { className: 'sr-filter-note' }, t('filter.pendingNote')),
              ),
              scenes.pending === null ? null : cardArt(scenes.pending),
            ),
          ),
          filter === null
            ? null
            : h('div', { className: 'sr-filter-bar' },
              h('span', null, t('filter.active') + t('filter.' + filter)),
              h('button', {
                type: 'button',
                className: 'sr-filter-clear',
                onClick: () => setFilter(null),
              }, t('filter.clear')),
            ),
          h('div', { className: 'sr-body', ref: listRef },
            loading
              ? h('p', { className: 'sr-loading' }, t('status.loading'))
              : (model.groups.length === 0
                ? h('p', { className: 'sr-empty' }, filter === null ? t('empty.sessions') : t('empty.filtered'))
                : model.groups.map(renderGroup)),
          ),
          // The hand-rolled drag ghost. It sits last so it paints above the
          // list without needing a portal, and `pointer-events: none` keeps it
          // from stealing the drop events the cards are waiting for.
          ghost === null
            ? null
            : h('div', {
              className: 'sr-ghost',
              'data-sr-ghost': ghost.id,
              'aria-hidden': 'true',
              style: {
                width: ghost.width + 'px',
                transform: 'translate3d(' + ghost.x + 'px,' + ghost.y + 'px,0) rotate(-1.4deg)',
              },
            },
              h('span', { className: 'sr-ghost-grip' }, gripGlyph()),
              h('span', { className: 'sr-ghost-title' }, ghost.title),
            ),
        )
      })
      return SessionRadarPanel
    }

    return {
      inject: ['slots', 'sessions', 'workspaces', 'locale', 'uiWorkspace', 'layout', 'contextMenus'],
      /**
       * Mount the browser half: dictionaries, the host-ledger mirror (polling
       * and optimistic read marks), the auto-read watcher and both seats.
       * Registration failures are logged, never thrown — a broken seat must not
       * take the whole GUI boot down.
       * @param ctx - client root context.
       */
      apply(ctx) {
        const t = ctx.locale.bind(NS)

        ctx.effect(() => {
          const offs = []
          const release = () => {
            for (const off of offs.splice(0)) {
              try {
                off()
              } catch (error) {
                console.warn('[session-radar] failed to release dictionaries', error)
              }
            }
          }
          try {
            offs.push(ctx.locale.register(NS, 'zh', ZH))
            offs.push(ctx.locale.register(NS, 'en', EN))
          } catch (error) {
            console.warn('[session-radar] dictionary registration failed', error)
          }
          return release
        }, 'session-radar: dictionaries')

        const store = createRadarState({})

        ctx.effect(() => {
          void store.refresh()

          const tick = () => {
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
            void store.refresh()
          }
          const timer = setInterval(tick, store.refreshInterval)
          if (timer !== null && typeof timer.unref === 'function') timer.unref()

          let onVisibility = null
          if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            onVisibility = () => {
              if (document.visibilityState === 'visible') void store.refresh()
            }
            document.addEventListener('visibilitychange', onVisibility)
          }

          return () => {
            if (timer !== null) clearInterval(timer)
            if (onVisibility !== null) document.removeEventListener('visibilitychange', onVisibility)
            store.dispose()
          }
        }, 'session-radar: state')

        const mainVisible = () => {
          try {
            return ctx.layout.panelInfo.getSnapshot().activePanelId === null
          } catch {
            return false
          }
        }

        const syncOpenSession = () => {
          try {
            const view = store.getSnapshot()
            if (!view.loaded) return
            if (!mainVisible()) return
            const snapshot = ctx.sessions.list.getSnapshot()
            if (!snapshot || !snapshot.byId) return
            const id = mainViewSessionId(snapshot.byId)
            if (id === undefined) return
            const row = snapshot.byId[id]
            if (!row || row.running === true) return
            if (!isUnreadRow(row, view, undefined, undefined, view.outcomes)) return
            store.markRead([{ id, at: readMarkFor(row, view.outcomes) }])
          } catch (error) {
            console.warn('[session-radar] read sync failed', error)
          }
        }

        ctx.effect(() => {
          const offs = []
          try {
            offs.push(ctx.sessions.list.subscribe(syncOpenSession))
            offs.push(ctx.layout.panelInfo.subscribe(syncOpenSession))
            offs.push(store.subscribe(syncOpenSession))
            syncOpenSession()
          } catch (error) {
            console.warn('[session-radar] read sync wiring failed', error)
          }
          return () => {
            for (const off of offs.splice(0)) {
              try {
                off()
              } catch (error) {
                console.warn('[session-radar] failed to release read sync', error)
              }
            }
          }
        }, 'session-radar: read sync')

        // The row label is resolved lazily by the shell; reporting the model's
        // menu status here and bumping the dictionary revision makes the shell
        // re-resolve it without re-registering the slot.
        let currentMenuStatus = 'idle'
        let bumpSeq = 0
        const bumpLabel = () => {
          bumpSeq += 1
          const namespace = 'session-radar-menu-' + bumpSeq
          try {
            const off = ctx.locale.register(namespace, 'en', { v: String(bumpSeq) })
            if (typeof off === 'function') off()
          } catch (error) {
            console.warn('[session-radar] failed to refresh the sidebar label', error)
          }
        }
        const onMenuStatus = status => {
          if (status === currentMenuStatus) return
          currentMenuStatus = status
          bumpLabel()
        }

        const Icon = makeIcon(store, ctx, onMenuStatus)
        const Panel = makePanel(store, ctx, t)

        ctx.effect(() => {
          const disposers = []
          const safeInject = (slotName, callback) => {
            try {
              const dispose = ctx.slots.inject(slotName, () => {
                try {
                  return callback()
                } catch (error) {
                  console.warn('[session-radar] slot registration failed', slotName, error)
                  return () => {}
                }
              })
              if (typeof dispose === 'function') disposers.push(dispose)
            } catch (error) {
              console.warn('[session-radar] slot injection failed', slotName, error)
            }
          }

          safeInject('sidebar.panellist', () => ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: PANEL_ORDER,
            label: () => menuLabelText(currentMenuStatus, t),
          }, Icon))

          safeInject('main', () => ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
          }, Panel))

          return () => {
            for (const dispose of disposers.splice(0)) {
              try {
                dispose()
              } catch (error) {
                console.warn('[session-radar] failed to release slot', error)
              }
            }
          }
        }, 'session-radar: panels')
      },
      __test: {
        PANEL_ID,
        PANEL_ORDER,
        STATE_URL,
        READ_URL,
        ORDER_URL,
        UNGROUPED_ID,
        dictionaries: { zh: ZH, en: EN },
        sanitizeView,
        mergeRead,
        statusOf,
        statusOfOutcome,
        isUnreadRow,
        runningSubagentCount,
        isTopLevelEntry,
        groupSessions,
        groupCounts,
        moveGroupId,
        sanitizeOrder,
        orderSessions,
        orderGroups,
        buildViewModel,
        badgeTone,
        menuStatusOf,
        menuLabelText,
        cardScenes,
        cardArt,
        formatRelative,
        baseName,
        createRadarState,
        mainViewSessionId,
        runnerPose,
      },
    }
  },
})