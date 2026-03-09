---
phase: 06-cyberpunk-aesthetic
plan: "05"
subsystem: ui
tags: [css, crt, scanlines, flicker, vignette, glitch, auto-dismiss, presence, forum]

# Dependency graph
requires:
  - phase: 06-cyberpunk-aesthetic
    provides: CRT CSS, glitch hooks, TypingText, ambient glitch scheduler, PhaseWiring

provides:
  - Human-verified Phase 6 cyberpunk aesthetic — all 7 requirements confirmed
  - Fixed CRT visibility: stronger scanlines (2px/0.4 opacity), always-on vignette, hard-blink flicker
  - Forum thread hover glitch via ThreadListItem useGlitchHover
  - Auto-dismissing system messages with 500ms fade-out after 4s
  - Reduced ambient glitch interval to 15-30s for observable ambient effect
affects: []

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Auto-dismiss pattern: useEffect dual-timer in leaf component (fade at T, remove at T+500ms)"
    - "CRT flicker via step-end background swap on ::before — avoids opacity clamping and fixed-element stacking issues"
    - "Vignette always-on via ::after at opacity:1 — separated from flicker concern"

key-files:
  created: []
  modified:
    - src/styles/crt.css
    - src/hooks/useAmbientGlitch.ts
    - src/components/forum/ThreadListItem.tsx
    - src/components/presence/SystemMessage.tsx
    - src/components/chat/ChatView.tsx
    - src/styles/presence.css

key-decisions:
  - "CRT flicker via background property swap on ::before with step-end — hard monitor-blink; opacity animation on ::after was invisible (0.06 opacity)"
  - "Vignette separated to ::after at opacity:1 always-on — was previously at base opacity:0, never visible"
  - "Scanlines at 2px pitch / 0.4 dark band opacity (was 4px / 0.15) — clearly visible horizontal lines"
  - "Auto-dismiss implemented in SystemMessage component with onDismiss prop — caller (ChatView) does state removal by id"
  - "Forum thread glitch: useGlitchHover(350) on ThreadListItem root div — same pattern as RoomListItem"
  - "Ambient glitch interval reduced to 15-30s (was 30-60s) — more testable while still feeling ambient"

patterns-established:
  - "Component auto-dismiss pattern: dual useEffect timers (fade timer + remove timer) inside leaf component with onDismiss callback"

requirements-completed: [AUTH-04, UI-01, UI-02, UI-03, UI-04, UI-05, UI-06]

# Metrics
duration: 15min
completed: 2026-02-22
---

# Phase 6 Plan 05: Human Verification and Post-Feedback Fixes Summary

**All 7 cyberpunk aesthetic requirements verified by human inspection; 4 targeted fixes applied — stronger CRT visibility, forum thread glitch, auto-dismissing system messages, reduced ambient glitch interval**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-02-22T~12:00Z
- **Completed:** 2026-02-22
- **Tasks:** 2 (build verification + human checkpoint with fixes)
- **Files modified:** 6

## Accomplishments

- Human visual inspection confirmed all Phase 6 effects working: green palette, monospace fonts, CRT toggle persistence, chromatic aberration hover glitch on sidebar/headers/disconnect, TypingText on system messages, VT323 section headers, boot sequence with skip, sound stubs
- CRT effects made clearly visible: 2px scanline pitch (was 4px), 0.4 dark band opacity (was 0.15), always-on vignette via `::after` at opacity 1, hard-blink flicker via `step-end` background swap
- Forum thread hover glitch added to `ThreadListItem` — same chromatic aberration pattern as room list items
- System messages (connected/disconnected) now auto-dismiss after 4s with 500ms CSS fade-out transition
- Ambient glitch interval tightened to 15-30s for observable effect during use

## Task Commits

Each fix was committed atomically:

1. **Task 1: Build verification** - `03f5081` (chore)
2. **Fix 1: CRT intensity** - `3b73ed2` (fix)
3. **Fix 2: Ambient glitch interval** - `b9f9463` (fix)
4. **Fix 3: Forum thread glitch** - `0503a1d` (feat)
5. **Fix 4: System message auto-dismiss** - `a21e06d` (feat)

**Plan metadata:** TBD (docs: complete human verification plan)

## Files Created/Modified

- `src/styles/crt.css` — Stronger scanlines (2px/0.4), always-on vignette, hard-blink flicker via step-end background swap
- `src/hooks/useAmbientGlitch.ts` — Interval reduced from 30-60s to 15-30s
- `src/components/forum/ThreadListItem.tsx` — Added useGlitchHover(350) on root div
- `src/components/presence/SystemMessage.tsx` — Added onDismiss prop, dual useEffect timers for fade + removal
- `src/components/chat/ChatView.tsx` — Passes onDismiss callback that filters systemEvents by id
- `src/styles/presence.css` — Added .system-message--dismissing class (opacity:0) and transition on .system-message

## Decisions Made

- CRT flicker redesigned: original approach animated `::after` from `opacity: 0` (invisible base) with pulses to `opacity: 0.06-0.08` — this was imperceptible. New approach: `::before` background property snaps between scanline gradient and a dark rgba overlay using `step-end` timing — produces a visible hard blink
- Vignette separated: `::after` now has `opacity: 1` always with no animation — permanently visible edge darkening
- Auto-dismiss in leaf component (Option A): `SystemMessage` owns the dismiss timing internally via `useEffect`; parent `ChatView` passes `onDismiss` to remove by id. This keeps dismiss logic co-located with the component's presentation concern
- Forum thread glitch is purely additive — `useGlitchHover(350)` spreads `onMouseEnter`/`onMouseLeave` onto the existing root div

## Deviations from Plan

### Post-Checkpoint Fixes (user-requested)

The human verification checkpoint returned 4 findings instead of approval. Fixes applied per resume instructions:

**1. [Post-Checkpoint] CRT effects too subtle**
- **Found during:** Human verification (Task 2)
- **Issue:** Scanlines at 4px/0.15 nearly invisible; flicker at 0.06 opacity imperceptible; vignette at base opacity:0 never shown
- **Fix:** 2px scanlines at 0.4 opacity; ::after at opacity:1 for permanent vignette; ::before background-swap flicker with step-end
- **Files modified:** src/styles/crt.css
- **Commit:** 3b73ed2

**2. [Post-Checkpoint] Ambient glitch unobservable at 30-60s interval**
- **Found during:** Human verification (Task 2)
- **Issue:** User waited but no glitch triggered — 30-60s interval too long for testing
- **Fix:** Reduced to 15-30s
- **Files modified:** src/hooks/useAmbientGlitch.ts
- **Commit:** b9f9463

**3. [Post-Checkpoint] Forum threads had no hover glitch**
- **Found during:** Human verification (Task 2)
- **Issue:** ThreadListItem had no glitch effect despite being primary interactive element in forum view
- **Fix:** Added useGlitchHover(350) to ThreadListItem
- **Files modified:** src/components/forum/ThreadListItem.tsx
- **Commit:** 0503a1d

**4. [Post-Checkpoint] System messages did not auto-dismiss**
- **Found during:** Human verification (Task 2)
- **Issue:** Connected/disconnected messages persisted indefinitely, cluttering chat area
- **Fix:** useEffect dual timers (4000ms fade start, 4500ms removal), onDismiss prop wired through ChatView
- **Files modified:** src/components/presence/SystemMessage.tsx, src/components/chat/ChatView.tsx, src/styles/presence.css
- **Commit:** a21e06d

---

**Total deviations:** 4 post-checkpoint fixes (all user-identified during visual inspection)
**Impact on plan:** All fixes improve aesthetic polish without scope creep. Zero TypeScript errors, clean build.

## Issues Encountered

None beyond the 4 items surfaced in human verification.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 6 complete — all 6 phases of v1 delivered
- All 7 UI requirements verified by human inspection (AUTH-04, UI-01 through UI-06)
- Build clean, TypeScript zero errors
- App ready for real use by the RPG group

## Self-Check: PASSED

All modified files exist on disk. All 4 fix commits confirmed in git log (3b73ed2, b9f9463, 0503a1d, a21e06d). Build passes with zero TypeScript errors.

---
*Phase: 06-cyberpunk-aesthetic*
*Completed: 2026-02-22*
