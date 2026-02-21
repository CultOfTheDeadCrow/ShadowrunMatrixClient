---
phase: 02-text-chat-core
plan: 03
subsystem: chat-scroll-unread
tags: [scroll-pagination, auto-scroll, unread-indicators, ux, real-time]
dependency_graph:
  requires:
    - 02-02-chat-ui-components
    - 02-01-message-store
  provides:
    - scroll-pagination-hook
    - auto-scroll-management
    - new-messages-indicator
    - unread-room-tracking
  affects:
    - chat-polish-presence
tech_stack:
  added: []
  patterns:
    - IntersectionObserver-free scroll pagination (scroll event + threshold)
    - Scroll position preservation on backward pagination
    - Auto-scroll with isAtBottom detection (50px threshold)
    - Global timeline listener for cross-room unread tracking
    - Grid layout for chat area (status bar, messages, composer)
key_files:
  created:
    - src/hooks/useScrollPagination.ts
    - src/hooks/useAutoScroll.ts
    - src/components/chat/NewMessagesIndicator.tsx
  modified:
    - src/components/chat/ChatView.tsx
    - src/components/chat/MessageList.tsx
    - src/stores/room-store.ts
    - src/components/rooms/RoomListItem.tsx
    - src/stores/message-store.ts
    - src/hooks/useRoomTimeline.ts
    - src/styles/chat.css
    - src/styles/rooms.css
    - src/styles/layout.css
key-decisions:
  - "Scroll-event threshold (100px from top) for backward pagination instead of IntersectionObserver"
  - "Debounced scroll handler (200ms) to avoid rapid pagination triggers"
  - "Global RoomEvent.Timeline listener in ChatView for cross-room unread tracking"
  - "Unread dot indicator (6px green circle with glow) per user decision — no count numbers"
  - "Grid layout for chat area to prevent status bar / composer overlap"
patterns-established:
  - "Scroll position preservation: save scrollHeight before load, restore after"
  - "isAtBottom detection: scrollHeight - scrollTop - clientHeight < 50px"
  - "Unread tracking via Zustand Set with markUnread/markRead actions"

requirements-completed: [CHAT-02, CHAT-03]

duration: ~15min (across multiple sessions with human verification)
completed: 2026-02-21
---

# Phase 02 Plan 03: Scroll Pagination, Auto-Scroll & Unread Indicators Summary

**Scroll-triggered backward pagination with position preservation, auto-scroll management with new-messages indicator, and sidebar unread dot tracking via global timeline listener**

## Performance

- **Duration:** ~15 min execution + human verification cycle with 3 bug fixes
- **Started:** 2026-02-21 (continuation of checkpoint)
- **Completed:** 2026-02-21
- **Tasks:** 3 (2 auto + 1 human-verify checkpoint)
- **Files modified:** 12

## Accomplishments

- Backward pagination loads 30 older messages on scroll-to-top with scroll position preserved (no jump)
- Auto-scroll stays at bottom for live messages; stays in place when reading history with floating "New Transmissions" indicator
- Unread green dot appears on sidebar rooms receiving messages while user is in another room
- Fixed duplicate message rendering, own-message echo in timeline listener, and grid layout overlap issues during verification

## Task Commits

Each task was committed atomically:

1. **Task 1: Create scroll pagination/auto-scroll hooks, unread tracking** - `c0c87c2` (feat)
2. **Task 2: Wire scroll hooks into MessageList and ChatView** - `541ef9e` (feat)
3. **Task 3: Human verification checkpoint** - approved by user

**Bug-fix commits during verification:**
- `f16bf9f` - fix: prevent duplicate messages for sender's own messages
- `17059c2` - fix: skip own messages in timeline listener, improve composer visibility
- `1c616e5` - fix: use grid layout so status bar doesn't overlap composer

## Files Created/Modified

**Created:**
- `src/hooks/useScrollPagination.ts` - Hook for scroll-triggered backward pagination with position preservation
- `src/hooks/useAutoScroll.ts` - Hook for auto-scroll-to-bottom management and isAtBottom tracking
- `src/components/chat/NewMessagesIndicator.tsx` - Floating pill showing "New Transmissions" when scrolled up

**Modified:**
- `src/components/chat/ChatView.tsx` - Wired scroll hooks, global unread listener, NewMessagesIndicator
- `src/components/chat/MessageList.tsx` - Added scrollRef, pagination loading indicator, timeline start marker
- `src/stores/room-store.ts` - Added unreadRooms Set, markUnread/markRead actions
- `src/components/rooms/RoomListItem.tsx` - Added unread dot indicator rendering
- `src/stores/message-store.ts` - Simplified deduplication logic for optimistic/server messages
- `src/hooks/useRoomTimeline.ts` - Skip own messages to prevent duplicates with optimistic send
- `src/styles/chat.css` - New messages indicator, pagination loading, timeline start styles
- `src/styles/rooms.css` - Unread dot styling (6px green circle with glow)
- `src/styles/layout.css` - Grid layout for chat area to prevent overlap

## Decisions Made

1. **Scroll-event threshold over IntersectionObserver** - Used scroll position < 100px from top to trigger pagination. Simpler implementation, works reliably with dynamic content height.

2. **200ms debounce on scroll handler** - Prevents rapid-fire pagination requests when user scrolls quickly to the top.

3. **Global timeline listener in ChatView** - Listens to RoomEvent.Timeline for ALL rooms to mark non-active rooms as unread. Kept separate from useRoomTimeline (active room only).

4. **Dot indicator, not count** - Per user's decision in CONTEXT.md, shows a simple green dot with glow rather than numeric unread count.

5. **Grid layout for chat area** - Switched from flex to CSS grid to ensure status bar, message list, and composer each get their proper space without overlap.

6. **Skip own messages in timeline listener** - Prevents duplicate rendering when sender's own message arrives back from server (already shown via optimistic UI).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Duplicate messages for sender's own messages**
- **Found during:** Human verification (Task 3)
- **Issue:** When sending a message, it appeared twice: once from optimistic UI and again from the server timeline event
- **Fix:** Simplified message-store deduplication logic and added sender-self check in useRoomTimeline to skip own messages arriving via timeline
- **Files modified:** `src/stores/message-store.ts`, `src/hooks/useRoomTimeline.ts`
- **Committed in:** `f16bf9f`

**2. [Rule 1 - Bug] Own messages triggering in timeline listener**
- **Found during:** Human verification (Task 3)
- **Issue:** Timeline listener was processing the sender's own messages, causing duplicate handling issues
- **Fix:** Added userId check to skip own messages in the timeline event handler; also improved composer CSS visibility
- **Files modified:** `src/hooks/useRoomTimeline.ts`, `src/styles/chat.css`
- **Committed in:** `17059c2`

**3. [Rule 1 - Bug] Status bar overlapping composer**
- **Found during:** Human verification (Task 3)
- **Issue:** Flex layout caused status bar to overlap the composer input area at the bottom of the chat view
- **Fix:** Converted chat area to CSS grid layout with explicit row definitions for status bar, messages, and composer
- **Files modified:** `src/styles/layout.css`
- **Committed in:** `1c616e5`

---

**Total deviations:** 3 auto-fixed (all Rule 1 - bugs found during verification)
**Impact on plan:** All fixes were necessary for correct operation. No scope creep. Bugs were discovered through human verification testing.

## Issues Encountered

All issues were discovered during the human verification checkpoint (Task 3) and resolved via bug-fix commits before the user approved. The core implementation was sound; issues were integration edge cases (message deduplication with optimistic UI, CSS layout stacking).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

**Phase 2 Complete.** All text chat functionality is verified and working:
- Real-time messaging with optimistic send/fail/retry
- Markdown rendering (bold, italic, code, links)
- Message grouping and date separators
- Backward pagination with scroll position preservation
- Auto-scroll management with new messages indicator
- Typing indicators
- Unread dot indicators on sidebar rooms
- Terminal aesthetic throughout

**Ready for Phase 3 (Chat Polish & Presence):**
- Room store has unread tracking infrastructure (extensible for counts)
- Chat UI components are modular and ready for member list panel integration
- Presence indicators can be added to RoomListItem and a new MemberList component
- No blockers or concerns

## Self-Check: PASSED

**Files exist:**
```
FOUND: src/hooks/useScrollPagination.ts
FOUND: src/hooks/useAutoScroll.ts
FOUND: src/components/chat/NewMessagesIndicator.tsx
FOUND: src/components/chat/ChatView.tsx
FOUND: src/components/chat/MessageList.tsx
FOUND: src/stores/room-store.ts
FOUND: src/components/rooms/RoomListItem.tsx
FOUND: src/stores/message-store.ts
FOUND: src/hooks/useRoomTimeline.ts
FOUND: src/styles/chat.css
FOUND: src/styles/rooms.css
FOUND: src/styles/layout.css
```

**Commits exist:**
```
FOUND: c0c87c2 (Task 1: scroll pagination, auto-scroll, unread tracking)
FOUND: 541ef9e (Task 2: wire hooks into ChatView and MessageList)
FOUND: f16bf9f (fix: prevent duplicate messages)
FOUND: 17059c2 (fix: skip own messages in timeline listener)
FOUND: 1c616e5 (fix: grid layout for composer overlap)
```

All deliverables verified. Plan 02-03 complete.

---
*Phase: 02-text-chat-core*
*Completed: 2026-02-21*
