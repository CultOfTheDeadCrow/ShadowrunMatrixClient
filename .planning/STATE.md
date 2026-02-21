# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-21)

**Core value:** Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface that makes the RPG group's out-of-game coordination feel in-world.
**Current focus:** Phase 2: Text Chat Core

## Current Position

Phase: 2 of 6 (Text Chat Core)
Plan: 2 of 3 in current phase
Status: In Progress
Last activity: 2026-02-21 — Completed plan 02-02

Progress: [███░░░░░░░] 25%

## Performance Metrics

**Velocity:**
- Total plans completed: 5
- Average duration: 241 sec
- Total execution time: 0.34 hours

**By Phase:**

| Phase | Plans | Total    | Avg/Plan |
|-------|-------|----------|----------|
| 01    | 3     | 877 sec  | 292 sec  |
| 02    | 2     | 330 sec  | 165 sec  |

**Recent Executions:**

| Plan         | Duration | Tasks | Files |
|--------------|----------|-------|-------|
| Phase 01 P02 | 181 sec  | 2     | 9     |
| Phase 01 P03 | 693 sec  | 3     | 11    |
| Phase 02 P01 | 152 sec  | 2     | 6     |
| Phase 02 P02 | 178 sec  | 3     | 10    |

**Recent Trend:**
- Last 3 plans: 341 sec avg
- Trend: Improving velocity

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Custom state event for room types (`net.shadownet.room_type`) — more robust than naming conventions
- Single voice room (not per-room voice) — simpler signaling, matches group's use case
- WebRTC mesh with Matrix signaling — avoids external dependencies, works for ≤8 peers
- Zustand over React Context — lightweight, less boilerplate for cross-component state
- Theatrical boot-sequence login — sets the tone immediately, immersion starts at login
- Module-level singleton for Matrix client — simpler lifecycle, avoids React render cycles (01-01)
- Map SDK SyncState to custom SyncStatus — type safety and SDK version isolation (01-01)
- Persist isAuthenticated boolean — faster checks without computing from nulls (01-01)
- Graceful BroadcastChannel degradation — ensures browser compatibility (01-01)
- [Phase 01]: Used react-type-animation for ASCII banner (efficient for complex multi-line animations)
- [Phase 01]: Custom TypingText component for simple single-line boot sequence (lightweight, reusable)
- [Phase 01]: Auto-retry network failures 12 times (60s) before manual intervention required (01-02)
- [Phase 01]: Room type grouping via net.shadowrun.room_type custom state event (more robust than naming conventions) (01-03)
- [Phase 01]: Conditional React rendering for routes instead of react-router (simpler for this app structure) (01-03)
- [Phase 01]: Connection overlay auto-dismisses when syncState returns to SYNCING (no manual close needed) (01-03)
- [Phase 02]: Real-time sync via RoomEvent.Timeline listener with proper cleanup
- [Phase 02]: Optimistic UI for sent messages with temp IDs before server confirmation
- [Phase 02]: Deterministic user colors using hash-to-HSL for consistent visual identity
- [Phase 02]: Message grouping: same sender + 5min window for visual clarity
- [Phase 02]: Typing notifications debounced to 3 second intervals to reduce server load

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

## Session Continuity

Last session: 2026-02-21T16:56:55Z
Stopped at: Completed 02-02-PLAN.md (Chat UI Components)
Resume file: None

---
*Last updated: 2026-02-21*
