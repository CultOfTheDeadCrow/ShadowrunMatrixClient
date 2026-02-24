---
phase: 08-message-management
plan: "02"
subsystem: ui
tags: [matrix-js-sdk, zustand, react-hooks, real-time, edit, redaction, timeline]

# Dependency graph
requires:
  - phase: 08-01
    provides: applyEdit and applyRedaction store actions, DisplayMessage types with isEdited/isRedacted fields
provides:
  - m.replace events routed to applyEdit before the sender filter in useRoomTimeline
  - RoomEvent.Redaction listener in useRoomTimeline calling applyRedaction
  - loadInitialTimeline applies isRedacted and isEdited from SDK aggregated state on room load
affects: [08-03, 08-04, any phase reading message timeline state]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "m.replace check before sender filter — edit confirmations for own messages must bypass the sender dedup filter"
    - "RoomEvent.Redaction is a separate event from RoomEvent.Timeline — requires a dedicated listener with explicit cleanup"
    - "event.isRedacted() and event.replacingEvent() as SDK aggregation entry points in loadInitialTimeline"

key-files:
  created: []
  modified:
    - src/hooks/useRoomTimeline.ts
    - src/lib/matrix/messaging.ts

key-decisions:
  - "m.replace routing must happen before the sender filter — own edit events have msgtype m.text + sender === userId so the filter drops them without the early check"
  - "RoomEvent.Redaction uses event.getAssociatedId() to get the ID of the event being redacted (not the redaction event itself)"
  - "loadInitialTimeline: isRedacted trumps isEdited — if both apply (edge case), isEdited is set false to avoid showing both indicators"
  - "event.replacingEvent() uses SDK aggregated body via event.getContent().body — not the m.new_content field (SDK handles aggregation internally)"

patterns-established:
  - "Event routing guard pattern: check m.relates_to.rel_type before any sender/type filters in timeline handlers"
  - "Dual listener cleanup: always cleanup both RoomEvent.Timeline and RoomEvent.Redaction in the same useEffect return"

requirements-completed: [MSG-01, MSG-02, MSG-03, MSG-04, MSG-05]

# Metrics
duration: 2min
completed: 2026-02-24
---

# Phase 8 Plan 02: Message Management Event Routing Summary

**Fixed two silent bugs: own m.replace events now route to applyEdit before the sender filter, and a dedicated RoomEvent.Redaction listener applies redactions in real-time; loadInitialTimeline applies edit and redaction state from SDK aggregation on room load.**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-24T06:59:17Z
- **Completed:** 2026-02-24T07:00:45Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Fixed silent bug where own `m.replace` edit-confirmation events were dropped by the sender filter in `handleTimeline` — m.replace check now runs before the filter
- Added `RoomEvent.Redaction` listener in `useRoomTimeline` with proper cleanup, routing real-time redactions to `applyRedaction` via `event.getAssociatedId()`
- Extended `loadInitialTimeline` to detect redacted events (`event.isRedacted()`) and edited events (`event.replacingEvent()`) using SDK aggregation, setting `isRedacted`/`isEdited` flags correctly on room load

## Task Commits

Each task was committed atomically:

1. **Task 1: Fix useRoomTimeline — m.replace routing and RoomEvent.Redaction listener** - `9e336ab` (fix)
2. **Task 2: Extend loadInitialTimeline to apply edits and redactions on room load** - `d5a0ed4` (fix)

**Plan metadata:** (docs commit — recorded below)

## Files Created/Modified

- `src/hooks/useRoomTimeline.ts` — Added applyEdit/applyRedaction selectors; m.replace routing before sender filter; RoomEvent.Redaction listener; updated cleanup and dependency array
- `src/lib/matrix/messaging.ts` — Added isRedacted/isEdited detection block in loadInitialTimeline using SDK event.isRedacted() and event.replacingEvent()

## Decisions Made

- m.replace check must precede the sender filter because own edit confirmations have `msgtype: 'm.text'` and `sender === userId`, causing them to be silently dropped
- `event.getAssociatedId()` returns the ID of the event being redacted (the original event) — not the redaction event ID
- In `loadInitialTimeline`, `isRedacted` check clears `isEdited: false` to prevent showing both "(edited)" and "[message deleted]" simultaneously
- `event.replacingEvent()` leverages SDK aggregation — `event.getContent().body` already reflects the latest edit body after sync PREPARED state

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None — TypeScript compiled cleanly after both modifications.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Event routing plumbing is now correct — edits and redactions propagate to the store both in real-time and on room load
- Plan 08-03 (edit/delete UI) can now wire up the edit modal and context menu actions against a correctly functioning store
- No blockers

## Self-Check: PASSED

All created/modified files verified present. All task commits verified in git history.

---
*Phase: 08-message-management*
*Completed: 2026-02-24*
