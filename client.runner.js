/**
 * The background runner and the card scenes.
 *
 * Chunk `client.runner.js`. Canvas code only: the rig, the pose keys,
 * the lane, the frame pump and the two React canvas wrappers.
 */
window.__ModuleLoader__.load({
  id: '@you-renjun/dsh-session-radar',
  chunk: 'client.runner.js',
  factory() {
    // The loader calls chunk factories with its own require, not our env; the
    // shared environment was published by the entry before this chunk loaded.
    const env = window.__DSH_RADAR_ENV__
    const React = env.React
    const h = env.h
    /** Reduced-motion query, shared shape with the runner chunk's copy. */
    function prefersReducedMotion() {
      try {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
      } catch {
        return false
      }
    }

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
      // The gasping pose bends its elbows, so its arm is two bones rather
      // than one. The pair is longer than `arm` on purpose: the shoulder sits
      // 18-20 units from the knee when the spine folds, so two 12s leave
      // enough slack for a real elbow bend. At the old single-bone length the
      // arm was fully extended and the elbow angle collapsed to zero, which
      // is exactly the stiff look this rig exists to avoid. `arm` still
      // drives the running swing, which must stay a straight line.
      upperArm: 12,
      lowerArm: 12,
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
       * Two-bone IK: the arm solves to a point on the knee with a real elbow.
       *
       * Ported from the reference rig's `solveTwoBone`. The law of cosines
       * gives the elbow angle; the elbow is then placed off the
       * shoulder->target line by the bend sign, so the two arms can throw
       * their elbows outward instead of both collapsing inward.
       *
       * Returns the elbow as well as the hand, because the draw needs three
       * points now: a straight shoulder->knee line was what made the old
       * pose read as stiff rather than braced.
       */
      const armTo = (targetX, targetY, bend) => {
        const dx = targetX - shoulderX
        const dy = targetY - shoulderY
        const rawDistance = Math.hypot(dx, dy) || 1
        const upper = RUNNER_LIMB.upperArm * scale
        const lower = RUNNER_LIMB.lowerArm * scale
        // Clamp inside the reachable band: at or beyond full extension the
        // acos would go NaN and the elbow would fly off the figure.
        const distance = Math.min(Math.max(rawDistance, Math.abs(upper - lower) + 0.001), upper + lower - 0.001)
        const base = Math.atan2(dx, dy)
        const offset = Math.acos(
          Math.min(Math.max((upper * upper + distance * distance - lower * lower) / (2 * upper * distance), -1), 1),
        )
        const upperAngle = base + bend * offset
        const elbowX = shoulderX + Math.sin(upperAngle) * upper
        const elbowY = shoulderY + Math.cos(upperAngle) * upper
        // Clip the hand to the actual reach so a short arm stops on the knee
        // rather than overshooting past it.
        const reach = Math.min(rawDistance, upper + lower)
        const handX = shoulderX + (dx / rawDistance) * reach
        const handY = shoulderY + (dy / rawDistance) * reach
        return { elbowX, elbowY, x: handX, y: handY }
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
      // Running swings the arms; gasping plants the hands on the knees. The
      // bend signs are opposite so the two elbows splay outward: solving both
      // the same way folds them into the body and the pose goes slack.
      const armFEnd = mode === 'gasp' ? armTo(legF.midX, legF.midY, -1) : arm(pose.armF)
      const armBEnd = mode === 'gasp' ? armTo(legB.midX, legB.midY, 1) : arm(pose.armB)

      // Far limbs first, thinner and dimmer, so the near ones read as in front.
      // Widths are the 1.5/2.1/2.6 set raised by 40%: at 60px the default
      // figure read as a wire outline. The ratio between the three stays as
      // it was, so the near/far depth cue survives the extra weight.
      const farW = 2.1
      line(hipX, hipY, legB.midX, legB.midY, farInk, farW, baseAlpha)
      line(legB.midX, legB.midY, legB.endX, legB.endY, farInk, farW, baseAlpha)
      // A gasping arm has an elbow; a swinging arm is one straight bone and
      // reports none. One helper covers both so the two call sites below stay
      // identical apart from ink and weight.
      const drawArm = (end, colour, width) => {
        if (typeof end.elbowX === 'number') {
          line(shoulderX, shoulderY, end.elbowX, end.elbowY, colour, width, baseAlpha)
          line(end.elbowX, end.elbowY, end.x, end.y, colour, width, baseAlpha)
        } else {
          line(shoulderX, shoulderY, end.x, end.y, colour, width, baseAlpha)
        }
      }
      drawArm(armBEnd, farInk, farW)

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
      drawArm(armFEnd, ink, 2.9)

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

    /** Structural record guard shared with the state chunk (kept local so
     *  this chunk stays independent of load order). */
    function isRecord(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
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
    return { canvasColor, RUNNER_CROSS_SECONDS, RUNNER_START_GAP, runnerPose, cardScenes, cardArt, RunnerCanvas, FightCanvas, runnerCanvases }
  },
})
