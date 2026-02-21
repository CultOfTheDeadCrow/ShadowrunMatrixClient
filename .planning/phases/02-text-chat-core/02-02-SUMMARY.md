---
phase: 02-text-chat-core
plan: 02
subsystem: chat-ui
tags: [ui, chat, terminal-aesthetic, markdown, real-time]
dependency_graph:
  requires:
    - 02-01-message-store
    - 01-03-room-store
    - getUserColor-util
  provides:
    - chat-view-component
    - message-list-ui
    - message-composer
    - typing-indicators
  affects:
    - app-layout
tech_stack:
  added:
    - react-markdown (message rendering)
    - date-fns (timestamp and date separator formatting)
  patterns:
    - Message grouping (same sender + 5min window)
    - Optimistic UI (sending/sent/failed states)
    - Auto-scroll management (scroll to bottom on new messages)
    - Typing notification debouncing (3 second intervals)
    - Terminal aesthetic CSS (phosphor green, text-shadow glow)
key_files:
  created:
    - src/components/chat/MessageItem.tsx
    - src/components/chat/MessageGroup.tsx
    - src/components/chat/DateSeparator.tsx
    - src/components/chat/TypingIndicator.tsx
    - src/components/chat/MessageComposer.tsx
    - src/components/chat/MessageList.tsx
    - src/components/chat/ChatView.tsx
    - src/styles/chat.css
  modified:
    - src/components/layout/AppLayout.tsx
    - src/App.tsx
decisions:
  - title: Message grouping strategy
    choice: Same sender + max 5 minute gap between messages
    rationale: Balances visual cleanliness with temporal clarity
    alternatives: ["Time-only grouping", "Sender-only grouping"]
  - title: Textarea auto-resize limit
    choice: Max 5 rows before scrolling
    rationale: Prevents composer from consuming too much screen space
    alternatives: ["Unlimited growth", "Fixed single line"]
  - title: Typing notification debounce
    choice: 3 second intervals
    rationale: Reduces server load while maintaining responsive feel
    alternatives: ["Every keystroke", "5 second intervals"]
metrics:
  duration: 178
  tasks_completed: 3
  files_created: 10
  completed_date: 2026-02-21
---

# Phase 02 Plan 02: Chat UI Components Summary

**One-liner:** Complete terminal-aesthetic chat UI with message grouping, markdown rendering, typing indicators, and Enter-to-send composer

## What Was Built

Implemented all chat UI components and integrated them into AppLayout, transforming the message store from Plan 01 into a fully interactive chat experience with terminal aesthetic.

**Delivered components:**
1. **MessageItem** - Individual message row with sender colors, timestamps, markdown rendering, and optimistic state handling
2. **MessageGroup** - Groups consecutive messages from same sender (within 5min window)
3. **DateSeparator** - Horizontal divider with Today/Yesterday/date labels
4. **TypingIndicator** - Shows "user is composing..." for other users typing
5. **MessageComposer** - Terminal prompt style input with Enter-to-send, Shift+Enter for newlines, auto-resize (max 5 rows)
6. **MessageList** - Scrollable message area with grouping logic, date separators, empty state, auto-scroll
7. **ChatView** - Container orchestrating all components with message store and timeline hook
8. **chat.css** - Complete terminal aesthetic styling matching phosphor green theme

**Integration:**
- AppLayout now renders ChatView when room is selected
- App.tsx imports chat.css
- Full chat experience visible: messages with markdown, colors, timestamps, date separators, typing indicator, terminal composer

## Deviations from Plan

None - plan executed exactly as written.

## Implementation Details

### Message Rendering
- **Markdown support:** react-markdown with allowed elements (p, br, strong, em, code, pre, a, ul, ol, li)
- **Security:** Filters javascript: and data: protocols from links
- **Sender colors:** Deterministic HSL colors via getUserColor (from Plan 01)
- **Timestamps:** HH:mm format using date-fns

### Message Grouping Logic
Messages grouped when:
1. Same sender as previous message
2. Time gap ≤ 5 minutes
3. Same day (date separators inserted on day boundaries)

### Optimistic UI States
- **sending:** Opacity 0.7 (dimmed)
- **sent:** Normal rendering
- **failed:** Red text with "[SEND FAILED]" and click-to-retry

### Typing Notifications
- **Sent:** When user types (debounced to 3 second intervals)
- **Received:** Subscribe to RoomMemberEvent.Typing, exclude self, format as "user is composing..." or "user1, user2 are composing..."
- **Display:** Terminal-dim styling below message list

### MessageComposer Features
- Terminal prompt `>` prefix
- Auto-resize textarea (1-5 rows based on content)
- Enter to send (Shift+Enter for newlines)
- Auto-focus on mount and room change
- Typing notification integration

### Auto-scroll Behavior
- Initial load: Scroll to bottom
- New messages: Scroll to bottom if user was already near bottom (<50px from bottom)
- User scroll up: Don't interrupt (auto-scroll disabled)

### Terminal Aesthetic CSS
- Phosphor green (#00ff41) on near-black (#0a0a0a)
- Text-shadow glow: 0 0 5px rgba(0, 255, 65, 0.5)
- Custom scrollbar: Thin green thumb on dark track (matching rooms.css)
- JetBrains Mono font throughout
- Markdown overrides: inline code (dark background), code blocks (bordered pre), links (#00bbff distinct color)

## Verification Results

✅ All tasks completed
✅ `npx tsc --noEmit` passes
✅ `npm run build` succeeds
✅ All 7 chat components created
✅ chat.css created with terminal styling
✅ AppLayout renders ChatView for active rooms
✅ App.tsx imports chat.css

## Self-Check: PASSED

**Created files verified:**
```
FOUND: src/components/chat/MessageItem.tsx
FOUND: src/components/chat/MessageGroup.tsx
FOUND: src/components/chat/DateSeparator.tsx
FOUND: src/components/chat/TypingIndicator.tsx
FOUND: src/components/chat/MessageComposer.tsx
FOUND: src/components/chat/MessageList.tsx
FOUND: src/components/chat/ChatView.tsx
FOUND: src/styles/chat.css
```

**Commits verified:**
```
b4438bc - Task 1: MessageItem, MessageGroup, DateSeparator, TypingIndicator
b10f02f - Task 2: MessageComposer, MessageList, ChatView
c2a2b15 - Task 3: chat.css, AppLayout integration
```

**Modified files verified:**
```
FOUND: src/components/layout/AppLayout.tsx
FOUND: src/App.tsx
```

## Next Steps

Plan 02-03 will add:
- Backward pagination (scroll to load older messages)
- Auto-scroll management improvements
- Message scroll position restoration
- Unread message indicators
- Jump-to-bottom button (when scrolled up)
