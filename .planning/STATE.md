# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-21)

**Core value:** Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface that makes the RPG group's out-of-game coordination feel in-world.
**Current focus:** Phase 3: Chat Polish & Presence

## Current Position

Phase: 3 of 6 (Chat Polish & Presence)
Plan: 2 of 2 in current phase (checkpoint: awaiting human verify)
Status: Phase 3 In Progress — Plan 03-02 tasks complete, checkpoint Task 3 pending
Last activity: 2026-02-22 — Completed plan 03-02 tasks 1-2 (Presence UI Components)

Progress: [█████░░░░░] 43%

## Performance Metrics

**Velocity:**
- Total plans completed: 7
- Average duration: 199 sec
- Total execution time: 0.39 hours

**By Phase:**

| Phase | Plans | Total    | Avg/Plan |
|-------|-------|----------|----------|
| 01    | 3     | 877 sec  | 292 sec  |
| 02    | 3     | 1230 sec | 410 sec  |
| 03    | 2     | 278 sec  | 139 sec  |

**Recent Executions:**

| Plan         | Duration | Tasks | Files |
|--------------|----------|-------|-------|
| Phase 02 P02 | 178 sec  | 3     | 10    |
| Phase 02 P03 | 900 sec  | 3     | 12    |
| Phase 03 P01 | 114 sec  | 2     | 5     |
| Phase 03 P02 | 164 sec  | 2     | 10    |

**Recent Trend:**
- Last 3 plans: 393 sec avg
- Trend: Plan 03-02 was fast (all component creation, no external deps)

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Custom state event for room types (`net.shadownet.room_type`) — more robust than naming conventions
- Single voice room (not per-room voice) — simpler signaling, matches group's use case
- WebRTC mesh with Matrix signaling — avoids external dependencies, works for <=8 peers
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
- [Phase 02]: Scroll-event threshold (100px) for backward pagination instead of IntersectionObserver (02-03)
- [Phase 02]: Global RoomEvent.Timeline listener for cross-room unread tracking (02-03)
- [Phase 02]: Unread dot indicator (not count) per user decision (02-03)
- [Phase 02]: Grid layout for chat area to prevent status bar / composer overlap (02-03)
- [Phase 03]: Map 'busy' to SetPresence.Unavailable for Matrix SDK — track locally as distinct red-glow state (03-01)
- [Phase 03]: Glow effects applied to member names via text-shadow, not indicator dots (03-01)
- [Phase 03]: Optimistic presence update — set store immediately, then async SDK sync (03-01)
- [Phase 03]: System messages stored as local state in ChatView (not message store) — avoids modifying Matrix event pipeline
- [Phase 03]: PresenceGlow wraps sender names in MessageItem for live presence awareness in conversation thread

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

## Session Continuity

Last session: 2026-02-22T07:04:43Z
Stopped at: Checkpoint (03-02 Task 3) — human verify presence UI, member panel, and online counts
Resume file: None

---
*Last updated: 2026-02-22 07:04:43Z*
