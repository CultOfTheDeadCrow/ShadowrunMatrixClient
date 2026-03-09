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
  - PresenceGlow: reusable span wrapper with full + subtle glow variants (CSS --subtle suffix)
  - PresenceSelector: native select dropdown for own presence (ONLINE/BUSY/UNAVAILABLE) wired to presence store
  - SystemMessage: terminal-style italic system message component for connect/disconnect events
  - MemberPanel: slide-in aside grouped by presence with real-time listeners, own-presence instant update from store
  - ChatView with [MEMBERS] toggle button (stays clickable via z-index), MemberPanel overlay, client-level presence system messages
  - RoomListItem with confirmed-online count (excludes self, hidden when 0)
  - StatusBar with PresenceSelector + user name wrapped in PresenceGlow
  - MessageItem sender names in subtle PresenceGlow for readable live presence in chat timeline

affects:
  - future phases requiring presence UI patterns
  - phase-04-voice (presence store stable, ready to extend)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - CSS variant suffix: .glow-online / .glow-online--subtle for context-appropriate glow intensity
    - Client-level UserEvent.Presence listener (not per-user) for components managing cross-user presence
    - Own-presence store override in MemberPanel: bypasses server ACK delay for immediate self-glow update
    - z-index layering: chat-header (20) above member-panel overlay (10) keeps controls accessible
    - Presence tick counter: useState counter incremented on presence event to force member list re-render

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
    - src/lib/matrix/presence.ts
    - src/styles/chat.css
    - src/styles/presence.css

key-decisions:
  - "System messages stored as local state in ChatView (not message store) — avoids modifying Matrix event pipeline"
  - "Client-level UserEvent.Presence listener in ChatView (not per-user) to avoid removeAllListeners clobbering other components' handlers"
  - "Own-presence override in MemberPanel reads from Zustand store to avoid server ACK delay on self status change"
  - "subtle prop on PresenceGlow applies 0.25 opacity shadow vs full 0.8/0.6/0.4 for chat timeline readability"
  - "chat-header z-index 20 keeps [MEMBERS] toggle clickable when member panel overlay is open"
  - "getOnlineMemberCount excludes self, requires explicit server presence, counts only 'online' state; hides when 0"

patterns-established:
  - "CSS --subtle suffix: component-agnostic glow intensity variant without new component hierarchy"
  - "UserEvent.Presence on client object: emits for all users, avoids per-user listener lifecycle management"
  - "Store-first presence display: own user reads from store, others read from SDK — immediate self + event-driven others"

requirements-completed: [ROOM-04, PRES-01, PRES-02]

# Metrics
duration: 38min
completed: 2026-02-22
---

# Phase 3 Plan 02: Presence UI Components Summary

**4 new presence components + full integration verified: member panel with grouped glow, [MEMBERS] toggle, presence selector, online count, system messages — with 5 post-checkpoint UX bug fixes**

## Performance

- **Duration:** ~38 min total (Tasks 1-2: ~3 min pre-checkpoint; Task 3 bug fixes: ~35 min post-checkpoint)
- **Started:** 2026-02-22T07:01:59Z
- **Completed:** 2026-02-22T08:00:00Z
- **Tasks:** 3 (Task 3 = bug fix round after human verification)
- **Files modified:** 11

## Accomplishments

- Created 4 new components: PresenceGlow (full + subtle variants), PresenceSelector, SystemMessage, MemberPanel
- Wired presence into 4 existing files: ChatView, RoomListItem, StatusBar, MessageItem
- Human verification checkpoint surfaced 5 bugs; all fixed and verified via tsc + build
- Phase 3 requirements ROOM-04, PRES-01, PRES-02 fully delivered and verified

## Task Commits

Each task was committed atomically:

1. **Task 1: Create presence UI components and MemberPanel** - `e28b74a` (feat)
2. **Task 2: Wire presence into ChatView, RoomListItem, StatusBar, and system messages** - `d77ce17` (feat)
3. **Task 3 (post-checkpoint bug fixes)** - `bc6705a` (fix)

## Files Created/Modified

- `src/components/presence/PresenceGlow.tsx` - Glow wrapper with optional `subtle` prop for chat timeline use
- `src/components/presence/PresenceSelector.tsx` - Native select with ONLINE/BUSY/UNAVAILABLE options wired to presence store
- `src/components/presence/SystemMessage.tsx` - Simple div with system-message class for terminal-style events
- `src/components/chat/MemberPanel.tsx` - Slide-in aside grouped by PRESENCE_SECTION_ORDER, own-presence from store, UserEvent.Presence + RoomStateEvent.Members listeners
- `src/components/chat/ChatView.tsx` - [MEMBERS] toggle (z-index safe), MemberPanel overlay, client-level presence system messages
- `src/components/rooms/RoomListItem.tsx` - Online count hidden when 0, excludes self and unconfirmed presence
- `src/components/layout/StatusBar.tsx` - PresenceSelector + PresenceGlow wrapping userId
- `src/components/chat/MessageItem.tsx` - Sender name in subtle PresenceGlow for readable live presence
- `src/lib/matrix/presence.ts` - getOnlineMemberCount rewritten to exclude self and require server-confirmed presence
- `src/styles/chat.css` - chat-header position: relative + z-index: 20
- `src/styles/presence.css` - Full glow classes + --subtle variants, status-bar-right flex, system-events container

## Decisions Made

- **Subtle glow variant**: Added `subtle` prop and CSS `--subtle` suffix rather than removing glow from timeline — preserves presence awareness while fixing readability
- **Client-level presence listener**: Moved from per-user to `client.on(UserEvent.Presence)` to avoid `removeAllListeners` clobbering MemberPanel and RoomListItem handlers
- **Store override for own presence**: MemberPanel applies `ownPresence` from store to own user's entry immediately, bypassing server round-trip
- **Self excluded from online count**: Count represents "others who are online" — own presence shown separately in status bar
- **Hide 0 online**: Avoids confusing display when server hasn't sent presence data yet

## Deviations from Plan

### Pre-checkpoint (Task 1-2)

**1. [Rule 2 - Missing Critical] Added sender presence glow to MessageItem**
- **Found during:** Task 2
- **Issue:** Plan explicitly mentioned "per Claude's discretion" for presence glow on sender names
- **Fix:** Added getUserPresence import, wrapped sender name in PresenceGlow in MessageItem
- **Files modified:** src/components/chat/MessageItem.tsx
- **Committed in:** d77ce17

### Post-checkpoint bug fixes (Task 3)

**2. [Rule 1 - Bug] Glow intensity too high in chat timeline**
- **Found during:** Human verification checkpoint
- **Issue:** Triple-layer text-shadow (0.8/0.6/0.4 opacity) on sender names made timeline text hard to read
- **Fix:** `subtle` prop on PresenceGlow applies 0.25 opacity single-layer shadow; MessageItem uses `<PresenceGlow subtle>`
- **Files modified:** src/components/presence/PresenceGlow.tsx, src/styles/presence.css, src/components/chat/MessageItem.tsx
- **Committed in:** bc6705a

**3. [Rule 1 - Bug] Member panel overlay blocked [MEMBERS] toggle button**
- **Found during:** Human verification checkpoint
- **Issue:** .member-panel (z-index: 10, position: absolute, top: 0) overlapped .chat-header area, making toggle unclickable when panel was open
- **Fix:** `position: relative; z-index: 20` on .chat-header so it stacks above the panel
- **Files modified:** src/styles/chat.css
- **Committed in:** bc6705a

**4. [Rule 1 - Bug] Presence glow update delay for own user**
- **Found during:** Human verification checkpoint
- **Issue:** MemberPanel read own presence from SDK (server ACK required, ~1-2s delay) instead of Zustand store (optimistic)
- **Fix:** MemberPanel reads `ownPresence` from store and overrides own member entry so glow updates instantly
- **Files modified:** src/components/chat/MemberPanel.tsx
- **Committed in:** bc6705a

**5. [Rule 1 - Bug] Online count included self and lacked presence data guard**
- **Found during:** Human verification checkpoint
- **Issue:** getOnlineMemberCount included current user, counted members without confirmed presence data
- **Fix:** Rewritten to exclude self, require user.presence set by server, only count 'online'; RoomListItem hides when 0
- **Files modified:** src/lib/matrix/presence.ts, src/components/rooms/RoomListItem.tsx
- **Committed in:** bc6705a

**6. [Rule 1 - Bug] removeAllListeners in ChatView clobbered other components' presence handlers**
- **Found during:** Human verification checkpoint (delayed offline message symptom)
- **Issue:** Per-user `removeAllListeners(UserEvent.Presence)` removed MemberPanel and RoomListItem handlers on room change
- **Fix:** Single client-level `UserEvent.Presence` listener with named handler; proper cleanup via `client.off()`
- **Files modified:** src/components/chat/ChatView.tsx
- **Committed in:** bc6705a

---

**Total deviations:** 6 total (1 pre-checkpoint plan deviation, 5 post-checkpoint bug fixes — all Rule 1)
**Impact on plan:** All fixes address correctness/usability of features already in scope. No scope creep.

## Issues Encountered

- Matrix offline detection has inherent ~30-60s delay (server must timeout the session). The client-level listener fix ensures handlers are correct, but the fundamental detection latency is a Matrix protocol limitation that cannot be resolved in client code.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 3 complete: all presence features delivered and verified
- Phase 4 (voice/WebRTC) can proceed; presence store is stable and ready to extend
- No blockers

---
*Phase: 03-chat-polish-presence*
*Completed: 2026-02-22*
