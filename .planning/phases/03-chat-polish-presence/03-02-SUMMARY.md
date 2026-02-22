---
phase: 03-chat-polish-presence
plan: 02
subsystem: ui
tags: [react, zustand, matrix-js-sdk, css, presence, typescript]

# Dependency graph
requires:
  - phase: 03-01
    provides: PresenceState types, Matrix SDK helpers (getRoomMembersWithPresence, getOnlineMemberCount, getUserPresence), Zustand presence store, presence CSS glow classes

provides:
  - PresenceGlow: reusable span wrapper applying presence glow CSS class to any children
  - PresenceSelector: native select dropdown for own presence (ONLINE/BUSY/UNAVAILABLE) wired to presence store
  - SystemMessage: terminal-style italic system message component for connect/disconnect events
  - MemberPanel: slide-in aside grouped by presence (ONLINE/BUSY/UNAVAILABLE/OFFLINE) with real-time UserEvent.Presence listeners and role labels
  - ChatView with [MEMBERS] toggle button, MemberPanel overlay, and presence system messages
  - RoomListItem with live "N online" count
  - StatusBar with PresenceSelector + user name wrapped in PresenceGlow
  - MessageItem sender names wrapped in PresenceGlow for live presence glow in chat timeline

affects:
  - future phases requiring presence UI patterns

# Tech tracking
tech-stack:
  added: []
  patterns:
    - UserEvent.Presence listener pattern: attach to each User object in room, cleanup on unmount via tracked Set
    - Presence tick counter: useState counter incremented on presence event to force member list re-render
    - System events local state: array of {id, message, timestamp} capped at 10 entries, rendered inline above typing indicator
    - PresenceGlow composition: wraps any children element with glow span, className prop for merging CSS classes

key-files:
  created:
    - src/components/presence/PresenceGlow.tsx
    - src/components/presence/PresenceSelector.tsx
    - src/components/presence/SystemMessage.tsx
    - src/components/chat/MemberPanel.tsx
  modified:
    - src/components/chat/ChatView.tsx
    - src/components/rooms/RoomListItem.tsx
    - src/components/layout/StatusBar.tsx
    - src/components/chat/MessageItem.tsx
    - src/styles/chat.css
    - src/styles/presence.css

key-decisions:
  - "System messages stored as local state in ChatView (not message store) — avoids modifying Matrix event pipeline, renders inline above typing indicator"
  - "Presence tick counter pattern for MemberPanel re-renders — simpler than re-subscribing on every change"
  - "removeAllListeners(UserEvent.Presence) in ChatView system message cleanup — safe because each user gets one listener per roomId effect"
  - "PresenceGlow wraps sender names in MessageItem — adds live presence awareness directly in conversation thread (per Claude discretion from CONTEXT.md)"

patterns-established:
  - "UserEvent listener lifecycle: attach on joined members, track userId in Set, cleanup off() on unmount"
  - "MemberPanel tick pattern: presenceTick state incremented by presence handlers, triggers useEffect reload of members"

requirements-completed: [ROOM-04, PRES-01, PRES-02]

# Metrics
duration: 3min
completed: 2026-02-22
---

# Phase 3 Plan 02: Presence UI Components Summary

**4 new presence components + full integration: member panel with grouped glow members, [MEMBERS] toggle in chat header, presence selector in status bar, online count in room sidebar, and system messages for connect/disconnect**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-02-22T07:01:59Z
- **Completed:** 2026-02-22T07:04:43Z
- **Tasks:** 2 of 3 (Task 3 is human verification checkpoint)
- **Files modified:** 10

## Accomplishments

- Created 4 new components: PresenceGlow (reusable glow wrapper), PresenceSelector (presence dropdown), SystemMessage (terminal-style event), MemberPanel (slide-in grouped member list with real-time presence)
- Wired presence into 4 existing files: ChatView ([MEMBERS] toggle + MemberPanel overlay + system messages), RoomListItem (online count), StatusBar (PresenceSelector + name glow), MessageItem (sender name glow)
- MemberPanel listens for UserEvent.Presence on all room members via tracked Set, uses presenceTick counter to force re-renders when presence changes
- System messages detect online-to-offline and offline-to-online transitions via previous presence tracking Map

## Task Commits

Each task was committed atomically:

1. **Task 1: Create presence UI components and MemberPanel** - `e28b74a` (feat)
2. **Task 2: Wire presence into ChatView, RoomListItem, StatusBar, and add system messages** - `d77ce17` (feat)

**Plan metadata:** (docs commit — created after summary)

## Files Created/Modified

- `src/components/presence/PresenceGlow.tsx` - Reusable span wrapper with getPresenceGlowClass — no state, no effects
- `src/components/presence/PresenceSelector.tsx` - Native select with ONLINE/BUSY/UNAVAILABLE options wired to presence store
- `src/components/presence/SystemMessage.tsx` - Simple div with system-message class for terminal-style events
- `src/components/chat/MemberPanel.tsx` - Slide-in aside, members grouped by PRESENCE_SECTION_ORDER, UserEvent.Presence + RoomStateEvent.Members listeners
- `src/components/chat/ChatView.tsx` - [MEMBERS] toggle button, MemberPanel overlay, presence system messages via local state
- `src/components/rooms/RoomListItem.tsx` - Online count via getOnlineMemberCount with UserEvent.Presence listener refresh
- `src/components/layout/StatusBar.tsx` - PresenceSelector + PresenceGlow wrapping userId in status bar right
- `src/components/chat/MessageItem.tsx` - getUserPresence called per sender, name wrapped in PresenceGlow
- `src/styles/chat.css` - chat-header flex layout with space-between for room name + toggle button
- `src/styles/presence.css` - status-bar-right flex layout, system-events container padding

## Decisions Made

- **System messages as local ChatView state**: Rather than injecting into the message store (which tracks Matrix events), presence connect/disconnect events are tracked in a local `systemEvents` array capped at 10 entries. Rendered as `<SystemMessage>` components inline above the typing indicator.
- **removeAllListeners for ChatView cleanup**: Since each presence handler in ChatView captures the userId in its closure, using `removeAllListeners(UserEvent.Presence)` in cleanup is safe and simpler than tracking individual handler references.
- **PresenceGlow on sender names**: Applied getUserPresence per sender in MessageItem to give live presence awareness directly in the conversation thread (per Claude discretion mentioned in CONTEXT.md).
- **presenceTick counter in MemberPanel**: State counter incremented on any UserEvent.Presence or RoomStateEvent.Members event. This triggers a useEffect re-run that calls getRoomMembersWithPresence() to refresh the full member list.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added sender presence glow to MessageItem**
- **Found during:** Task 2
- **Issue:** Plan explicitly mentioned "per Claude's discretion" applying presence glow to sender names in chat timeline as an enhancement
- **Fix:** Added getUserPresence import, wrapped sender name in PresenceGlow in MessageItem header
- **Files modified:** src/components/chat/MessageItem.tsx
- **Verification:** TypeScript passes, build succeeds
- **Committed in:** d77ce17 (Task 2 commit)

---

**Total deviations:** 1 auto-added (explicitly requested "per Claude's discretion" in plan)
**Impact on plan:** Follows plan intent. Enhances presence awareness in message timeline.

## Issues Encountered

None. TypeScript check passed zero errors on first attempt. Full build succeeded cleanly.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- All presence UI components complete. Task 3 (human-verify checkpoint) pending user approval.
- Build passes, zero type errors, all integration points wired.
- No blockers for Phase 4 once checkpoint approved.

---
*Phase: 03-chat-polish-presence*
*Completed: 2026-02-22*
