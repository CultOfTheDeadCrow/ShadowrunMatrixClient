---
phase: 08-message-management
plan: "01"
subsystem: api
tags: [matrix-js-sdk, zustand, typescript, message-editing, redaction]

# Dependency graph
requires:
  - phase: 07-media-foundation
    provides: DisplayMessage type with media fields; messaging.ts with sendTextMessage and loadInitialTimeline
provides:
  - DisplayMessage.isEdited? and DisplayMessage.isRedacted? boolean fields on matrix.d.ts
  - applyEdit(roomId, eventId, newBody) and applyRedaction(roomId, eventId) Zustand store actions
  - sendEditMessage, sendRedaction, isRoomAdmin SDK functions in messaging.ts
affects:
  - 08-02 (event routing — useRoomTimeline must call applyEdit/applyRedaction)
  - 08-03 (UI — MessageItem renders isEdited/isRedacted indicators)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - m.replace relationship event for Matrix-spec message editing
    - .map() not .filter() for tombstone pattern — preserves array length for message grouping
    - Synchronous power level check via room.getMember(userId)?.powerLevel from SDK in-memory state

key-files:
  created: []
  modified:
    - src/types/matrix.d.ts
    - src/stores/message-store.ts
    - src/lib/matrix/messaging.ts

key-decisions:
  - "applyRedaction uses .map() not .filter() — tombstone pattern preserves array length and message grouping continuity"
  - "applyRedaction sets isEdited:false — deleted state trumps edited state"
  - "sendEditMessage fallback body prefixed with * for clients that do not support m.replace"
  - "isRoomAdmin reads powerLevel from SDK in-memory room state — no extra API call needed"

patterns-established:
  - "Tombstone pattern: set isRedacted:true + body='[message deleted]', never splice from array"
  - "m.replace rel_type with m.new_content for Matrix-spec edit events"

requirements-completed: [MSG-01, MSG-02, MSG-03, MSG-04, MSG-05]

# Metrics
duration: 1min
completed: 2026-02-24
---

# Phase 8 Plan 01: Message Management Data Layer Summary

**DisplayMessage extended with isEdited/isRedacted fields; Zustand store gains applyEdit/applyRedaction actions; messaging.ts exports sendEditMessage (m.replace), sendRedaction (client.redactEvent), and isRoomAdmin (power level check)**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-02-24T06:55:54Z
- **Completed:** 2026-02-24T06:57:04Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Extended DisplayMessage interface with `isEdited?` and `isRedacted?` boolean fields for Phase 8 event routing and UI
- Added `applyEdit` and `applyRedaction` Zustand actions using tombstone pattern (.map() preserving array length)
- Added three SDK functions: `sendEditMessage` (Matrix spec m.replace event), `sendRedaction` (client.redactEvent), `isRoomAdmin` (synchronous power level >= 100 check)

## Task Commits

Each task was committed atomically:

1. **Task 1: Extend DisplayMessage type and add store actions** - `2a85b82` (feat)
2. **Task 2: Add SDK functions — sendEditMessage, sendRedaction, isRoomAdmin** - `69d4265` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/types/matrix.d.ts` - Added isEdited? and isRedacted? optional boolean fields to DisplayMessage interface
- `src/stores/message-store.ts` - Added applyEdit/applyRedaction signatures to MessageState interface + implementations in create()
- `src/lib/matrix/messaging.ts` - Added sendEditMessage, sendRedaction, isRoomAdmin exported functions

## Decisions Made

- `applyRedaction` uses `.map()` not `.filter()` — tombstone pattern preserves array length so sender-continuity grouping in MessageGroup is not broken
- `applyRedaction` sets `isEdited: false` — deleted state trumps edited state; avoids showing both indicators simultaneously
- `sendEditMessage` fallback body is prefixed with `* ` for older clients that do not support m.replace
- `isRoomAdmin` is synchronous — reads from SDK in-memory room state (no API call needed since power levels are already synced)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Data layer complete: DisplayMessage type, store actions, and SDK functions are all in place
- Plan 02 (event routing) can now wire `useRoomTimeline` to call `applyEdit` on m.replace events and `applyRedaction` on RoomEvent.Redaction events
- Plan 03 (UI) can render `isEdited` and `isRedacted` indicators in MessageItem using the new fields
- Zero TypeScript errors; all three files compile cleanly

---
*Phase: 08-message-management*
*Completed: 2026-02-24*
