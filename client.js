window.__ModuleLoader__.load({
  id: '@you-renjun/dsh-session-radar',
  factory(require) {
    const React = require('react')
    const h = React.createElement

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
    function isUnreadRow(row, readState, statusMap, subagentCount) {
      if (!isRecord(row)) return false
      if (runningOf(row, statusMap) || pendingOf(row, statusMap)) return false
      if (subagentCountOf(row, subagentCount) > 0) return false
      if (!isRecord(readState) || readState.loaded !== true) return false
      const updatedAt = Number(row.updatedAt)
      if (!Number.isFinite(updatedAt)) return false
      const id = typeof row.id === 'string' ? row.id : ''
      const marked = id !== '' && isRecord(readState.read) ? Number(readState.read[id] ?? 0) : 0
      const baseline = Number(readState.baseline)
      return updatedAt > Math.max(Number.isFinite(marked) ? marked : 0, Number.isFinite(baseline) ? baseline : 0)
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
      return isUnreadRow(row, readState, statusMap, subagentCounts) ? 3 : 4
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
        const unread = isUnreadRow(row, readState, statusMap, subagentCounts)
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
    function moveGroupId(ids, fromId, toId) {
      const list = (Array.isArray(ids) ? ids : []).filter(id => typeof id === 'string')
      const from = list.indexOf(fromId)
      const to = list.indexOf(toId)
      if (from === -1 || to === -1 || from === to) return list.slice()
      const next = list.slice()
      next.splice(from, 1)
      const target = next.indexOf(toId)
      if (from < to) next.splice(target + 1, 0, fromId)
      else next.splice(target, 0, fromId)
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
        return isUnreadRow(row, view, statusMap, subagentCounts)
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
      const raw = now - ts
      const elapsed = Number.isFinite(raw) ? Math.max(0, raw) : 0
      const minute = 60 * 1000
      const hour = 60 * minute
      const day = 24 * hour
      if (elapsed < minute) return t('time.justNow')
      if (elapsed < hour) return t('time.minutes', { n: Math.floor(elapsed / minute) })
      if (elapsed < day) return t('time.hours', { n: Math.floor(elapsed / hour) })
      if (elapsed < 7 * day) return t('time.days', { n: Math.floor(elapsed / day) })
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
[data-dsh-session-radar] .sr-header {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 12px;
  padding: 14px 14px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
[data-dsh-session-radar] .sr-heading {
  flex: 1 1 140px;
  min-width: 0;
}
[data-dsh-session-radar] .sr-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
[data-dsh-session-radar] .sr-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.35;
  color: var(--dsw-alias-label-secondary);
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
[data-dsh-session-radar] .sr-status {
  flex: 1 0 100%;
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
[data-dsh-session-radar] .sr-status.is-error {
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}
[data-dsh-session-radar] .sr-filters {
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 14px;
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
[data-dsh-session-radar] .sr-card {
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  overflow: hidden;
  isolation: isolate;
  border: 1px solid var(--dsw-alias-border-l1);
  border-width: 1px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
}
[data-dsh-session-radar] .sr-card[data-tone='running'] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, var(--dsw-alias-border-l1));
}
[data-dsh-session-radar] .sr-card[data-tone='pending'] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l1));
}
[data-dsh-session-radar] .sr-card[data-tone='subagent'] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, var(--dsw-alias-border-l1));
}
[data-dsh-session-radar] .sr-card.is-thick {
  border-width: 2px;
}
[data-dsh-session-radar] .sr-card.is-alert {
  border-color: var(--dsw-alias-state-error-primary);
  border-width: 1px;
}
[data-dsh-session-radar] .sr-card.is-dragging {
  opacity: 0.5;
}
[data-dsh-session-radar] .sr-card.is-drop-target {
  outline: 2px dashed var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
[data-dsh-session-radar] .sr-waves {
  position: absolute;
  bottom: 0;
  left: 0;
  z-index: 0;
  width: 200%;
  height: 56px;
  pointer-events: none;
  /* Fade the crest into the card so the bed never reads as a solid block. */
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 38%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 38%);
  animation: dsh-session-radar-waves 18s linear infinite;
}
[data-dsh-session-radar] .sr-wave {
  fill: var(--dsw-alias-brand-primary);
}
[data-dsh-session-radar] .sr-wave-back {
  fill-opacity: 0.05;
}
[data-dsh-session-radar] .sr-wave-front {
  fill-opacity: 0.09;
}
[data-dsh-session-radar] .sr-card[data-tone='running'] .sr-wave {
  fill: var(--dsw-alias-state-success-primary);
}
[data-dsh-session-radar] .sr-card[data-tone='pending'] .sr-wave {
  fill: var(--dsw-alias-state-warn-primary);
}
[data-dsh-session-radar] .sr-card[data-tone='subagent'] .sr-wave {
  fill: var(--dsw-alias-state-success-primary);
}
[data-dsh-session-radar] .sr-card[data-tone='running'] .sr-wave-back {
  fill-opacity: 0.07;
}
[data-dsh-session-radar] .sr-card[data-tone='running'] .sr-wave-front {
  fill-opacity: 0.12;
}
[data-dsh-session-radar] .sr-card[data-tone='pending'] .sr-wave-back {
  fill-opacity: 0.06;
}
[data-dsh-session-radar] .sr-card[data-tone='pending'] .sr-wave-front {
  fill-opacity: 0.11;
}
[data-dsh-session-radar] .sr-card[data-tone='running'] .sr-waves {
  animation-duration: 9s;
}
[data-dsh-session-radar] .sr-card[data-tone='pending'] .sr-waves {
  animation-duration: 13s;
}
[data-dsh-session-radar] .sr-card[data-tone='subagent'] .sr-waves {
  animation-duration: 11s;
}
[data-dsh-session-radar] .sr-card[data-tone='subagent'] .sr-wave-back {
  fill-opacity: 0.14;
}
[data-dsh-session-radar] .sr-card[data-tone='subagent'] .sr-wave-front {
  fill-opacity: 0.22;
}
@keyframes dsh-session-radar-waves {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}
[data-dsh-session-radar] .sr-card-bar {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
}
[data-dsh-session-radar] .sr-grip {
  display: inline-flex;
  flex: none;
  align-self: stretch;
  align-items: center;
  justify-content: center;
  width: 22px;
  padding: 0 2px 0 8px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: grab;
  opacity: 0.65;
}
[data-dsh-session-radar] .sr-grip:hover,
[data-dsh-session-radar] .sr-grip:focus-visible {
  color: var(--dsw-alias-label-primary);
  opacity: 1;
}
[data-dsh-session-radar] .sr-grip:active {
  cursor: grabbing;
}
[data-dsh-session-radar] .sr-grip:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
[data-dsh-session-radar] .sr-card-actions {
  display: flex;
  flex: none;
  gap: 2px;
  padding-right: 6px;
}
[data-dsh-session-radar] .sr-card-action {
  display: inline-flex;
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
[data-dsh-session-radar] .sr-card:hover .sr-card-action,
[data-dsh-session-radar] .sr-card-action:focus-visible {
  opacity: 1;
}
[data-dsh-session-radar] .sr-card-action:hover {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
  color: var(--dsw-alias-brand-primary);
}
[data-dsh-session-radar] .sr-card-action:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}
@media (hover: none) {
  [data-dsh-session-radar] .sr-card-action {
    opacity: 1;
  }
}
[data-dsh-session-radar] .sr-card-head {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 10px 12px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
[data-dsh-session-radar] .sr-card-head:hover {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent);
}
[data-dsh-session-radar] .sr-card-head:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
[data-dsh-session-radar] .sr-caret {
  flex: none;
  width: 10px;
  font-size: 10px;
  color: var(--dsw-alias-label-secondary);
}
[data-dsh-session-radar] .sr-card-title {
  min-width: 0;
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-card-meta {
  min-width: 0;
  overflow: hidden;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-chips {
  display: flex;
  flex: none;
  gap: 4px;
  margin-left: auto;
}
[data-dsh-session-radar] .sr-chip {
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-chip.is-running {
  color: var(--dsw-alias-state-success-primary);
}
[data-dsh-session-radar] .sr-chip.is-failed {
  color: var(--dsw-alias-state-error-primary);
}
[data-dsh-session-radar] .sr-chip.is-pending {
  color: var(--dsw-alias-state-warn-primary);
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
[data-dsh-session-radar] .sr-dot {
  position: relative;
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
}
[data-dsh-session-radar] .sr-dot.is-running {
  background: var(--dsw-alias-state-success-primary);
  animation: dsh-session-radar-pulse 1.6s ease-in-out infinite;
}
[data-dsh-session-radar] .sr-dot.is-subagent {
  border: 2px solid var(--dsw-alias-state-success-primary);
  background: transparent;
  animation-duration: 2.4s;
}
[data-dsh-session-radar] .sr-dot.is-running::after {
  content: '';
  position: absolute;
  inset: -3px;
  border: 1px solid var(--dsw-alias-state-success-primary);
  border-radius: 50%;
  animation: dsh-session-radar-ring 1.8s ease-out infinite;
}
[data-dsh-session-radar] .sr-dot.is-pending {
  background: var(--dsw-alias-state-warn-primary);
}
[data-dsh-session-radar] .sr-dot.is-pending::after {
  content: '';
  position: absolute;
  inset: -3px;
  border: 1px solid var(--dsw-alias-state-warn-primary);
  border-radius: 50%;
  animation: dsh-session-radar-ring 2.6s ease-out infinite;
}
@keyframes dsh-session-radar-ring {
  0% {
    opacity: 0.7;
    transform: scale(0.6);
  }
  100% {
    opacity: 0;
    transform: scale(1.6);
  }
}
[data-dsh-session-radar] .sr-dot.is-done {
  background: var(--dsw-alias-state-success-primary);
}
[data-dsh-session-radar] .sr-dot.is-failed {
  background: var(--dsw-alias-state-error-primary);
}
[data-dsh-session-radar] .sr-dot.is-ended,
[data-dsh-session-radar] .sr-dot.is-unknown {
  background: var(--dsw-alias-state-idle-primary);
}
@keyframes dsh-session-radar-pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.8);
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
  [data-dsh-session-radar] .sr-dot.is-running {
    animation: none;
  }
  [data-dsh-session-radar] .sr-dot.is-subagent {
  border: 2px solid var(--dsw-alias-state-success-primary);
  background: transparent;
  animation-duration: 2.4s;
}
[data-dsh-session-radar] .sr-dot.is-running::after {
    animation: none;
  }
  [data-dsh-session-radar] .sr-dot.is-pending {
    animation: none;
  }
  [data-dsh-session-radar] .sr-dot.is-pending::after {
    animation: none;
  }
  [data-dsh-session-radar] .sr-waves {
    animation: none;
  }
  [data-dsh-session-radar] .sr-filter-art * {
    animation: none !important;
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
        width: 14,
        height: 14,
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
        width: 13,
        height: 13,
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
     * Decorative wave bed inside a live card. Purely visual: hidden from the
     * accessibility tree, unclickable, and painted under the card's content.
     * The viewBox spans two 1200-unit periods so a -50% translate scrolls
     * seamlessly; the second half is an exact translation of the first.
     * @returns the wave svg element.
     */
    function waveLayer() {
      return h('svg', {
        className: 'sr-waves',
        viewBox: '0 0 2400 120',
        preserveAspectRatio: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', {
          className: 'sr-wave sr-wave-back',
          d: 'M0 72 C150 40 300 104 450 72 S750 40 900 72 S1050 104 1200 72 C1350 40 1500 104 1650 72 S1950 40 2100 72 S2250 104 2400 72 V120 H0 Z',
        }),
        h('path', {
          className: 'sr-wave sr-wave-front',
          d: 'M0 84 C150 52 300 116 450 84 S750 52 900 84 S1050 116 1200 84 C1350 52 1500 116 1650 84 S1950 52 2100 84 S2250 116 2400 84 V120 H0 Z',
        }),
      )
    }

    /** Status colors shared by the sidebar glyphs. */
    const GLYPH_SUCCESS = 'var(--dsw-alias-state-success-primary)'
    const GLYPH_WARN = 'var(--dsw-alias-state-warn-primary)'
    const GLYPH_ERROR = 'var(--dsw-alias-state-error-primary)'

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
      } else if (status === 'unread') {
        glyph.push(h('circle', {
          key: 'ring', cx: 8, cy: 8, r: 5.6, stroke: GLYPH_SUCCESS, strokeWidth: 1.5,
        }))
        glyph.push(h('path', {
          key: 'check', d: 'M5.6 8.2 7.4 10 10.4 6.4', stroke: GLYPH_SUCCESS, strokeWidth: 1.7,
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
        const now = Date.now()

        const openRow = row => {
          try {
            store.markRead([{ id: row.id, at: row.updatedAt }])
            ctx.uiWorkspace.openSession(row.id)
          } catch (error) {
            console.warn('[session-radar] failed to open session', row.id, error)
          }
        }

        const markRead = row => {
          try {
            store.markRead([{ id: row.id, at: row.updatedAt }])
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
              if (isUnreadRow(row, read, statusMap, subagentCount)) {
                entries.push({ id: row.id, at: row.updatedAt })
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

        const renderRow = row => {
          const subagentCount = runningSubagentCount(list, row.id, statusMap)
          const status = statusOf(row, read.outcomes, statusMap, subagentCount)
          const unread = isUnreadRow(row, read, statusMap, subagentCount)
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
          const dotClass = subagent
            ? ['sr-dot', 'is-running', 'is-subagent']
            : ['sr-dot', 'is-' + status]
          const meta = h('span', { className: 'sr-row-meta' },
            h('span', { className: 'sr-row-status is-' + status }, statusLabel),
            folder === '' ? null : h('span', { className: 'sr-row-folder' }, ' · ' + folder),
          )
          const updatedAt = Number(row.updatedAt)
          const timeTitle = Number.isFinite(updatedAt) ? new Date(updatedAt).toLocaleString() : ''
          return h('div', {
            className: rowClass.join(' '),
            key: row.id,
            onContextMenu: event => openRowMenu(event, row, false),
          },
            h('button', {
              type: 'button',
              className: 'sr-row-main',
              'data-sr-open': row.id,
              title: titleOf(row),
              onClick: () => openRow(row),
            },
              h('span', {
                className: dotClass.join(' '),
                'aria-hidden': 'true',
              }),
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

        const renderGroup = group => {
          const open = expanded[group.id] !== undefined ? expanded[group.id] : group.defaultOpen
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
            setExpanded(previous => ({ ...previous, [group.id]: true }))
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
          const thick = !alert && (running || pending || subagents || group.counts.unread > 0)
          const cardClass = ['sr-card']
          if (live) cardClass.push('is-live')
          if (alert) cardClass.push('is-alert')
          else if (thick) cardClass.push('is-thick')
          if (dragging === group.id) cardClass.push('is-dragging')
          if (dropTarget === group.id) cardClass.push('is-drop-target')
          return h('section', {
            className: cardClass.join(' '),
            // Both states are "live"; running owns the border when mixed.
            'data-tone': running ? 'running' : (pending ? 'pending' : (subagents ? 'subagent' : undefined)),
            key: group.id,
            'data-sr-group': group.id,
            onDragOver: event => {
              if (dragging === null || dragging === group.id) return
              event.preventDefault()
              if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
              setDropTarget(group.id)
            },
            onDragLeave: () => {
              if (dropTarget === group.id) setDropTarget(null)
            },
            onDrop: event => {
              event.preventDefault()
              const from = (event.dataTransfer && event.dataTransfer.getData('text/plain')) || dragging
              setDragging(null)
              setDropTarget(null)
              if (typeof from !== 'string' || from === '' || from === group.id) return
              const ids = model.groups.map(item => item.id)
              const next = moveGroupId(ids, from, group.id)
              let changed = next.length !== ids.length
              if (!changed) changed = next.some((id, index) => id !== ids[index])
              if (changed) store.markOrder(next)
            },
          },
            // Atmosphere only for live, open cards: a read or failed-only group
            // (and any collapsed card) carries no wave node at all.
            open && live ? waveLayer() : null,
            h('div', {
              className: 'sr-card-bar',
              onContextMenu: group.id === UNGROUPED_ID ? undefined : openWorkspaceMenu,
            },
              h('button', {
                type: 'button',
                className: 'sr-grip',
                draggable: true,
                'data-sr-grip': group.id,
                'aria-label': t('group.drag'),
                title: t('group.drag'),
                onDragStart: event => {
                  setDragging(group.id)
                  if (event.dataTransfer) {
                    event.dataTransfer.setData('text/plain', group.id)
                    event.dataTransfer.effectAllowed = 'move'
                  }
                },
                onDragEnd: () => {
                  setDragging(null)
                  setDropTarget(null)
                },
                // The grip is its own button, never inside the head; the stop
                // is defensive so a click can only ever start a drag.
                onClick: event => event.stopPropagation(),
              }, gripGlyph()),
              h('button', {
                type: 'button',
                className: 'sr-card-head',
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => setExpanded(previous => ({ ...previous, [group.id]: !open })),
              },
              h('span', { className: 'sr-caret', 'aria-hidden': 'true' }, open ? '▾' : '▸'),
              h('span', { className: 'sr-card-title' }, title),
              h('span', { className: 'sr-card-meta' }, meta),
              h('span', { className: 'sr-chips' },
                group.counts.running > 0
                  ? h('span', { className: 'sr-chip is-running' },
                    t('summary.running') + ' ' + group.counts.running)
                  : null,
                group.counts.pending > 0
                  ? h('span', { className: 'sr-chip is-pending' },
                    t('summary.pending') + ' ' + group.counts.pending)
                  : null,
                group.counts.unread > 0
                  ? h('span', { className: 'sr-chip' },
                    t('summary.unread') + ' ' + group.counts.unread)
                  : null,
                group.counts.failed > 0
                  ? h('span', { className: 'sr-chip is-failed' },
                    t('summary.failed') + ' ' + group.counts.failed)
                  : null,
              ),
              ),
              group.id === UNGROUPED_ID
                ? null
                : h('span', { className: 'sr-card-actions' },
                  h('button', {
                    type: 'button',
                    className: 'sr-card-action',
                    'data-sr-group-new': group.id,
                    'aria-label': t('group.newSession'),
                    title: t('group.newSession'),
                    onClick: createSessionIn,
                  }, plusGlyph()),
                  h('button', {
                    type: 'button',
                    className: 'sr-card-action',
                    'data-sr-group-menu': group.id,
                    'aria-haspopup': 'menu',
                    'aria-label': t('group.more'),
                    title: t('group.more'),
                    onClick: openWorkspaceMenu,
                  }, moreGlyph()),
                ),
            ),
            open ? h('div', { className: 'sr-list' }, group.sessions.map(renderRow)) : null,
          )
        }

        const scenes = cardScenes(model.counts)
        const loading = !read.loaded && isRecord(list) && list.phase === 'pending' && model.groups.length === 0

        return h('div', { 'data-dsh-session-radar': '' },
          h('style', null, CSS),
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
            refreshFailed
              ? h('p', { className: 'sr-status is-error', role: 'status' }, t('action.refreshFailed'))
              : null,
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
                  h('span', { className: 'sr-dot is-running', 'aria-hidden': 'true' }),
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
                  h('span', { className: 'sr-dot is-done', 'aria-hidden': 'true' }),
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
                  h('span', { className: 'sr-dot is-pending', 'aria-hidden': 'true' }),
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
          h('div', { className: 'sr-body' },
            loading
              ? h('p', { className: 'sr-loading' }, t('status.loading'))
              : (model.groups.length === 0
                ? h('p', { className: 'sr-empty' }, filter === null ? t('empty.sessions') : t('empty.filtered'))
                : model.groups.map(renderGroup)),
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
            if (!isUnreadRow(row, view)) return
            store.markRead([{ id, at: row.updatedAt }])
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
      },
    }
  },
})