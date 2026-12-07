/**
 * State, sanitize, grouping, ordering, the view model and locale dictionaries.
 *
 * Chunk `client.state.js`. Pure logic with no React and no DOM: the ledger
 * state machine, the sanitize gates, workspace grouping, ordering, the view
 * model builder and the two dictionaries. Everything here is exported for
 * the panel chunk and mirrored in `__test` for the node test runner.
 */
window.__ModuleLoader__.load({
  id: '@you-renjun/dsh-session-radar',
  chunk: 'client.state.js',
  factory() {
    // The loader calls chunk factories with its own require; the entry owns
    // the shared environment and publishes it before loading chunks.
    const env = window.__DSH_RADAR_ENV__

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
      'action.close': '关闭会话雷达',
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
      'launcher.more': '还有 {n} 个',
      'launcher.subagents': '个子代理',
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
      'action.close': 'Close session radar',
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
      'launcher.more': '{n} more',
      'launcher.subagents': 'subagents',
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
     * The sessions any surface may show, in catalog order.
     *
     * One definition, used by the panel AND by the notification deck. The
     * rules lived in two places once and drifted: the deck listed 57 cards
     * while the panel said "unread 0", because only the panel dropped subagent
     * children and archived sessions. Any new surface that lists sessions must
     * come through here rather than iterating `list.ids` itself.
     *
     * Rules:
     *   - top level only (`origin !== 'subagent'`, not `blank`): a child is
     *     part of its parent's work, not a session the reader can answer
     *   - archived sessions are out of the working set
     *   - first occurrence of an id wins, so a duplicated id cannot double-count
     * @param listSnapshot - `ctx.sessions.list` snapshot.
     * @param workspaces - the workspaces list snapshot, for archived ids.
     * @returns the eligible rows in catalog order.
     */
    function catalogRows(listSnapshot, workspaces) {
      const list = asListSnapshot(listSnapshot)
      const archived = isRecord(workspaces) && Array.isArray(workspaces.archivedSessionIds)
        ? workspaces.archivedSessionIds
        : []
      const gone = new Set(archived.filter(id => typeof id === 'string'))
      const rows = []
      const seen = new Set()
      for (const row of sessionRows(list)) {
        if (!isTopLevelEntry(row)) continue
        const id = typeof row.id === 'string' ? row.id : ''
        if (id === '' || seen.has(id) || gone.has(id)) continue
        seen.add(id)
        rows.push(row)
      }
      return rows
    }

    /**
     * What a session "wants" from the reader, as the notification deck ranks it.
     *
     * Deliberately a mapping over `statusOf` rather than a second opinion: the
     * panel and the deck must never disagree about a session, so both derive
     * from the same status and only the projection differs. The one intended
     * difference is documented here instead of hiding in two components:
     *
     *   status 'subagent' -> 'running'   the parent's turn is over but its
     *                                    children are still working, and the
     *                                    prompt to go look is the same one
     *   status 'pending'  -> 'pending'   waiting on you wins over everything
     *   unread            -> 'unread'    finished and nobody has looked yet
     *
     * @param status - result of `statusOf`.
     * @param unread - result of `isUnreadRow`.
     * @returns `pending` / `running` / `unread` / null when there is nothing
     *   to report.
     */
    function notifyKind(status, unread) {
      if (status === 'pending') return 'pending'
      if (status === 'running' || status === 'subagent') return 'running'
      if (unread === true) return 'unread'
      return null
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
      // The panel and the notification deck share this selection; see the
      // rules on catalogRows.
      const rows = catalogRows(list, workspaces)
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
      const { unit, n } = env.relativeTime(ts, now)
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

    return {
      PANEL_ID, PANEL_ORDER, NS, STATE_URL, READ_URL, ORDER_URL,
      UNGROUPED_ID, UNGROUPED_TITLE, REFRESH_INTERVAL_MS, READ_FLUSH_DELAY_MS,
      OUTCOME_KINDS, OUTCOME_KIND_SET, VISIBLE_PENDING_KINDS, ROW_FILTERS, MENU_STATUSES,
      ZH, EN,
      isPositiveTime, asListSnapshot, isRecord, isSafeSessionId, isSafeOrderId,
      sanitizeOrder, readEntry, sanitizeView, mergeRead, sameMap, sameOutcomes,
      sameOrder, sameView, createRadarState, normalizeReadState,
      statusOfOutcome, runningOf, pendingOf, runningSubagentCount,
      subagentCountOf, statusOf, isUnreadRow, readMarkFor, isTopLevelEntry,
      sessionRows, byUpdatedDesc, latestUpdatedAt, groupSessions, rankOf,
      orderSessions, groupCounts, orderGroups, moveGroupId, sanitizeFilter,
      buildViewModel, badgeTone, menuStatusOf, menuLabelText,
      catalogRows, notifyKind,
      prefersReducedMotion, pad2, formatDate, formatRelative,
      mainViewSessionId, baseName, titleOf,
    }
  },
})
