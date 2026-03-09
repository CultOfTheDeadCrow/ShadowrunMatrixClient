---
phase: 03-chat-polish-presence
plan: 01
subsystem: ui
tags: [zustand, matrix-js-sdk, css, presence, typescript]

# Dependency graph
requires:
  - phase: 02-real-time-chat
    provides: Matrix client singleton, Zustand store patterns, room types

provides:
  - PresenceState type (online/busy/unavailable/offline) with glow class mapping
  - Matrix SDK presence helpers (getUserPresence, setUserPresence, getRoomMembersWithPresence, getOnlineMemberCount)
  - Zustand presence store (isMemberPanelVisible, ownPresence, toggleMemberPanel, setOwnPresence, reset)
  - Phosphor-style CSS glow effects for all 4 presence states with 0.5s transitions
  - Member panel slide-in CSS with all supporting UI styles

affects:
  - 03-02 (member panel UI components consume these types, helpers, store, and CSS)
  - future phases using presence state

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Optimistic UI update: store state set before async SDK call
    - SetPresence enum mapping: busy -> unavailable for Matrix SDK compatibility
    - PresenceState as local extension over Matrix's 3-state enum

key-files:
  created:
    - src/types/presence.ts
    - src/lib/matrix/presence.ts
    - src/stores/presence-store.ts
    - src/styles/presence.css
  modified:
    - src/App.tsx

key-decisions:
  - "Map 'busy' to SetPresence.Unavailable for SDK calls — Matrix protocol only supports online/unavailable/offline natively"
  - "Track 'busy' locally in PresenceStore as distinct state for UI differentiation (red glow vs amber)"
  - "Glow applied to member names not dots or labels — per user decision from research phase"
  - "Member panel slides in from right as absolute-positioned overlay with z-index 10"

patterns-established:
  - "Presence CSS: glow via text-shadow only, 0.5s ease transition on all presence state classes"
  - "Presence store: optimistic update pattern — set store first, then fire async SDK call"

requirements-completed: [PRES-01, PRES-02]

# Metrics
duration: 2min
completed: 2026-02-22
---

# Phase 3 Plan 01: Presence Foundation Summary

**Phosphor-glow presence system with 4 states, Matrix SDK helpers, Zustand store with optimistic updates, and slide-in member panel CSS**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-22T06:57:12Z
- **Completed:** 2026-02-22T06:59:06Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- Defined presence type system (PresenceState, PresenceGlowClass, MemberWithPresence) with glow mapping and section ordering
- Implemented Matrix SDK presence helpers with proper SetPresence enum mapping and graceful error handling
- Created Zustand presence store following existing project patterns, with optimistic updates for own presence
- Built complete presence CSS: 4 glow classes with colored phosphor effects and 0.5s smooth transitions, member panel slide-in animation, toggle button, selector, and system message styles

## Task Commits

Each task was committed atomically:

1. **Task 1: Create presence types, Matrix SDK helpers, and Zustand store** - `7662fe8` (feat)
2. **Task 2: Create presence CSS with glow effects and member panel styles** - `841fafd` (feat)

**Plan metadata:** (docs commit — created after summary)

## Files Created/Modified

- `src/types/presence.ts` - PresenceState, PresenceGlowClass, MemberWithPresence, getPresenceGlowClass, PRESENCE_SECTION_ORDER, PRESENCE_SECTION_LABELS, getRoleLabel
- `src/lib/matrix/presence.ts` - getUserPresence, setUserPresence (with busy->unavailable mapping), getRoomMembersWithPresence, getOnlineMemberCount
- `src/stores/presence-store.ts` - Zustand store: isMemberPanelVisible, ownPresence, toggleMemberPanel, setMemberPanelVisible, setOwnPresence, reset
- `src/styles/presence.css` - glow-online (#00ff41), glow-busy (#ff4444), glow-unavailable (#ffaa00), glow-offline (dim), member panel, toggle button, selector, system message, online count
- `src/App.tsx` - Added presence.css import after chat.css

## Decisions Made

- **busy -> unavailable for Matrix SDK**: Matrix's `SetPresence` enum only has `Online`, `Unavailable`, `Offline`. We track `busy` locally in the store/types for a distinct red glow UI state, but sync it as `unavailable` to the server.
- **Glow on names, not dots**: Per user decision from research phase, glow effects are applied to member names (text-shadow) rather than indicator dots or section labels.
- **Optimistic updates**: `setOwnPresence` immediately updates the Zustand store state, then fires the async SDK call. Errors are caught and logged but don't revert the UI (consistent with Phase 2 messaging patterns).

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None. TypeScript check passed zero errors on first attempt. Build succeeded cleanly.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- All foundation types, helpers, store, and CSS are ready for Plan 02 (member panel UI components)
- No blockers. Plan 02 can immediately import from all 4 files created here.

---
*Phase: 03-chat-polish-presence*
*Completed: 2026-02-22*
