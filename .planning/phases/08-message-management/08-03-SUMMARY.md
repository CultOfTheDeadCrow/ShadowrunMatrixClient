---
phase: 08-message-management
plan: "03"
subsystem: ui
tags: [react, matrix, typescript, css, glitch-effect]

# Dependency graph
requires:
  - phase: 08-01
    provides: sendEditMessage, sendRedaction, isRoomAdmin, applyEdit, applyRedaction in message store
  - phase: 08-02
    provides: m.replace routing in useRoomTimeline, RoomEvent.Redaction listener, loadInitialTimeline edit/redacted state
provides:
  - MessageActions component with [EDIT]/[DEL] hover buttons per-button glitch effect
  - Inline edit textarea with Enter-saves/Escape-cancels/Shift+Enter-newline behavior
  - Tombstone render for isRedacted messages ([message deleted] in muted style)
  - Edited indicator (· edited) in timestamp row for isEdited && !isRedacted messages
  - Props chain: ChatView -> MessageList -> MessageGroup -> MessageItem for localUserId/isAdmin/roomId
affects: [09-runner-dossier, 10-admin-dashboard]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Per-button useGlitchHover instances to avoid combined-textContent glitch artifact
    - canEdit/canDelete derived from isOwn/isAdmin/isConfirmed/isRedacted at render time
    - Prop threading pattern for identity context (localUserId, isAdmin, roomId) from ChatView root down to MessageItem leaf

key-files:
  created:
    - src/components/chat/MessageActions.tsx
  modified:
    - src/components/chat/MessageItem.tsx
    - src/components/chat/MessageGroup.tsx
    - src/components/chat/MessageList.tsx
    - src/components/chat/ChatView.tsx
    - src/styles/chat.css

key-decisions:
  - "Per-button useGlitchHover(350) instances in MessageActions — avoids combined-textContent glitch artifact when both [EDIT] and [DEL] render together (Research pitfall 5)"
  - "canEdit requires isOwn && isConfirmed && !isRedacted; canDelete requires (isOwn || isAdmin) && isConfirmed && !isRedacted — optimistic/sending messages show no actions"
  - "roomId threaded as explicit prop to MessageItem rather than adding _roomId to DisplayMessage — keeps display type free of routing concerns"
  - "isAdmin computed via isRoomAdmin(roomId) in ChatView at render time — synchronous SDK in-memory read, no API call"

patterns-established:
  - "Per-button glitch: apply useGlitchHover to each interactive span individually, never to a wrapper containing multiple text nodes"
  - "Action bar visibility via CSS opacity 0/1 on .message-item:hover — no JS hover state needed"
  - "isConfirmed guard: !msg.isOptimistic && msg.status === 'sent' — double check prevents actions on in-flight messages"

requirements-completed: [MSG-01, MSG-02, MSG-03, MSG-04, MSG-05]

# Metrics
duration: 2min
completed: 2026-02-24
---

# Phase 8 Plan 03: Message Management Summary

**Hover action bar ([EDIT]/[DEL]) with inline textarea edit, tombstone render, and edited indicator wired from ChatView through MessageList/MessageGroup to MessageItem**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-24T07:03:29Z
- **Completed:** 2026-02-24T07:05:18Z
- **Tasks:** 2
- **Files modified:** 5 (1 created, 4 updated)

## Accomplishments
- Created MessageActions component with per-button useGlitchHover instances and CSS-only hover visibility
- Updated MessageItem with inline edit textarea (Enter saves, Escape cancels, Shift+Enter newline), tombstone render for isRedacted, and (· edited) indicator in timestamp row
- Threaded roomId, localUserId, isAdmin props from ChatView through MessageList and MessageGroup down to MessageItem for action authorization
- Zero TypeScript errors throughout

## Task Commits

Each task was committed atomically:

1. **Task 1: Create MessageActions component and add CSS** - `bdac073` (feat)
2. **Task 2: Update MessageItem, MessageGroup, and ChatView for edit/delete/tombstone** - `a253723` (feat)

**Plan metadata:** TBD (docs: complete plan)

## Files Created/Modified
- `src/components/chat/MessageActions.tsx` - Hover action bar with [EDIT]/[DEL] buttons; per-button useGlitchHover; returns null when no actions available
- `src/components/chat/MessageItem.tsx` - Added localUserId/isAdmin/roomId props; canEdit/canDelete logic; inline edit textarea; tombstone render; edited indicator
- `src/components/chat/MessageGroup.tsx` - Thread roomId/localUserId/isAdmin props to MessageItem instances
- `src/components/chat/MessageList.tsx` - Accept and forward roomId/localUserId/isAdmin to MessageGroup
- `src/components/chat/ChatView.tsx` - Import isRoomAdmin; derive localUserId and isAdmin; pass to MessageList
- `src/styles/chat.css` - position:relative on .message-item; .message-actions, .message-actions-btn, .message-tombstone, .message-edited-indicator, .message-edit-textarea CSS classes

## Decisions Made
- Per-button useGlitchHover instances (not wrapper-level) to avoid combined-textContent glitch artifact when [EDIT] and [DEL] both render
- roomId as explicit MessageItem prop rather than embedding in DisplayMessage type — keeps display type free of routing context
- isAdmin computed synchronously via isRoomAdmin(roomId) at ChatView render time (SDK in-memory power level, no API call)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Phase 8 (Message Management) complete: SDK functions (08-01), event routing (08-02), and UI (08-03) all delivered
- MSG-01 through MSG-05 requirements satisfied
- Phase 9 (Runner Dossier) ready to proceed; ChatView pattern established for future identity-aware components

## Self-Check: PASSED

All files verified present:
- src/components/chat/MessageActions.tsx: FOUND
- src/components/chat/MessageItem.tsx: FOUND
- src/components/chat/MessageGroup.tsx: FOUND
- src/components/chat/MessageList.tsx: FOUND
- src/components/chat/ChatView.tsx: FOUND
- src/styles/chat.css: FOUND
- .planning/phases/08-message-management/08-03-SUMMARY.md: FOUND

All commits verified:
- bdac073 (Task 1: MessageActions + CSS): FOUND
- a253723 (Task 2: MessageItem/MessageGroup/MessageList/ChatView wiring): FOUND

---
*Phase: 08-message-management*
*Completed: 2026-02-24*
