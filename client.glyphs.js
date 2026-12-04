/**
 * Status glyphs, sidebar icon artwork and the shared React hooks.
 *
 * Chunk `client.glyphs.js`. Everything here is pure React: it reads
 * React and the primitives from the factory arguments the main bundle
 * passes in, so no chunk ever requires a platform seed word itself.
 */
window.__ModuleLoader__.load({
  id: '@you-renjun/dsh-session-radar',
  chunk: 'client.glyphs.js',
  factory() {
    // The loader calls chunk factories with its own require, not our env; the
    // shared environment was published by the entry before this chunk loaded.
    const env = window.__DSH_RADAR_ENV__
    const React = env.React
    const h = env.h
    // The two state helpers the data hook needs. The entry sets env.state
    // before materializing this chunk, so load order stays entry-owned.
    /** Reduced-motion query, shared shape with the runner chunk's copy. */
    function prefersReducedMotion() {
      try {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
      } catch {
        return false
      }
    }

    const sanitizeFilter = env.state.sanitizeFilter
    const buildViewModel = env.state.buildViewModel
    const menuStatusOf = env.state.menuStatusOf
    const PANEL_ID = env.state.PANEL_ID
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

    // 15px, not 12: the grip sits next to a 16px card title and has to read as
    // a grabbable control at that scale. The drag ghost reuses this glyph, so
    // both stay in step automatically.
    function gripGlyph() {
      const dots = []
      for (const cx of [5.5, 10.5]) {
        for (const cy of [4, 8, 12]) {
          dots.push(h('circle', { key: cx + ':' + cy, cx, cy, r: 1.15 }))
        }
      }
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 15,
        height: 15,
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

    return {
      useStore,
      EMPTY_STATUS,
      useLiveStatus,
      useRadarData,
      checkGlyph,
      moreGlyph,
      plusGlyph,
      pinGlyph,
      glyphIcon,
      gripGlyph,
      statusGlyph,
      makeIcon,
    }
  },
})
