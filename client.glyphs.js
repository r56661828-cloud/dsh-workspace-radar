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

    // 16px, matching the status glyphs and the card title: one size for every
    // mark in the header. The drag ghost reuses this glyph, so both stay in
    // step automatically.
    function gripGlyph() {
      const dots = []
      for (const cx of [5.5, 10.5]) {
        for (const cy of [4, 8, 12]) {
          dots.push(h('circle', { key: cx + ':' + cy, cx, cy, r: 1.15 }))
        }
      }
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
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

    // ---- the floating second entry's figures ----------------------------
    // Three stick figures, drawn on one 40x40 stage with the ground at y=37.
    // They are the card scenes' cast at a smaller size and a different job:
    // the scenes are decorative, these three have to be readable at 40px, so
    // each one states a single verb -- run, blow, bow -- and nothing else.
    // Only transform/opacity animate, on `transform-box: fill-box` anchors, so
    // the movement never touches layout.
    /** Stroke colour of the stage; the tone comes from the card's CSS variable. */
    const LX_INK = 'var(--sr-lx-tone)'

    /** The ground line every figure stands on, drawn once per stage. */
    function launcherGround() {
      return h('path', {
        key: 'ground',
        className: 'sr-lx-ground',
        d: 'M4 37H36',
        stroke: LX_INK,
        strokeWidth: 1,
        strokeLinecap: 'round',
      })
    }

    /**
     * 进行中: a runner mid-stride.
     *
     * The gait is carried by two things only -- a body that bobs and a hip
     * that tips forward -- because a full leg cycle cannot be drawn inside
     * 40px without turning into a scribble. The single front leg reaches, the
     * back leg trails, and the shins are drawn as one stroke each: a knee
     * bend on a figure this size reads as a crutch, not as a stride.
     */
    function launcherRunnerFigure() {
      return h('g', {
        key: 'runner',
        className: 'sr-lx-runner',
        stroke: LX_INK,
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: 'none',
      },
        h('circle', { key: 'head', cx: 24.4, cy: 10.6, r: 3.1 }),
        // Torso leaning forward: a runner is not a standing figure in motion.
        h('path', { key: 'spine', d: 'M23.2 16 20.4 25.4' }),
        h('path', { key: 'arm-front', className: 'sr-lx-arm-front', d: 'M22.6 18.4 27.4 14.8' }),
        h('path', { key: 'arm-back', className: 'sr-lx-arm-back', d: 'M22.6 18.4 16.8 21.6' }),
        h('path', { key: 'leg-front', className: 'sr-lx-leg-front', d: 'M20.4 25.4 27 34.4' }),
        h('path', { key: 'foot-front', className: 'sr-lx-leg-front', d: 'M27 34.4H28.6' }),
        h('path', { key: 'leg-back', className: 'sr-lx-leg-back', d: 'M20.4 25.4 13.4 31.2' }),
        h('path', { key: 'foot-back', className: 'sr-lx-leg-back', d: 'M13.4 31.2 12.4 34.6' }),
        // Speed lines behind the figure, unevenly spaced: evenly spaced lines
        // read as a comb rather than as motion.
        h('path', { key: 'speed-a', className: 'sr-lx-speed', d: 'M8.6 20H13.4', opacity: 0.7 }),
        h('path', { key: 'speed-b', className: 'sr-lx-speed', d: 'M6.4 25.6H11', opacity: 0.45 }),
      )
    }

    /**
     * 未读: a figure blowing a smoke ring.
     *
     * The ring IS the unread count -- it leaves the mouth, swells and thins,
     * which is what a notification does: it waits a moment and then goes. It
     * starts life as a dot at the lips rather than appearing at full size
     * beside the head, so the loop has no seam and reads as one breath.
     */
    function launcherBlowerFigure() {
      return h('g', {
        key: 'blower',
        className: 'sr-lx-blower',
        stroke: LX_INK,
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: 'none',
      },
        h('circle', { key: 'head', cx: 12.4, cy: 11.4, r: 3.1 }),
        h('path', { key: 'spine', d: 'M12.4 15V25' }),
        // The arm reaches out and down, clear of both the mouth and the ring's
        // path: an arm drawn level with the lips puts a stroke through the ring
        // the figure is blowing, and the two shapes then read as one blob.
        h('path', { key: 'arm', d: 'M12.6 18.8 17.4 21.2' }),
        h('path', { key: 'leg-a', d: 'M12.4 25 9.6 34.4' }),
        h('path', { key: 'leg-b', d: 'M12.4 25 15.2 34.4' }),
        // The ring leaves the lips (x 16.4) and travels right, never touching
        // the head: at 40px an overlapping pair of circles has no reading.
        h('g', { key: 'ring', className: 'sr-lx-blown', stroke: LX_INK, fill: 'none' },
          h('circle', { cx: 24.6, cy: 11.4, r: 3 }),
        ),
        h('circle', { key: 'puff-a', className: 'sr-lx-puff', cx: 16.6, cy: 11.4, r: 1, fill: LX_INK, stroke: 'none' }),
        h('circle', { key: 'puff-b', className: 'sr-lx-puff sr-lx-puff-b', cx: 17.6, cy: 9.4, r: 0.7, fill: LX_INK, stroke: 'none' }),
      )
    }

    /**
     * 待确认: a figure bent at the waist, one hand out, waiting to be handed
     * something. The whole figure sways once per loop -- a figure standing
     * perfectly still at 40px reads as an icon, not as someone waiting.
     */
    function launcherBowFigure() {
      return h('g', {
        key: 'bow',
        className: 'sr-lx-bow',
        stroke: LX_INK,
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: 'none',
      },
        h('circle', { key: 'head', cx: 25, cy: 15, r: 3.1 }),
        h('path', { key: 'spine', d: 'M23.4 17.8 18.4 24.4' }),
        h('path', { key: 'hip', d: 'M18.4 24.4 17.6 26.6' }),
        h('path', { key: 'leg-a', d: 'M17.6 26.6 14.4 37' }),
        h('path', { key: 'leg-b', d: 'M17.6 26.6 21.4 37' }),
        h('path', { key: 'arm-out', className: 'sr-lx-arm-out', d: 'M21.6 20.4 28.6 21.4' }),
        h('path', { key: 'arm-down', d: 'M21.6 20.4 19.4 26.2' }),
        // The thing being waited for: a small open palm, drawn as a bracket.
        h('path', { key: 'palm', d: 'M28.6 19.6V23.2', opacity: 0.85 }),
        h('path', { key: 'palm-lip', d: 'M28.6 23.2H30.6', opacity: 0.85 }),
      )
    }

    /**
     * One figure for the floating entry's stage.
     * @param tone - `running` / `unread` / `pending`.
     * @returns the figure element, or null for an unknown tone.
     */
    function launcherFigure(tone) {
      const figure = tone === 'running'
        ? launcherRunnerFigure()
        : (tone === 'unread' ? launcherBlowerFigure() : (tone === 'pending' ? launcherBowFigure() : null))
      if (figure === null) return null
      return h('svg', {
        className: 'sr-lx-stage',
        viewBox: '0 0 40 40',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        'data-sr-figure': tone,
      },
        launcherGround(),
        figure,
      )
    }

    /** The entry's own glyph, sized for the shell's 15px header controls. */
    function launcherGlyph(size) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('circle', { key: 'ring', cx: 8, cy: 8, r: 5.4 }),
        h('path', { key: 'sweep', d: 'M8 8 11.6 4.4' }),
        h('circle', { key: 'center', cx: 8, cy: 8, r: 1.1, fill: 'currentColor', stroke: 'none' }),
      )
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
      launcherFigure,
      launcherGlyph,
    }
  },
})
