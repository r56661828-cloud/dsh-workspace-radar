/**
 * Session radar — client entry.
 *
 * The browser half is split across package-local chunks, all plain
 * JavaScript with no build step. DSH's client module system serves any
 * `client.<name>.js` beside this entry through an on-demand, revisioned
 * route and lets a factory pull it with `require.async('./client.<name>.js')`;
 * each chunk registers itself into the same module table with a `chunk`
 * field and returns its exports from the factory.
 *
 * The entry factory MUST stay synchronous — the module system uses a
 * factory's return value as the module exports with no await, so an async
 * factory would leave a Promise where the plugin surface belongs (the
 * same contract `dsh-client-ui-sidebar-terminal` follows with its
 * `client.terminal.js` chunk). The four logic chunks (state/css/glyphs/
 * runner) load inside `apply`, which may await.
 *
 * The panel layer is inlined into this entry instead of being a chunk:
 * the host's chunk route caches served bytes per rev, and the rev only
 * recomputes on a loader-entry restart, so an edited panel chunk kept
 * serving stale bytes even after a plugin reinstall. The entry itself is
 * re-read on reinstall, which makes iteration possible again.
 *
 * Chunk responsibilities:
 *   client.state.js   — sanitize, the read-ledger state machine, grouping,
 *                       ordering, the view model, locale dictionaries,
 *                       date formatting. Pure, no React.
 *   client.css.js     — the stylesheet as one template literal.
 *   client.glyphs.js  — SVG glyphs, the status icon set, the sidebar icon
 *                       factory, shared React hooks.
 *   client.runner.js  — the background runner: rig, poses, lane, frame
 *                       pump, plus the quick-entry card scenes.
 *   (panel)           — sidebar icon seat, main panel, rows, cards,
 *                       context menus, and buildPlugin, which returns the
 *                       real plugin surface. Inlined here.
 */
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

    // Shared environment for the chunk factories, published before any
    // chunk materializes and read back by each factory.
    const env = {
      React,
      h,
      relativeTime: primitives.relativeTime,
      TextShimmer: primitives.TextShimmer,
      IconClose: primitives.IconCloseOutlineMedium,
    }
    window.__DSH_RADAR_ENV__ = env

    // ---- panel layer (was client.panel.js) -------------------------------
    // The panel chunk is inlined into the entry rather than loaded as a
    // chunk: the host's chunk route serves per-rev cached bytes whose rev
    // only recomputes on a loader-entry restart, which made iteration
    // impossible without a DSH restart. The four logic chunks stay chunks.
    const buildPlugin = (env, state, CSS, glyphs, runner) => {

    // State-layer constants and functions, bound to their original names.
    const PANEL_ID = state.PANEL_ID
    const PANEL_ORDER = state.PANEL_ORDER
    /** Order of the floating entry inside the header's utility row. Kept high
     *  so it renders after the shell's own `...` button, which is that row's
     *  last child and has no order of its own. */
    const LAUNCHER_ORDER = 10
    const NS = state.NS
    const STATE_URL = state.STATE_URL
    const READ_URL = state.READ_URL
    const ORDER_URL = state.ORDER_URL
    const UNGROUPED_ID = state.UNGROUPED_ID
    const UNGROUPED_TITLE = state.UNGROUPED_TITLE
    const REFRESH_INTERVAL_MS = state.REFRESH_INTERVAL_MS
    const READ_FLUSH_DELAY_MS = state.READ_FLUSH_DELAY_MS
    const ZH = state.ZH
    const EN = state.EN
    const isRecord = state.isRecord
    const sanitizeView = state.sanitizeView
    const mergeRead = state.mergeRead
    const sameView = state.sameView
    const sameOrder = state.sameOrder
    const sameMap = state.sameMap
    const sameOutcomes = state.sameOutcomes
    const createRadarState = state.createRadarState
    const normalizeReadState = state.normalizeReadState
    const statusOfOutcome = state.statusOfOutcome
    const runningOf = state.runningOf
    const pendingOf = state.pendingOf
    const runningSubagentCount = state.runningSubagentCount
    const subagentCountOf = state.subagentCountOf
    const statusOf = state.statusOf
    const isUnreadRow = state.isUnreadRow
    const readMarkFor = state.readMarkFor
    const isTopLevelEntry = state.isTopLevelEntry
    const sessionRows = state.sessionRows
    const byUpdatedDesc = state.byUpdatedDesc
    const latestUpdatedAt = state.latestUpdatedAt
    const groupSessions = state.groupSessions
    const rankOf = state.rankOf
    const orderSessions = state.orderSessions
    const groupCounts = state.groupCounts
    const orderGroups = state.orderGroups
    const moveGroupId = state.moveGroupId
    const sanitizeFilter = state.sanitizeFilter
    const buildViewModel = state.buildViewModel
    const badgeTone = state.badgeTone
    const menuStatusOf = state.menuStatusOf
    const MENU_STATUSES = state.MENU_STATUSES
    const menuLabelText = state.menuLabelText
    const prefersReducedMotion = state.prefersReducedMotion
    const formatRelative = state.formatRelative
    const mainViewSessionId = state.mainViewSessionId
    const baseName = state.baseName
    const titleOf = state.titleOf
    const ROW_FILTERS = state.ROW_FILTERS
    const OUTCOME_KINDS = state.OUTCOME_KINDS
    const OUTCOME_KIND_SET = state.OUTCOME_KIND_SET
    const VISIBLE_PENDING_KINDS = state.VISIBLE_PENDING_KINDS

    // Glyph layer.
    const useStore = glyphs.useStore
    const TextShimmer = env.TextShimmer
    const relativeTime = env.relativeTime
    const IconClose = env.IconClose
    const EMPTY_STATUS = glyphs.EMPTY_STATUS
    const useLiveStatus = glyphs.useLiveStatus
    const useRadarData = glyphs.useRadarData
    const gripGlyph = glyphs.gripGlyph
    const glyphIcon = glyphs.glyphIcon
    const statusGlyph = glyphs.statusGlyph
    const makeIcon = glyphs.makeIcon
    const checkGlyph = glyphs.checkGlyph
    const moreGlyph = glyphs.moreGlyph
    const plusGlyph = glyphs.plusGlyph
    const pinGlyph = glyphs.pinGlyph

    // Runner layer.
    const cardArt = runner.cardArt
    const cardScenes = runner.cardScenes
    const canvasColor = runner.canvasColor
    const runnerPose = runner.runnerPose
    const RunnerCanvas = runner.RunnerCanvas
    const FightCanvas = runner.FightCanvas

    // Launcher layer (second entry).
    const launcherFigure = glyphs.launcherFigure
    const launcherGlyph = glyphs.launcherGlyph

    /** Actions the floating card offers; only non-empty ones are rendered.
     *  Ordered by urgency, which is the sidebar entry's own ranking: a session
     *  waiting for the reader outranks one that is merely busy. */
    const LAUNCHER_ACTIONS = ['pending', 'running', 'unread']

    /**
     * Which sessions sit behind each live status, so the floating card can name
     * them instead of only counting them.
     *
     * "Three sessions running" is a number; "which three" is the question the
     * card actually has to answer, because the reader is standing in one of
     * them and wants to know what the others are. Statuses are re-derived here
     * from the same pure helpers the panel uses -- the view model's group rows
     * are raw catalog rows, deliberately undecorated -- so the card and the
     * page cannot disagree about who is in which bucket.
     * @param model - the model's groups, possibly absent.
     * @param read - the read ledger mirror, for the unread rule.
     * @param list - the session catalog snapshot, for subagent counts.
     * @param statusMap - live session status, for running/pending.
     * @returns `{ pending, running, unread }` arrays of `{ id, title }`.
     */
    function launcherSessions(model, read, list, statusMap) {
      const groups = isRecord(model) && Array.isArray(model.groups) ? model.groups : []
      const outcomes = isRecord(read) && isRecord(read.outcomes) ? read.outcomes : {}
      const out = { pending: [], running: [], unread: [] }
      const seen = { pending: new Set(), running: new Set(), unread: new Set() }
      for (const group of groups) {
        const rows = isRecord(group) && Array.isArray(group.sessions) ? group.sessions : []
        for (const row of rows) {
          if (!isRecord(row) || typeof row.id !== 'string') continue
          const subagentCount = runningSubagentCount(list, row.id, statusMap)
          const status = statusOf(row, outcomes, statusMap, subagentCount)
          const kinds = []
          // Subagents fold into running here for the same reason they do in
          // the counts: the card is a summary, and the panel keeps them apart.
          if (status === 'pending') kinds.push('pending')
          if (status === 'running' || status === 'subagent') kinds.push('running')
          if (isUnreadRow(row, read, statusMap, subagentCount, outcomes)) kinds.push('unread')
          for (const kind of kinds) {
            if (seen[kind].has(row.id)) continue
            seen[kind].add(row.id)
            out[kind].push({ id: row.id, title: titleOf(row) })
          }
        }
      }
      return out
    }

    /**
     * Which statuses the floating entry has something to report, in the order
     * the sidebar entry ranks them.
     *
     * This is the whole show/hide rule: an entry with nothing to say is not
     * rendered at all, so the header keeps its usual control count until a
     * session actually needs attention. Subagents fold into running here for
     * the same reason they do on the sidebar entry -- the entry is a summary.
     * @param counts - the model's global counts, possibly absent.
     * @returns `['pending', 'running', 'unread']` filtered to the live ones.
     */
    function launcherActions(counts) {
      const value = isRecord(counts) ? counts : {}
      const pending = Number(value.pending) || 0
      const running = (Number(value.running) || 0) + (Number(value.subagents) || 0)
      const unread = Number(value.unread) || 0
      const order = { pending, running, unread }
      return LAUNCHER_ACTIONS
        .filter(status => (order[status] || 0) > 0)
        .map(status => ({ status, count: order[status] }))
    }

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
          // The separator is CSS (`.sr-row-folder::before`), not a literal
          // leading " · ": in the string it sat flush against the status word
          // and read as a stray dot stuck to the last character. As a
          // pseudo-element the gap belongs to the flex row, so the status
          // word, the dot and the folder each keep their own space.
          const meta = h('span', { className: 'sr-row-meta' },
            h('span', { className: 'sr-row-status is-' + status }, statusLabel),
            folder === '' ? null : h('span', { className: 'sr-row-folder' }, folder),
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
        // Closing is the shell's own navigation, not plugin local state:
        // `layout.selectPanel(null)` is exactly what `clearMain()` in the
        // workspace layer calls to return the main area to the session view,
        // so the sidebar selection, the breadcrumb and the layout all unwind
        // the same way they do for a panel the shell opened itself.
        const closePanel = () => {
          try {
            ctx.layout.selectPanel(null)
          } catch (error) {
            console.warn('[session-radar] failed to close the panel', error)
          }
        }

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
              h('button', {
                type: 'button',
                className: 'sr-button sr-close',
                title: t('action.close'),
                'aria-label': t('action.close'),
                'data-sr-close': '',
                onClick: closePanel,
              }, h(IconClose, { size: 14 })),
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

    /**
     * The floating second entry.
     *
     * A stick figure and a count hang under the conversation header's own
     * controls, at the right end of that row, and open a compact card into the
     * page when there is anything to report. It exists for the one case the
     * sidebar row cannot serve: the reader is inside a session with the left
     * sidebar collapsed, so the row that carries this information is not on
     * screen.
     *
     * Nothing renders when every status is empty. That is the whole pricing
     * rule: absent until it has a reason to be there.
     * @param store - the client ledger mirror.
     * @param ctx - client root context.
     * @param t - namespace-bound translate function.
     * @returns a memoized entry component.
     */
    function makeLauncher(store, ctx, t) {
      const SessionRadarLauncher = React.memo(function SessionRadarLauncher() {
        const { model, list, read, statusMap } = useRadarData(store, ctx, undefined)
        const actions = launcherActions(model.counts)
        // Open by default. The card is the entry's whole reason to exist, so
        // hiding it behind a click would make the header control the only
        // thing anyone ever sees of it.
        //
        // Closing is the reader's call, and it has to STICK: once dismissed,
        // the card must not reopen by itself while the same statuses are still
        // live -- otherwise it is a box that keeps coming back and the dismiss
        // button is a lie. So the intent lives in a ref rather than being
        // derived from `open`, and it is cleared only when the entry has
        // nothing left to report: the next time the radar has news, the card
        // arrives open again, which is the moment auto-open is worth having.
        const [open, setOpen] = React.useState(true)
        const dismissed = React.useRef(false)
        const rootRef = React.useRef(null)

        const empty = actions.length === 0
        // The entry can lose its last reason while the card is open (a session
        // finishes, the last unread is read elsewhere). Leaving the card up
        // would be a box describing a state that no longer exists, and it also
        // ends the dismissal stint: the card has nothing to say, so the next
        // time it has news it may arrive open again.
        React.useEffect(() => {
          if (!empty) return
          dismissed.current = false
          setOpen(false)
        }, [empty])

        const close = () => {
          dismissed.current = true
          setOpen(false)
        }
        // Leaving on purpose -- opening the panel or a session -- is not a
        // dismissal. Marking it as one would silence the card for the whole
        // rest of this stint, which is precisely the reader who just proved
        // they care.
        const leave = () => {
          dismissed.current = false
          setOpen(false)
        }

        // Dismissal is the host's own gesture, not a bespoke listener: a
        // pointerdown anywhere outside the root, or Escape, closes the card.
        // Registered only while it is open so an idle header carries no
        // global listener.
        React.useEffect(() => {
          if (!open) return undefined
          const onPointerDown = event => {
            const root = rootRef.current
            if (root === null) return
            if (typeof root.contains === 'function' && root.contains(event.target)) return
            close()
          }
          const onKeyDown = event => {
            if (event.key === 'Escape') close()
          }
          document.addEventListener('pointerdown', onPointerDown, true)
          document.addEventListener('keydown', onKeyDown)
          return () => {
            document.removeEventListener('pointerdown', onPointerDown, true)
            document.removeEventListener('keydown', onKeyDown)
          }
        }, [open])

        if (empty) return null

        const primary = actions[0]
        const total = actions.reduce((sum, item) => sum + item.count, 0)
        const sessionsByStatus = launcherSessions(model, read, list, statusMap)
        const openPanel = () => {
          try {
            ctx.layout.selectPanel(PANEL_ID)
          } catch (error) {
            console.warn('[session-radar] failed to open the panel', error)
          }
          leave()
        }
        const openSession = id => {
          try {
            store.markRead([{ id, at: readMarkFor({ id, updatedAt: Date.now() }, read.outcomes) }])
          } catch {}
          try {
            ctx.uiWorkspace.openSession(id)
          } catch (error) {
            console.warn('[session-radar] failed to open session', id, error)
          }
          leave()
        }
        // The card lists the statuses that are live, each with the figure it
        // would draw on the panel's own card. One line per status, ranked the
        // same way the sidebar entry ranks them, so the two never disagree.
        // Under each status, the sessions themselves: a count answers "how
        // many", and the question while you are inside one of them is "which".
        const rows = actions.map(action => {
          const statusSessions = sessionsByStatus[action.status] || []
          // The figure belongs to the status heading, not to the first session
          // in the list -- it says what state the group is in, not whose turn
          // it is.
          const sessionList = statusSessions.length === 0
            ? null
            : h('ul', { className: 'sr-lx-list' },
              statusSessions.map(session => h('li', { key: session.id },
                h('button', {
                  type: 'button',
                  className: 'sr-lx-item',
                  'data-sr-session': session.id,
                  title: session.title,
                  onClick: () => openSession(session.id),
                },
                  h('span', { className: 'sr-lx-item-dot', 'aria-hidden': 'true' }),
                  h('span', { className: 'sr-lx-item-title' }, session.title),
                ),
              )),
            )
          return h('div', {
            key: action.status,
            className: 'sr-lx-row',
            'data-sr-row': action.status,
          },
            h('div', { className: 'sr-lx-row-head' },
              h('div', { className: 'sr-lx-copy' },
                h('div', { className: 'sr-lx-head' },
                  h('span', { className: 'sr-lx-status' }, t('menu.' + action.status)),
                  h('span', { className: 'sr-lx-title' }, String(action.count) + ' ' + t('launcher.sessions')),
                ),
              ),
              launcherFigure(action.status),
            ),
            sessionList,
          )
        })

        return h('div', {
          ref: rootRef,
          'data-sr-launcher': '',
          // The slot mount around this entry is display:contents, so the flex
          // item that owns `order` is this div. Without the order it renders
          // before the shell's own "..." button, i.e. in the middle of the
          // header cluster instead of at its right end.
          'data-sr-order': '',
          'data-sr-tone': primary.status,
          'data-sr-open': open ? '' : undefined,
        },
          h('button', {
            type: 'button',
            className: 'sr-lx-trigger',
            'aria-haspopup': 'dialog',
            'aria-expanded': open ? 'true' : 'false',
            'aria-label': t('launcher.open', { n: String(total) }),
            title: t('launcher.open', { n: String(total) }),
            onClick: () => setOpen(value => !value),
          },
            h('span', { className: 'sr-lx-blink' }, launcherGlyph(15)),
            h('span', { className: 'sr-lx-count' }, String(total)),
          ),
          h('div', {
            className: 'sr-lx-card',
            role: 'dialog',
            'aria-label': t('launcher.title'),
          },
            h('div', { className: 'sr-lx-body' }, rows),
            h('div', { className: 'sr-lx-foot' },
              h('button', {
                type: 'button',
                className: 'sr-lx-open',
                'data-sr-launcher-open': '',
                onClick: openPanel,
              }, t('launcher.goto')),
              h('button', {
                type: 'button',
                className: 'sr-lx-dismiss',
                'data-sr-launcher-dismiss': '',
                'aria-label': t('launcher.dismiss'),
                title: t('launcher.dismiss'),
                onClick: () => setOpen(false),
              }, h(IconClose, { size: 12 })),
            ),
          ),
        )
      })
      return SessionRadarLauncher
    }

    // Build the plugin surface the runtime mounts. A function so the test
    // runner can call it after materializing the chunk exports itself.
    return {
      inject: ['slots', 'sessions', 'workspaces', 'locale', 'uiWorkspace', 'layout', 'contextMenus'],
      buildPlugin,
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
            offs.push(ctx.locale.register(NS, 'zh', state.ZH))
            offs.push(ctx.locale.register(NS, 'en', state.EN))
          } catch (error) {
            console.warn('[session-radar] dictionary registration failed', error)
          }
          return release
        }, 'session-radar: dictionaries')

        const store = state.createRadarState({})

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
            const id = state.mainViewSessionId(snapshot.byId)
            if (id === undefined) return
            const row = snapshot.byId[id]
            if (!row || row.running === true) return
            if (!state.isUnreadRow(row, view, undefined, undefined, view.outcomes)) return
            store.markRead([{ id, at: state.readMarkFor(row, view.outcomes) }])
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
        const Launcher = makeLauncher(store, ctx, t)

        // The stylesheet is normally rendered as a <style> inside the panel's
        // own subtree. The floating entry lives in the conversation header,
        // which the shell owns and which stays mounted while the panel is
        // closed -- so it needs the rules present in <head>, not in a subtree
        // it is not part of. Same sheet, one document-level copy, removed with
        // the plugin.
        ctx.effect(() => {
          if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
            return () => {}
          }
          const marker = 'data-sr-launcher-css'
          const existing = document.querySelector('style[' + marker + ']')
          if (existing !== null) return () => {}
          const tag = document.createElement('style')
          tag.setAttribute(marker, '')
          tag.setAttribute('data-plugin', NS)
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => {
            if (tag.parentNode !== null) tag.parentNode.removeChild(tag)
          }
        }, 'session-radar: launcher stylesheet')

        ctx.effect(() => {
          const offs = []
          const release = () => {
            for (const dispose of offs.splice(0)) {
              try {
                dispose()
              } catch (error) {
                console.warn('[session-radar] failed to release slot', error)
              }
            }
          }
          try {
            release()
          } catch {}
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

          // The floating second entry rides the conversation header's utility
          // row -- the `...` menu's own row. The corner seat is single-kind and
          // already owned by the sidebar-toggle button, so it cannot host us.
          // That row is a plain flex container and the shell's `...` button is
          // its last child, which is why the entry carries a positive `order`
          // in the stylesheet: source order alone would put it to the LEFT of
          // the menu instead of at the right end of the cluster.
          safeInject('conversation.session.header.utilities', () => ctx.slots.register({
            name: 'conversation.session.header.utilities',
            id: 'session-radar-launcher',
            order: LAUNCHER_ORDER,
            locale: NS,
          }, Launcher))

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
        PANEL_ID, PANEL_ORDER, STATE_URL, READ_URL, ORDER_URL, UNGROUPED_ID,
        dictionaries: { zh: state.ZH, en: state.EN },
        sanitizeView: state.sanitizeView,
        mergeRead: state.mergeRead,
        statusOf: state.statusOf,
        statusOfOutcome: state.statusOfOutcome,
        isUnreadRow: state.isUnreadRow,
        runningSubagentCount: state.runningSubagentCount,
        isTopLevelEntry: state.isTopLevelEntry,
        groupSessions: state.groupSessions,
        groupCounts: state.groupCounts,
        moveGroupId: state.moveGroupId,
        sanitizeOrder: state.sanitizeOrder,
        orderSessions: state.orderSessions,
        orderGroups: state.orderGroups,
        buildViewModel: state.buildViewModel,
        badgeTone: state.badgeTone,
        menuStatusOf: state.menuStatusOf,
        menuLabelText: state.menuLabelText,
        launcherActions,
        launcherSessions,
        makeLauncher,
        cardScenes: runner.cardScenes,
        cardArt: runner.cardArt,
        formatRelative: state.formatRelative,
        baseName: state.baseName,
        createRadarState: state.createRadarState,
        mainViewSessionId: state.mainViewSessionId,
        runnerPose: runner.runnerPose,
      },
    }
    }

    return {
      inject: ['slots', 'sessions', 'workspaces', 'locale', 'uiWorkspace', 'layout', 'contextMenus'],
      buildPlugin,
      async apply(ctx) {
        const state = await require.async('./client.state.js')
        env.state = state
        window.__DSH_RADAR_STATE__ = state
        const [cssModule, glyphs, runner] = await Promise.all([
          require.async('./client.css.js'),
          require.async('./client.glyphs.js'),
          require.async('./client.runner.js'),
        ])
        const plugin = buildPlugin(env, state, cssModule.CSS, glyphs, runner)
        return plugin.apply(ctx)
      },
    }
  },
})
