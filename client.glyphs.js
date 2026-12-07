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

    // ---- the floating entry's desk scene --------------------------------
    // Copied, not re-derived. The geometry below is the front-view rig from
    // minmax-m4's stickman motion library, kept in ITS OWN world units and
    // dropped into the card through one transform. Re-solving the same poses
    // with hand-picked numbers produced arms that read as a third leg and a
    // desk whose elbows did not touch it, so the reference is used verbatim:
    //
    //   * 0 deg points down, 90 deg points right; limbs are (sin a, cos a).
    //   * A limb pointing at the camera is a LENGTH, not an angle: it is
    //     foreshortened (foreLen = fore * fk, torsoLen = torso * cos(lean)).
    //   * The desk is derived from the seated skeleton (SEAT_H + 14), so a hand
    //     that reaches the desk already has its elbow on it.
    //   * Draw order is legs -> trunk/head -> desk -> book -> arms: a hand on a
    //     page has to paint over the page.
    const LX_DEG = Math.PI / 180
    const lxDir = a => ({ x: Math.sin(a * LX_DEG), y: Math.cos(a * LX_DEG) })
    const lxUp = a => ({ x: Math.sin(a * LX_DEG), y: -Math.cos(a * LX_DEG) })
    const lxP = (a, b) => ({ x: a.x + b.x, y: a.y + b.y })
    const lxSc = (a, k) => ({ x: a.x * k, y: a.y * k })
    const lxClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

    /** The skeleton, in reference units (roughly a 100-unit tall figure). */
    const LX_RIG = {
      headR: 13, neck: 8, torso: 46, shoulderAt: 0.8,
      upper: 23, fore: 23, arm: 46, thigh: 26, shin: 26,
    }
    // 16.5 against a 13 head radius: the clavicle has to read as wider than
    // the skull, which the reference's 15/13 does not quite manage at 40px.
    const LX_RIGF = { shoulderW: 16.5, hipW: 8, sitThigh: 0.5 }
    /** Seated legs: thighs point at the camera and are foreshortened by half. */
    const LX_SIT = { legR: [14, -2], legL: [-14, 2] }
    /** Seat height is measured from the skeleton, not chosen. */
    const LX_SEAT = (function () {
      const foot = a => lxP(
        lxP({ x: 0, y: 0 }, lxSc(lxDir(a[0]), LX_RIG.thigh * LX_RIGF.sitThigh)),
        lxSc(lxDir(a[1]), LX_RIG.shin),
      )
      return Math.max(foot(LX_SIT.legR).y, foot(LX_SIT.legL).y)
    })()
    /** Desk top = seat + table height. One upper arm below the shoulder. */
    const LX_DESK_TOP = -(LX_SEAT + 14)
    const LX_DESK = { top: LX_DESK_TOP, halfW: 62, legX: 54, hy: LX_DESK_TOP - 1.6 }
    const LX_PAGE_Y = LX_DESK_TOP - 8.5
    const LX_BOOK = { x: -23, w: 40, spine: -3, h: 5 }
    const LX_PEN = { angle: 155, tail: 11, tip: 3.4 }
    /** Where the flat arm's foreshortened forearm ends. */
    const LX_FLAT = { ang: [0, 90], fk: 0.59 }

    /** Two decimal places, for numbers that go into markup. */
    const r2 = n => Math.round(n * 100) / 100

    /** Screen scale: the reference's 124-unit desk across a 40px card. */
    const LX_SCALE = 0.3
    const LX_FLOOR = 38
    const LX_CX = 20

    /**
     * Two-segment IK. Two equal segments give two elbow solutions; the side
     * decides which ("elbow outward" keeps the forearm pointing inwards).
     */
    function lxReach(sh, target, side) {
      const dx = target.x - sh.x
      const dy = target.y - sh.y
      const d = Math.hypot(dx, dy)
      const reach = LX_RIG.upper + LX_RIG.fore
      if (d >= reach) {
        const k = reach / d
        return { sh, elbow: null, hand: { x: sh.x + dx * k, y: sh.y + dy * k }, stretch: d - reach }
      }
      const a = Math.atan2(dy, dx)
      const A = Math.acos(lxClamp((LX_RIG.upper * LX_RIG.upper + d * d - LX_RIG.fore * LX_RIG.fore)
        / (2 * LX_RIG.upper * d), -1, 1))
      const e1 = { x: sh.x + LX_RIG.upper * Math.cos(a + A), y: sh.y + LX_RIG.upper * Math.sin(a + A) }
      const e2 = { x: sh.x + LX_RIG.upper * Math.cos(a - A), y: sh.y + LX_RIG.upper * Math.sin(a - A) }
      const elbow = side ? (e1.x * side >= e2.x * side ? e1 : e2) : (e1.y >= e2.y ? e1 : e2)
      return { sh, elbow, hand: { x: target.x, y: target.y }, stretch: 0 }
    }

    /** Place trunk, shoulders and head for one front-view pose. */
    function lxSolve(pose) {
      const hip = { x: 0, y: -LX_SEAT }
      const tv = lxUp(pose.tilt)
      const perp = { x: -tv.y, y: tv.x }
      const tl = LX_RIG.torso * Math.cos(pose.lean * LX_DEG)
      const neckTop = lxP(hip, lxSc(tv, tl))
      const shC = lxP(hip, lxSc(tv, tl * LX_RIG.shoulderAt))
      const shR = lxP(shC, lxSc(perp, LX_RIGF.shoulderW))
      const shL = lxP(shC, lxSc(perp, -LX_RIGF.shoulderW))
      const hv = lxUp(pose.tilt + pose.headTilt)
      const head = lxP(neckTop, lxSc(hv, (LX_RIG.neck + LX_RIG.headR) * Math.cos(pose.nod * LX_DEG)))
      const leg = (a, ox) => {
        const h = { x: ox, y: hip.y }
        const knee = lxP(h, lxSc(lxDir(a[0]), LX_RIG.thigh * LX_RIGF.sitThigh))
        return { hip: h, knee, foot: lxP(knee, lxSc(lxDir(a[1]), LX_RIG.shin)) }
      }
      const cheek = { x: head.x + LX_RIG.headR * 0.85, y: head.y + LX_RIG.headR * 0.5 }
      const arm = (sh, spec, side) => {
        let r
        if (spec.ang) {
          const u = lxDir(spec.ang[0])
          const fk = spec.fk === undefined ? 1 : spec.fk
          const e = lxP(sh, lxSc(u, LX_RIG.upper))
          r = { sh, elbow: e, hand: lxP(e, lxSc(lxDir(spec.ang[1]), LX_RIG.fore * fk)) }
        } else {
          r = lxReach(sh, spec.ikHead ? cheek : { x: spec.ik[0], y: spec.ik[1] }, side)
        }
        return r
      }
      return {
        hip, neckTop, shR, shL, head, cheek,
        legR: leg(LX_SIT.legR, LX_RIGF.hipW),
        legL: leg(LX_SIT.legL, -LX_RIGF.hipW),
        armR: arm(shR, pose.armR, 1),
        armL: arm(shL, pose.armL, -1),
      }
    }

    // The three poses, lifted from the reference's keyframe tables.
    /** 进行中: 写作业 -- both hands pinned to the book, head down on the page. */
    const LX_WRITE = {
      lean: 16, tilt: -2, nod: 50, headTilt: -3,
      armR: { ik: [0, LX_PAGE_Y] },
      armL: { ik: [-9, LX_PAGE_Y] },
    }
    /** 待确认: 举手 -- one palm flat on the desk, one arm straight up. */
    const LX_ASK = {
      lean: 0, tilt: 0, nod: 2, headTilt: -5,
      armR: { ang: [180, -180], fk: 1 },
      armL: LX_FLAT,
    }
    /** 未读 / 已完成: 托头 -- trunk slopes down, cheek on the hand, elbow on the desk. */
    const LX_REST = {
      lean: 42, tilt: 17, nod: 34, headTilt: 40,
      armR: { ikHead: 1 },
      armL: { ik: [-0.8, LX_DESK.hy] },
    }

    /** The point `back` units from `to`, along the line from `from`. */
    function lxRim(from, to, back) {
      const dx = to.x - from.x
      const dy = to.y - from.y
      const len = Math.hypot(dx, dy) || 1
      return { x: to.x - (dx / len) * back, y: to.y - (dy / len) * back }
    }

    /** Path data for a polyline through reference points. */
    function lxLine(points) {
      return points
        .map((p, i) => (i === 0 ? 'M' : 'L') + Math.round(p.x * 100) / 100 + ' '
          + Math.round(p.y * 100) / 100)
        .join('')
    }
    const lxArmPts = a => (a.elbow === null ? [a.sh, a.hand] : [a.sh, a.elbow, a.hand])

    /** The desk: plate, top edge, two legs and the rail between them. */
    function launcherDesk() {
      const y = LX_DESK.top
      return h('g', { key: 'desk', className: 'sr-lx-desk' },
        h('rect', {
          key: 'plate',
          className: 'sr-lx-tint',
          x: -LX_DESK.halfW,
          y,
          width: LX_DESK.halfW * 2,
          height: -y,
        }),
        h('path', {
          key: 'frame',
          className: 'sr-lx-prop',
          d: lxLine([{ x: -LX_DESK.halfW, y }, { x: LX_DESK.halfW, y }])
            + lxLine([{ x: -LX_DESK.legX, y }, { x: -LX_DESK.legX, y: 0 }])
            + lxLine([{ x: LX_DESK.legX, y }, { x: LX_DESK.legX, y: 0 }])
            + lxLine([{ x: -LX_DESK.legX, y: -13 }, { x: LX_DESK.legX, y: -13 }]),
        }),
      )
    }

    /** The open book: pages, spine, two ruled lines and one already written on. */
    function launcherBook() {
      const base = LX_DESK.top - 1.2
      const top = base - LX_BOOK.h
      const b = LX_BOOK
      return h('g', { key: 'book', className: 'sr-lx-book' },
        h('rect', {
          key: 'pages',
          className: 'sr-lx-page',
          x: b.x,
          y: top,
          width: b.w,
          height: b.h,
        }),
        h('path', {
          key: 'rules',
          className: 'sr-lx-prop',
          d: lxLine([{ x: b.spine, y: top }, { x: b.spine, y: base }])
            + lxLine([{ x: b.x + 3, y: top + 2.3 }, { x: b.spine - 3, y: top + 2.3 }])
            + lxLine([{ x: b.x + 3, y: top + 4.6 }, { x: b.spine - 3, y: top + 4.6 }])
            + lxLine([{ x: b.spine + 3, y: top + 2.3 }, { x: b.x + b.w - 4, y: top + 2.3 }]),
        }),
      )
    }

    /**
     * One scene for the floating entry's stage.
     *
     * `unread` and `done` share a pose on purpose: a card is only raised for a
     * session that stopped producing work, so both tones mean the same thing to
     * the reader -- it is finished and it is waiting for them.
     * @param tone - `running` / `pending` / `unread` / `done`.
     * @returns the scene element, or null for an unknown tone.
     */
    function launcherFigure(tone) {
      const pose = tone === 'running' ? LX_WRITE : (tone === 'pending' ? LX_ASK : null)
      const resting = tone === 'unread' || tone === 'done'
      if (pose === null && !resting) return null
      const sk = lxSolve(pose === null ? LX_REST : pose)
      const moving = tone === 'running'
        ? 'sr-lx-writing'
        : (tone === 'pending' ? 'sr-lx-raising' : 'sr-lx-propping')
      const extras = []
      const statics = []
      if (tone === 'running') {
        const d = lxDir(LX_PEN.angle)
        extras.push(h('path', {
          key: 'pen',
          className: 'sr-lx-pen',
          d: lxLine([
            lxP(sk.armR.hand, lxSc(d, LX_PEN.tail)),
            lxP(sk.armR.hand, lxSc(d, -LX_PEN.tip)),
          ]),
        }))
      }
      if (tone === 'pending') {
        // The reference marks the raised hand with a question mark beside the
        // head and nothing on the hand itself: the rounded end of the arm is
        // the hand. A palm bar there read as a flag on a pole.
        // A drawn "?" cannot survive 40px: at 6px tall its counter closes up and
        // it reads as a lightbulb. Type is designed for that size, so the mark
        // is a glyph, in the reference's amber.
        statics.push(h('text', {
          key: 'ask',
          className: 'sr-lx-ask',
          x: r2(sk.head.x - 26),
          y: r2(sk.head.y + 2),
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-size': 26,
          'font-weight': 700,
        }, '?'))
        // The pen is put down while the hand is up -- same desk, second pose.
        const lying = lxDir(78)
        statics.push(h('path', {
          key: 'pen-down',
          className: 'sr-lx-pen',
          d: lxLine([
            { x: 26 - lying.x * 10, y: LX_DESK.top - 2.8 - lying.y * 10 },
            { x: 26 + lying.x * 10, y: LX_DESK.top - 2.8 + lying.y * 10 },
          ]),
        }))
      }
      if (tone === 'running') {
        // A hand holding a pen leaves no palm mark: the pen is the mark.
      }
      // A hand resting on a surface leaves its palm behind.
      const flat = sk.armL.hand
      statics.push(h('path', {
        key: 'palm-flat',
        className: 'sr-lx-palm',
        d: lxLine([{ x: flat.x - 5, y: flat.y - 1.2 }, { x: flat.x + 5, y: flat.y - 1.2 }]),
      }))
      if (resting) {
        // 睡着的那三个 Z：从头的右上方飘上去。用文字不用路径，理由同 "?"——
        // 4px 的手绘折线只会糊成一团。
        const zs = [{ x: 20, y: -8, size: 10 }, { x: 27, y: -18, size: 13 }, { x: 34, y: -30, size: 16 }]
        statics.push(h('g', { key: 'zzz', className: 'sr-lx-zzz' },
          zs.map((z, i) => h('text', {
            key: 'z' + i,
            className: 'sr-lx-z sr-lx-z' + i,
            x: r2(sk.head.x + z.x),
            y: r2(sk.head.y + z.y),
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            'font-size': z.size,
            'font-weight': 700,
          }, 'Z'))))
      }
      return h('svg', {
        className: 'sr-lx-stage',
        viewBox: '0 0 40 40',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 6.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        'data-sr-figure': tone,
        'data-sr-scene': 'desk',
      },
        h('g', {
          key: 'world',
          transform: 'translate(' + LX_CX + ' ' + LX_FLOOR + ') scale(' + LX_SCALE + ')',
        },
          // Legs behind the desk, in the reference's far colour.
          h('path', {
            key: 'legs',
            className: 'sr-lx-legs',
            stroke: 'currentColor',
            d: lxLine([sk.legL.hip, sk.legL.knee, sk.legL.foot])
              + lxLine([sk.legR.hip, sk.legR.knee, sk.legR.foot])
              + lxLine([sk.legL.hip, sk.legR.hip])
              + lxLine([sk.legL.hip, sk.legL.foot]),
          }),
          h('path', {
            key: 'trunk',
            className: 'sr-lx-trunk',
            stroke: 'currentColor',
            d: lxLine([sk.hip, sk.neckTop])
              + lxLine([sk.shL, sk.shR])
              // Stop at the rim. The reference fills the head disc with the
              // background colour, which is what hides the neck inside it; a
              // hollow head has to be met, not overdrawn.
              + lxLine([sk.neckTop, lxRim(sk.neckTop, sk.head, LX_RIG.headR)]),
          }),
          h('circle', {
            key: 'head',
            className: 'sr-lx-head',
            cx: Math.round(sk.head.x * 100) / 100,
            cy: Math.round(sk.head.y * 100) / 100,
            r: LX_RIG.headR,
            stroke: 'currentColor',
          }),
          launcherDesk(),
          launcherBook(),
          h('g', { key: 'arms', className: 'sr-lx-arms', stroke: 'currentColor' },
            h('path', { key: 'arm-l', d: lxLine(lxArmPts(sk.armL)) }),
            // Only the arm itself moves. A pen lying on the desk, the palm mark
            // and the "?" belong to the room, not to the gesture: putting them
            // in here made the pen wave whenever the hand did.
            statics,
            h('g', { key: 'moving', className: moving },
              h('path', { key: 'arm-r', d: lxLine(lxArmPts(sk.armR)) }),
              extras,
            ),
          ),
        ),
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
      // The rig is exported so tests can assert the derived rules instead of
      // hard-coding the numbers a second time.
      LX: {
        scale: LX_SCALE,
        floor: LX_FLOOR,
        cx: LX_CX,
        desk: LX_DESK,
        seat: LX_SEAT,
        page: LX_PAGE_Y,
        book: LX_BOOK,
        rig: LX_RIG,
      },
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
