/**
 * The panel stylesheet, one template literal.
 *
 * This file registers itself as a package-local chunk
 * (`client.css.js`) and exports its one constant through the factory
 * return value. The main bundle pulls it with require.async and injects
 * the string once at materialization, so the rules stay owned by the
 * plugin and disappear with it.
 */
window.__ModuleLoader__.load({
  id: '@you-renjun/dsh-session-radar',
  chunk: 'client.css.js',
  factory() {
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
/* The close affordance is icon-only, so it is squared to the same height as
   the text buttons beside it instead of shrinking to the glyph's 14px. */
[data-dsh-session-radar] .sr-button.sr-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 26px;
  padding: 0;
  color: var(--dsw-alias-label-secondary);
}
[data-dsh-session-radar] .sr-button.sr-close:hover:not(:disabled) {
  border-color: var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-state-error-primary);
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
  font-size: 14px;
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
  font-size: 16px;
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
   stay crisp when scaled and inherit their colour from the host theme. */
/* 16px is the house size for every status glyph. It is set on the base class,
   not per call site, so the callers keep passing a size for the SVG attribute
   (a valid standalone fallback) and the stylesheet still wins in the DOM. */
[data-dsh-session-radar] .sr-ig {
  flex: none;
  display: block;
  width: 16px;
  height: 16px;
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
  font-size: 14px;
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
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  font-size: 14px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
[data-dsh-session-radar] .sr-row-status {
  flex: none;
}
/* The interpunct is drawn here rather than baked into the folder string so
   that the flex gap, not a space character's width, controls the distance
   from the status word. */
[data-dsh-session-radar] .sr-row-folder {
  display: inline-flex;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
[data-dsh-session-radar] .sr-row-folder::before {
  content: '·';
  flex: none;
  margin-right: 6px;
  opacity: 0.6;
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

/* ---- the notification deck --------------------------------------------
   This block lives outside the panel subtree on purpose: the deck is mounted
   into the shell's overlay layer, which the shell owns, so every rule is
   scoped to the data-sr-launcher attribute and prefixed sr-nt-. Reusing the
   panel selectors would style the deck from the panel's rules and leave it
   naked whenever the panel is closed -- which is exactly when it matters.

   Nothing here is positioned relative to the conversation header any more.
   The deck is a viewport-level stack at the top right; see the shell.overlay
   registration in client.js for why. */
[data-sr-launcher] {
  --sr-nt-ease: cubic-bezier(0.16, 1, 0.3, 1);
  /* The gap between stacked cards, and the height reserved at the top for the
     frame chrome. Both are read by the offset maths below. */
  --sr-nt-gap: 8px;
  /* Fallback only: the deck measures the conversation header on mount and
     writes the real value here (see the layout effect in client.js). The
     shell's own --dsh-frame-* variables are empty on the web build, so they
     cannot be relied on. */
  --sr-nt-top: max(12px, var(--dsh-frame-overlay-top, 12px));
  position: fixed;
  top: var(--sr-nt-top);
  right: 12px;
  /* The overlay layer is pointer-events: none with children re-enabled, so the
     deck's own box must not swallow clicks on the page behind it. */
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--sr-nt-gap);
  width: 320px;
  max-width: calc(100vw - 24px);
  pointer-events: none;
  z-index: 30;
}
[data-sr-launcher] > * {
  pointer-events: auto;
}
/* The loose cards. This is a plain flex column, not an absolutely-positioned
   stack: flex already resolves "each card sits below the previous one", and
   because every card is its own element the browser reflows the column for
   free when one arrives or leaves. The offsets an antd-style implementation
   computes by hand are what flexbox is doing here, done by the engine. */
[data-sr-launcher] .sr-nt-stack {
  display: flex;
  flex-direction: column;
  gap: var(--sr-nt-gap);
  width: 100%;
}
/* One card per session. The whole card is the affordance -- there is no
   button inside it, because the card IS the button. */
[data-sr-launcher] .sr-nt-card {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px 10px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  /* A hairline of the status colour on the leading edge, so the deck reads
     top-to-bottom as a status list without any card having to shout. */
  border-left: 3px solid var(--sr-nt-tone, var(--dsw-alias-brand-primary));
  border-radius: 10px;
  background: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2));
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: var(--dsw-elevation-panel, 0 10px 28px rgba(0, 0, 0, 0.32));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  /* Only transform and opacity animate: the stack must never trigger layout
     work of its own while the page underneath is being read. */
  transition:
    opacity 0.18s var(--sr-nt-ease),
    transform 0.18s var(--sr-nt-ease),
    background 0.12s ease,
    border-color 0.12s ease;
  animation: dsh-sr-nt-in 0.26s var(--sr-nt-ease) both;
}
@keyframes dsh-sr-nt-in {
  from { opacity: 0; transform: translateX(18px) scale(0.985); }
  to { opacity: 1; transform: none; }
}
[data-sr-launcher] .sr-nt-card:hover {
  border-color: color-mix(in srgb, var(--sr-nt-tone, var(--dsw-alias-brand-primary)) 55%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--sr-nt-tone, var(--dsw-alias-brand-primary)) 7%, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2)));
}
[data-sr-launcher] .sr-nt-card:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
/* The tone belongs to the card, and the figure inside inherits it: one status
   colour per notification, never a shared deck tint. */
[data-sr-launcher] .sr-nt-card[data-sr-status='running'],
[data-sr-launcher] .sr-nt-card[data-sr-status='unread'] {
  --sr-nt-tone: var(--dsw-alias-state-success-primary);
}
[data-sr-launcher] .sr-nt-card[data-sr-status='pending'] {
  --sr-nt-tone: var(--dsw-alias-state-warn-primary);
}
[data-sr-launcher] .sr-nt-figure {
  display: block;
  flex: none;
  width: 40px;
  height: 40px;
  color: var(--sr-nt-tone, var(--dsw-alias-brand-primary));
}
[data-sr-launcher] .sr-nt-figure svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
[data-sr-launcher] .sr-nt-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
[data-sr-launcher] .sr-nt-status {
  align-self: flex-start;
  flex: none;
  padding: 1px 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--sr-nt-tone, var(--dsw-alias-brand-primary)) 16%, transparent);
  color: var(--sr-nt-tone, var(--dsw-alias-brand-primary));
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1.5;
}
/* Status tag, then the discriminator on the same line. The tag keeps its
   size; the suffix takes the rest of the row and truncates, because a long
   workspace name is still more useful than a clipped status. */
[data-sr-launcher] .sr-nt-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
[data-sr-launcher] .sr-nt-title {
  overflow: hidden;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-sr-launcher] .sr-nt-suffix {
  overflow: hidden;
  min-width: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-sr-launcher] .sr-nt-meta {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
/* ---- the fold ----------------------------------------------------------
   Everything past the fifth card. Collapsed it is a single line ("and 7
   more"); expanded it opens into a scrollable list of compact rows, which is
   a different shape from the loose cards above on purpose -- the cards are
   "deal with me now", the list is "here is the backlog". */
[data-sr-launcher] .sr-nt-more {
  width: 100%;
}
[data-sr-launcher] .sr-nt-more-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 12px;
  border: 1px dashed var(--dsw-alias-border-l2);
  border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  transition: border-color 0.12s ease, color 0.12s ease;
}
[data-sr-launcher] .sr-nt-more-btn:hover {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary);
}
[data-sr-launcher] .sr-nt-more-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
[data-sr-launcher] .sr-nt-more-label {
  font-variant-numeric: tabular-nums;
}
[data-sr-launcher] .sr-nt-more-chevron {
  flex: none;
  width: 8px;
  height: 8px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
  transition: transform 0.2s var(--sr-nt-ease), translate 0.2s var(--sr-nt-ease);
}
[data-sr-launcher] .sr-nt-more[data-sr-more] .sr-nt-more-chevron {
  transform: translateY(2px) rotate(-135deg);
}
/* 0fr -> 1fr is the height animation with no measurement: the browser
   resolves the row's real height itself. This is a one-track grid whose row
   is the thing being animated. */
[data-sr-launcher] .sr-nt-fold {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.24s var(--sr-nt-ease);
}
[data-sr-launcher] .sr-nt-more[data-sr-more] .sr-nt-fold {
  grid-template-rows: 1fr;
}
[data-sr-launcher] .sr-nt-fold-inner {
  overflow: hidden;
}
[data-sr-launcher] .sr-nt-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin: 6px 0 0;
  padding: 4px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2));
  box-shadow: var(--dsw-elevation-panel, 0 10px 28px rgba(0, 0, 0, 0.32));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  list-style: none;
  max-height: 240px;
  overflow-y: auto;
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
}
[data-sr-launcher] .sr-nt-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  padding: 5px 7px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background 0.1s ease, color 0.1s ease;
}
[data-sr-launcher] .sr-nt-item:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
[data-sr-launcher] .sr-nt-item:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}
[data-sr-launcher] .sr-nt-item-dot {
  flex: none;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--sr-nt-tone, var(--dsw-alias-brand-primary));
}
[data-sr-launcher] .sr-nt-item[data-sr-status='running'],
[data-sr-launcher] .sr-nt-item[data-sr-status='unread'] {
  --sr-nt-tone: var(--dsw-alias-state-success-primary);
}
[data-sr-launcher] .sr-nt-item[data-sr-status='pending'] {
  --sr-nt-tone: var(--dsw-alias-state-warn-primary);
}
[data-sr-launcher] .sr-nt-item-title {
  flex: 0 1 auto;
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-sr-launcher] .sr-nt-item-suffix {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
[data-sr-launcher] .sr-nt-item-status {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 10px;
}
/* The figure stage inside a card. Same 40x40 drawings the old entry used. */
[data-sr-launcher] .sr-lx-stage .sr-lx-figure {
  transform-box: fill-box;
  transform-origin: center bottom;
}
/* The three figures. Each keeps its loops short and its travel small: 40px is
   not enough room for a legible long animation, so the gait is implied by a
   bob plus two swinging limbs rather than by a full stride cycle. */
[data-sr-launcher] .sr-lx-runner {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: dsh-sr-lx-bob 0.82s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-leg-front {
  transform-box: fill-box;
  transform-origin: top center;
  animation: dsh-sr-lx-stride 0.82s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-leg-back {
  transform-box: fill-box;
  transform-origin: top center;
  animation: dsh-sr-lx-stride-back 0.82s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-arm-front {
  transform-box: fill-box;
  transform-origin: top left;
  animation: dsh-sr-lx-arm 0.82s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-arm-back {
  transform-box: fill-box;
  transform-origin: top left;
  animation: dsh-sr-lx-arm-back 0.82s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-speed {
  transform-box: fill-box;
  transform-origin: right center;
  animation: dsh-sr-lx-speed 0.82s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-blower {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: dsh-sr-lx-lean 3.4s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-blown {
  transform-box: fill-box;
  transform-origin: center;
  animation: dsh-sr-lx-blow 3.4s ease-out infinite;
}
[data-sr-launcher] .sr-lx-puff {
  transform-box: fill-box;
  transform-origin: center;
  animation: dsh-sr-lx-puff 3.4s ease-out infinite;
}
[data-sr-launcher] .sr-lx-puff-b {
  animation-delay: 0.28s;
}
[data-sr-launcher] .sr-lx-bow {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: dsh-sr-lx-wait 3.8s ease-in-out infinite;
}
[data-sr-launcher] .sr-lx-arm-out {
  transform-box: fill-box;
  transform-origin: left center;
  animation: dsh-sr-lx-offer 3.8s ease-in-out infinite;
}
@keyframes dsh-sr-lx-bob {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  25% { transform: translateY(-1.6px) rotate(-2deg); }
  50% { transform: translateY(0) rotate(0deg); }
  75% { transform: translateY(-1.6px) rotate(2deg); }
}
@keyframes dsh-sr-lx-stride {
  0%, 100% { transform: rotate(-16deg); }
  50% { transform: rotate(18deg); }
}
@keyframes dsh-sr-lx-stride-back {
  0%, 100% { transform: rotate(18deg); }
  50% { transform: rotate(-16deg); }
}
@keyframes dsh-sr-lx-arm {
  0%, 100% { transform: rotate(12deg); }
  50% { transform: rotate(-14deg); }
}
@keyframes dsh-sr-lx-arm-back {
  0%, 100% { transform: rotate(-14deg); }
  50% { transform: rotate(12deg); }
}
@keyframes dsh-sr-lx-speed {
  0%, 100% { opacity: 0.25; transform: scaleX(0.6); }
  40% { opacity: 0.85; transform: scaleX(1); }
}
@keyframes dsh-sr-lx-lean {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  30% { transform: rotate(-3deg) translateX(0.6px); }
  55% { transform: rotate(-1deg) translateX(0.2px); }
}
/* The ring is born at the lips, not beside them: it starts at a third of its
   size exactly on the mouth and grows outward, so the cycle has no seam. */
@keyframes dsh-sr-lx-blow {
  0%, 26% { opacity: 0; transform: translateX(-5.4px) scale(0.26); }
  34% { opacity: 0.85; transform: translateX(-4.4px) scale(0.5); }
  62% { opacity: 0.5; transform: translateX(1.2px) scale(1); }
  92%, 100% { opacity: 0; transform: translateX(3.8px) scale(1.3); }
}
@keyframes dsh-sr-lx-puff {
  0%, 28% { opacity: 0; transform: translateX(0) scale(0.4); }
  40% { opacity: 0.9; transform: translateX(0.6px) scale(1); }
  72%, 100% { opacity: 0; transform: translateX(4px) scale(0.7); }
}
@keyframes dsh-sr-lx-wait {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-0.8px); }
}
@keyframes dsh-sr-lx-offer {
  0%, 100% { transform: rotate(0deg); }
  45% { transform: rotate(-5deg); }
  60% { transform: rotate(1.5deg); }
}
[data-sr-launcher] .sr-lx-stage .sr-lx-ground {
  opacity: 0.3;
}
[data-sr-launcher] .sr-lx-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  padding: 7px 6px 1px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
[data-sr-launcher] .sr-lx-open {
  flex: 1 1 auto;
  padding: 5px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--sr-lx-ink);
  font: inherit;
  font-size: 11px;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.12s ease, color 0.12s ease;
}
[data-sr-launcher] .sr-lx-open:hover {
  border-color: var(--sr-lx-tone);
  color: var(--sr-lx-tone);
}
[data-sr-launcher] .sr-lx-open:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
/* The card's own dismissal. A floating card that can only be closed by
   clicking somewhere else feels stuck, so it carries the exit itself. */
[data-sr-launcher] .sr-lx-dismiss {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--sr-lx-quiet);
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}
[data-sr-launcher] .sr-lx-dismiss:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--sr-lx-ink);
}
[data-sr-launcher] .sr-lx-dismiss:focus-visible {
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
/* Reduced motion: the card still opens and closes, it just arrives. The ping
   stops entirely -- it is decoration, and decoration is what this preference
   is about. */
@media (prefers-reduced-motion: reduce) {
  [data-sr-launcher] .sr-nt-card,
  [data-sr-launcher] .sr-nt-more-btn,
  [data-sr-launcher] .sr-nt-fold,
  [data-sr-launcher] .sr-nt-item {
    transition: none;
  }
  /* The card still arrives, it just arrives: no slide, no fade. */
  [data-sr-launcher] .sr-nt-card {
    animation: none;
  }
  /* The figures stop mid-gesture rather than disappearing: the card still has
     to say which state it is in, and the stopped pose is that answer. */
  [data-sr-launcher] .sr-lx-runner,
  [data-sr-launcher] .sr-lx-leg-front,
  [data-sr-launcher] .sr-lx-leg-back,
  [data-sr-launcher] .sr-lx-arm-front,
  [data-sr-launcher] .sr-lx-arm-back,
  [data-sr-launcher] .sr-lx-speed,
  [data-sr-launcher] .sr-lx-blower,
  [data-sr-launcher] .sr-lx-blown,
  [data-sr-launcher] .sr-lx-puff,
  [data-sr-launcher] .sr-lx-bow,
  [data-sr-launcher] .sr-lx-arm-out {
    animation: none;
  }
  [data-sr-launcher] .sr-lx-blown {
    opacity: 0.55;
  }
}
`

    /**
     * Subscribe a React component to one observable snapshot.
     * @param observable - `{ subscribe, getSnapshot }`.
     * @returns the current snapshot.
     */
    return { CSS }
  },
})
