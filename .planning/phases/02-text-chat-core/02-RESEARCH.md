# Phase 2: Text Chat Core - Research

**Researched:** 2026-02-21
**Domain:** Real-time Matrix messaging with markdown formatting, pagination, and typing indicators
**Confidence:** HIGH

## Summary

Phase 2 implements the core text chat experience using matrix-js-sdk's real-time sync and event system. The existing project uses matrix-js-sdk v41.0.0 with React 19, Zustand for state management, and follows a module-level singleton pattern for the Matrix client established in Phase 1.

Key technical areas: (1) matrix-js-sdk's `RoomEvent.Timeline` for real-time messages with `toStartOfTimeline` parameter distinguishing live vs paginated events, (2) `TimelineWindow` or `client.scrollback()` for backward pagination, (3) react-markdown for safe markdown rendering without XSS vectors, (4) `RoomMemberEvent.Typing` for typing indicators, and (5) optimistic UI pattern for instant message display before server confirmation.

The user has made detailed UI/UX decisions (terminal-style prompt, block layout with sender grouping, auto-scroll management) that are locked constraints from CONTEXT.md.

**Primary recommendation:** Use matrix-js-sdk's built-in timeline management with `RoomEvent.Timeline` listener, implement scrollback via `scrollback()` method or `TimelineWindow`, render markdown with react-markdown (safe by default), and follow React 19's useOptimistic pattern for instant message sending. Virtualization is deferred until performance issues emerge (small group use case).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Message display:**
- Block row layout — full-width rows with sender name, timestamp, and message content (Element/Matrix style, not bubbles or IRC)
- Consecutive messages from same sender collapse — show sender once, then just messages with timestamps
- Timestamps always visible on every message/group, not hover-to-reveal
- Unique color per user for sender names — each sender gets a distinct color from a palette for easy scanning
- Markdown formatting support in message bodies

**Compose & send:**
- Terminal prompt style input — single-line with `>` prefix at bottom of chat area, matching Shadowrun aesthetic
- Enter sends message immediately
- Fixed bottom bar with prompt, blinking cursor, phosphor green styling
- Typing indicator when others are typing — terminal style, e.g., "user is composing..."

**Timeline & history:**
- Scroll to top triggers automatic load of older messages — no explicit "load more" button
- Preserve scroll position when older messages load (no jump)
- Date separators between messages from different days — horizontal divider with date label
- Empty room state: terminal prompt style, something like "Channel initialized. Begin transmission." — in-world, minimal

**Real-time feel:**
- New incoming messages appear instantly — no animation, just appended like a terminal feed
- When scrolled up reading history: stay in place, show "new messages" indicator at bottom to jump down
- Optimistic send — message appears immediately in timeline, subtle sent marker when server confirms
- Send failure: message turns red with "SEND FAILED" — click to retry
- Unread indicator on sidebar rooms: dot/glow (not count number)

### Claude's Discretion

- Multi-line support decision (Shift+Enter for newlines vs single-line only)
- Exact user color palette selection algorithm
- Markdown rendering library choice
- Loading spinner/skeleton while fetching older messages
- Exact typing indicator text and positioning

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| CHAT-01 | User can send text messages in a room (Enter to send, Shift+Enter for newline) | matrix-js-sdk `sendEvent()` method with `m.room.message` type; keyboard event handling with shift key detection |
| CHAT-02 | User can receive messages in real time via Matrix sync | `RoomEvent.Timeline` listener provides real-time message events; `toStartOfTimeline` parameter distinguishes live from paginated messages |
| CHAT-03 | User can scroll to top of message view to load older messages (backward pagination) | `TimelineWindow.paginate()` or `Room.scrollback()` methods load historical messages; scroll position preservation patterns documented |
| CHAT-04 | Messages render with markdown support (bold, italic, code blocks, inline code, links) | react-markdown (safe by default, no XSS); Matrix message format supports `body` (plaintext) and optional `formatted_body` (HTML) with `format: "org.matrix.custom.html"` |
| CHAT-05 | Each message displays timestamp, sender display name, and message body | `MatrixEvent` provides `getSender()`, `getContent()`, and timestamp via `getTs()`; display names accessible via room member state |
</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | 41.0.0-rc.0 | Matrix client protocol | Already in project; official Matrix SDK with comprehensive event system, sync, and room timeline management |
| react-markdown | ^9.x | Markdown rendering | Industry standard for React; safe by default (no dangerouslySetInnerHTML), 38 code snippets in Context7, High reputation |
| zustand | 5.0.11 | State management | Already in project; lightweight, established in Phase 1 for auth/room stores |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| rehype-sanitize | ^6.x | Additional HTML sanitization | Optional defense-in-depth if using plugins that might introduce HTML |
| color-hash | ^2.x or custom | Deterministic user colors | Generate consistent colors from user ID strings using HSL + SHA256 |
| date-fns | ^3.x | Date formatting | Date separator labels ("Today", "Yesterday", or formatted dates) |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| react-markdown | markdown-to-jsx | Smaller bundle (~1-2KB less) but less plugin ecosystem; acceptable if bundle size critical |
| react-markdown | marked + DOMPurify | More manual control but requires explicit XSS sanitization; more error-prone |
| Manual scroll position | React Virtuoso | Better performance for 1000+ messages but adds complexity; defer until needed (small group use case) |
| TimelineWindow | Room.scrollback() | `scrollback()` is simpler but less robust for threaded conversations; adequate for text-only chat |

**Installation:**
```bash
npm install react-markdown date-fns
# Optional: npm install rehype-sanitize color-hash
```

## Architecture Patterns

### Recommended Project Structure

Following established Phase 1 patterns:

```
src/
├── components/
│   ├── chat/              # NEW: Chat-specific components
│   │   ├── MessageList.tsx
│   │   ├── MessageItem.tsx
│   │   ├── MessageGroup.tsx    # Consecutive messages from same sender
│   │   ├── DateSeparator.tsx
│   │   ├── TypingIndicator.tsx
│   │   └── MessageComposer.tsx # Terminal-style input
│   ├── rooms/             # Existing from Phase 1
│   └── shared/            # Existing from Phase 1
├── stores/
│   └── message-store.ts   # NEW: Zustand store for active room messages
├── lib/
│   ├── matrix/
│   │   └── messaging.ts   # NEW: Message send/pagination helpers
│   └── utils/
│       └── colors.ts      # NEW: User color generation
└── hooks/
    ├── useRoomTimeline.ts # NEW: Timeline event subscription
    └── useScrollPagination.ts # NEW: Scroll-triggered pagination
```

### Pattern 1: Real-time Message Subscription

**What:** Subscribe to Matrix timeline events and update Zustand store
**When to use:** On room selection, unsubscribe on room change or unmount
**Example:**

```typescript
// Source: https://github.com/matrix-org/matrix-js-sdk (Context7)
// hooks/useRoomTimeline.ts
import { useEffect } from 'react'
import { RoomEvent } from 'matrix-js-sdk'
import type { MatrixEvent, Room } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'
import { useMessageStore } from '@/stores/message-store'

export function useRoomTimeline(roomId: string | null) {
  const addMessage = useMessageStore((state) => state.addMessage)

  useEffect(() => {
    if (!roomId) return

    const client = getMatrixClient()
    if (!client) return

    const handleTimeline = (
      event: MatrixEvent,
      room: Room | undefined,
      toStartOfTimeline: boolean
    ) => {
      // Only process events for active room
      if (room?.roomId !== roomId) return

      // Ignore paginated results (handled separately)
      if (toStartOfTimeline) return

      // Only process message events
      if (event.getType() !== 'm.room.message') return

      addMessage(event)
    }

    client.on(RoomEvent.Timeline, handleTimeline)

    // CRITICAL: Remove listener on cleanup to prevent memory leaks
    return () => {
      client.off(RoomEvent.Timeline, handleTimeline)
    }
  }, [roomId, addMessage])
}
```

### Pattern 2: Optimistic Message Sending

**What:** Display message immediately, update with server confirmation
**When to use:** All message sends for instant UI feedback
**Example:**

```typescript
// Source: React 19 useOptimistic pattern (WebSearch verified)
// stores/message-store.ts (Zustand integration)
interface MessageState {
  messages: DisplayMessage[]
  optimisticMessages: Map<string, DisplayMessage>
  sendMessage: (roomId: string, body: string) => Promise<void>
  confirmMessage: (tempId: string, event: MatrixEvent) => void
  failMessage: (tempId: string, error: Error) => void
}

export const useMessageStore = create<MessageState>((set, get) => ({
  messages: [],
  optimisticMessages: new Map(),

  sendMessage: async (roomId: string, body: string) => {
    const client = getMatrixClient()
    if (!client) return

    // Generate temporary ID
    const tempId = `temp_${Date.now()}_${Math.random()}`

    // Add optimistic message immediately
    const optimisticMsg = {
      id: tempId,
      body,
      sender: client.getUserId()!,
      timestamp: Date.now(),
      status: 'sending' as const,
    }

    set((state) => ({
      optimisticMessages: new Map(state.optimisticMessages).set(
        tempId,
        optimisticMsg
      ),
    }))

    try {
      // Send to server
      const content = { body, msgtype: 'm.text' }
      const response = await client.sendEvent(
        roomId,
        'm.room.message',
        content,
        ''
      )

      // Confirm on success (replace optimistic with real event)
      get().confirmMessage(tempId, response.event_id)
    } catch (error) {
      // Mark as failed
      get().failMessage(tempId, error as Error)
    }
  },

  confirmMessage: (tempId, eventId) => {
    set((state) => {
      const newOptimistic = new Map(state.optimisticMessages)
      newOptimistic.delete(tempId)
      return { optimisticMessages: newOptimistic }
    })
    // Real event will arrive via RoomEvent.Timeline listener
  },

  failMessage: (tempId, error) => {
    set((state) => {
      const newOptimistic = new Map(state.optimisticMessages)
      const msg = newOptimistic.get(tempId)
      if (msg) {
        newOptimistic.set(tempId, { ...msg, status: 'failed', error })
      }
      return { optimisticMessages: newOptimistic }
    })
  },
}))
```

### Pattern 3: Scroll-triggered Pagination with Position Preservation

**What:** Detect scroll near top, load older messages, maintain scroll position
**When to use:** Message list with scrollable history
**Example:**

```typescript
// Source: Virtuoso patterns + Matrix scrollback (WebSearch verified)
// hooks/useScrollPagination.ts
import { useEffect, useRef } from 'react'
import { getMatrixClient } from '@/lib/matrix/client'

export function useScrollPagination(
  roomId: string | null,
  onMessagesLoaded: (events: MatrixEvent[]) => void
) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isLoadingRef = useRef(false)

  useEffect(() => {
    const container = scrollRef.current
    if (!container || !roomId) return

    const handleScroll = async () => {
      // Trigger when scrolled near top (within 100px)
      if (container.scrollTop > -100) return
      if (isLoadingRef.current) return

      const client = getMatrixClient()
      const room = client?.getRoom(roomId)
      if (!room) return

      isLoadingRef.current = true

      // Save current scroll position
      const prevScrollHeight = container.scrollHeight
      const prevScrollTop = container.scrollTop

      try {
        // Load older messages
        const canPaginate = room.canBackPaginate()
        if (!canPaginate) return

        await room.scrollback(30) // Load 30 messages

        // Restore scroll position (prevent jump)
        const newScrollHeight = container.scrollHeight
        const addedHeight = newScrollHeight - prevScrollHeight
        container.scrollTop = prevScrollTop + addedHeight

        // Notify parent to re-render
        const timeline = room.getLiveTimeline()
        const events = timeline.getEvents()
        onMessagesLoaded(events)
      } finally {
        isLoadingRef.current = false
      }
    }

    container.addEventListener('scroll', handleScroll)
    return () => container.removeEventListener('scroll', handleScroll)
  }, [roomId, onMessagesLoaded])

  return scrollRef
}
```

### Pattern 4: Markdown Rendering (Safe by Default)

**What:** Render user-generated markdown without XSS risks
**When to use:** All message body rendering
**Example:**

```tsx
// Source: https://github.com/remarkjs/react-markdown (Context7)
import Markdown from 'react-markdown'

interface MessageBodyProps {
  content: {
    body: string // Plaintext fallback
    format?: string // "org.matrix.custom.html"
    formatted_body?: string // HTML version
  }
}

export function MessageBody({ content }: MessageBodyProps) {
  // Matrix sends markdown as HTML in formatted_body
  // We re-render from plaintext markdown for safety
  // (avoid trusting server HTML directly)

  return (
    <Markdown
      components={{
        // Customize rendering for terminal aesthetic
        code({ inline, children, ...props }) {
          return inline ? (
            <code className="terminal-inline-code" {...props}>
              {children}
            </code>
          ) : (
            <pre className="terminal-code-block">
              <code {...props}>{children}</code>
            </pre>
          )
        },
        a({ children, href, ...props }) {
          // Security: Filter dangerous protocols
          const safeHref =
            href?.startsWith('javascript:') || href?.startsWith('data:')
              ? '#'
              : href
          return (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="terminal-link"
              {...props}
            >
              {children}
            </a>
          )
        },
      }}
      // Restrict to safe elements only
      allowedElements={[
        'p',
        'br',
        'strong',
        'em',
        'code',
        'pre',
        'a',
        'ul',
        'ol',
        'li',
      ]}
    >
      {content.body}
    </Markdown>
  )
}
```

### Pattern 5: User Color Generation

**What:** Deterministic color from user ID for consistent visual identity
**When to use:** Rendering sender names in message list
**Example:**

```typescript
// Source: color-hash library pattern (WebSearch verified)
// lib/utils/colors.ts

/**
 * Generate consistent HSL color from string using simple hash
 * Keeps saturation/lightness in readable range for dark terminal theme
 */
export function getUserColor(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    hash = userId.charCodeAt(i) + ((hash << 5) - hash)
    hash = hash & hash // Convert to 32-bit integer
  }

  // Use hash for hue (0-360)
  const hue = Math.abs(hash) % 360

  // Fixed saturation and lightness for terminal readability
  // Higher saturation for vibrant colors on dark background
  const saturation = 70 // 70%
  const lightness = 60 // 60% (bright enough to read on #0a0a0a)

  return `hsl(${hue}, ${saturation}%, ${lightness}%)`
}
```

### Pattern 6: Shift+Enter Multi-line Support

**What:** Enter sends, Shift+Enter adds newline in textarea
**When to use:** Message composer keyboard handling
**Example:**

```tsx
// Source: React textarea patterns (WebSearch verified)
// components/chat/MessageComposer.tsx

export function MessageComposer({ onSend }: { onSend: (text: string) => void }) {
  const [text, setText] = useState('')

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault() // Prevent newline
      if (text.trim()) {
        onSend(text)
        setText('')
      }
    }
    // Shift+Enter: default behavior (adds newline)
  }

  return (
    <div className="message-composer">
      <span className="prompt-prefix">&gt;</span>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Enter message..."
        className="composer-input"
        rows={1}
      />
    </div>
  )
}
```

### Pattern 7: Typing Indicators

**What:** Show when other users are typing, send own typing status
**When to use:** User is actively typing in composer
**Example:**

```typescript
// Source: https://github.com/matrix-org/matrix-js-sdk (Context7)
import { RoomMemberEvent } from 'matrix-js-sdk'

// Listen for typing events
useEffect(() => {
  const client = getMatrixClient()
  const room = client?.getRoom(roomId)
  if (!room) return

  const handleTyping = (event: MatrixEvent, member: RoomMember) => {
    if (member.roomId !== roomId) return
    if (member.userId === client.getUserId()) return // Ignore self

    if (member.typing) {
      setTypingUsers((prev) => [...prev, member.name])
    } else {
      setTypingUsers((prev) => prev.filter((name) => name !== member.name))
    }
  }

  client.on(RoomMemberEvent.Typing, handleTyping)
  return () => client.off(RoomMemberEvent.Typing, handleTyping)
}, [roomId])

// Send typing notification
const handleInputChange = (text: string) => {
  setText(text)

  const client = getMatrixClient()
  if (!client || !roomId) return

  if (text.length > 0) {
    client.sendTyping(roomId, true, 5000) // Typing for 5 seconds
  } else {
    client.sendTyping(roomId, false, 0) // Stopped typing
  }
}
```

### Anti-Patterns to Avoid

- **Forgetting `toStartOfTimeline` check:** Process paginated events in Timeline listener leads to duplicate messages
- **Not removing event listeners:** Memory leaks from RoomEvent.Timeline, RoomMemberEvent.Typing listeners on unmount
- **Rendering 1000+ messages without virtualization:** Acceptable for MVP (small group), but plan for virtualization if performance degrades
- **Using dangerouslySetInnerHTML for markdown:** XSS vector; use react-markdown instead
- **Animating message appearance:** User requested "no animation, just appended like terminal feed"
- **Auto-scroll when user scrolled up:** Preserve scroll position, show "new messages" indicator instead

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Markdown parsing | Custom regex-based parser | react-markdown | Complex edge cases (nested lists, escaping, code blocks), XSS risks, 9+ years of community hardening |
| Message pagination | Custom offset/limit logic | matrix-js-sdk `scrollback()` or `TimelineWindow` | SDK handles timeline gaps, deduplication, and server sync state |
| Typing debounce | Custom setTimeout logic | Lodash debounce or built-in timer | Already solved problem, easy to introduce memory leaks |
| Date formatting | Custom date string logic | date-fns or Intl.DateTimeFormat | Timezone handling, locale support, relative dates ("Today", "Yesterday") |
| Color hashing | Manual hash + RGB math | color-hash library or simple HSL formula | HSL color space better for consistent brightness/saturation control |

**Key insight:** matrix-js-sdk manages complex sync state, event ordering, and gap-filling. Don't bypass SDK abstractions — custom pagination logic risks duplicate messages, gaps, and desync from server state.

## Common Pitfalls

### Pitfall 1: Memory Leaks from Event Listeners

**What goes wrong:** Matrix client event listeners (Timeline, Typing) not removed on component unmount, causing memory leaks and duplicate event processing

**Why it happens:** Matrix client is module-level singleton (established in Phase 1), persists across component lifecycle; easy to forget cleanup

**How to avoid:**
- ALWAYS return cleanup function from useEffect that calls `client.off()`
- Pattern: `return () => client.off(RoomEvent.Timeline, handler)`
- Use same function reference for `on()` and `off()` (avoid inline functions)

**Warning signs:**
- Console warnings: "MaxListenersExceededWarning"
- Duplicate messages appearing
- Messages from previous room appearing in new room
- Memory usage grows over time

### Pitfall 2: Scroll Position Jump on Pagination

**What goes wrong:** Loading older messages causes scroll to jump to top or lose user's reading position

**Why it happens:** Adding elements to top of DOM shifts existing content down; default scroll position (scrollTop) becomes invalid

**How to avoid:**
- Save `scrollHeight` and `scrollTop` before pagination
- Calculate height difference after DOM update: `newScrollHeight - oldScrollHeight`
- Add difference to `scrollTop`: `container.scrollTop = oldScrollTop + addedHeight`
- Alternative: Use React Virtuoso which handles this automatically

**Warning signs:**
- Users complain about "jumping" when scrolling up
- Timeline resets to newest message when loading history

### Pitfall 3: Processing Paginated Events as New Messages

**What goes wrong:** Timeline listener receives paginated events, displays them as new messages, creates duplicates

**Why it happens:** `RoomEvent.Timeline` fires for BOTH live and paginated events; `toStartOfTimeline` parameter distinguishes them but easy to miss

**How to avoid:**
- ALWAYS check `toStartOfTimeline` parameter in Timeline listener
- Pattern: `if (toStartOfTimeline) return // ignore paginated`
- Paginated events should update timeline array, not trigger "new message" notifications

**Warning signs:**
- Duplicate messages in timeline
- Messages appearing in wrong chronological order
- Scroll pagination triggers unread indicators

### Pitfall 4: XSS via Markdown Rendering

**What goes wrong:** User sends malicious markdown/HTML, executes scripts in other clients

**Why it happens:** markdown-to-jsx, marked, or custom renderers may allow HTML injection; Matrix `formatted_body` is HTML from server

**How to avoid:**
- Use react-markdown with `allowedElements` restriction
- DO NOT render `formatted_body` HTML directly
- Filter `javascript:` and `data:` protocols in links
- If using plugins, add rehype-sanitize

**Warning signs:**
- Links with `javascript:` or `data:` protocols
- `<script>` tags in message content
- Unexpected HTML elements rendering

### Pitfall 5: Race Conditions in Optimistic UI

**What goes wrong:** Real event arrives before send confirmation, causing duplicate messages or "failed" status on success

**Why it happens:** Matrix sync can be faster than sendEvent response; Timeline event may arrive before Promise resolves

**How to avoid:**
- Use event_id from response to match optimistic message to real event
- Timeline listener should replace optimistic message if event_id matches
- Consider short-lived optimistic messages (remove after 2-3 seconds if not confirmed)

**Warning signs:**
- Messages appear twice
- "Sending..." indicator never clears
- Failed messages that actually sent

### Pitfall 6: Not Handling Missing Display Names

**What goes wrong:** User display name is null/undefined, UI shows empty sender or crashes

**Why it happens:** Matrix users can have no displayname set, new rooms may not have member state loaded

**How to avoid:**
- Fallback pattern: `member?.name || member?.userId || 'Unknown User'`
- Matrix ID (@user:server) is always available as ultimate fallback
- Check room member state loaded before rendering

**Warning signs:**
- Blank sender names
- Console errors accessing `.name` property
- "Unknown User" appearing for known users (member state not loaded)

## Code Examples

Verified patterns from official sources (consolidated above in Architecture Patterns section):

### Sending Messages

```typescript
// Source: https://github.com/matrix-org/matrix-js-sdk (Context7)
const content = {
  body: "message text",
  msgtype: "m.text",
}
await client.sendEvent(roomId, "m.room.message", content, "")
```

### Loading Initial Timeline

```typescript
// Source: https://github.com/matrix-org/matrix-js-sdk (Context7)
const room = client.getRoom(roomId)
const timeline = room?.getLiveTimeline()
const events = timeline?.getEvents() || []
```

### Date Separator Logic

```typescript
// Pattern: Group messages by day
function shouldShowDateSeparator(
  currentMsg: MatrixEvent,
  previousMsg: MatrixEvent | null
): boolean {
  if (!previousMsg) return true

  const currentDate = new Date(currentMsg.getTs()).toDateString()
  const previousDate = new Date(previousMsg.getTs()).toDateString()

  return currentDate !== previousDate
}
```

### Message Grouping Logic

```typescript
// Pattern: Consecutive messages from same sender
function shouldGroupWithPrevious(
  currentMsg: MatrixEvent,
  previousMsg: MatrixEvent | null
): boolean {
  if (!previousMsg) return false

  // Different sender = new group
  if (currentMsg.getSender() !== previousMsg.getSender()) return false

  // More than 5 minutes apart = new group
  const timeDiff = currentMsg.getTs() - previousMsg.getTs()
  if (timeDiff > 5 * 60 * 1000) return false

  return true
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manual XSS sanitization with DOMPurify | react-markdown with allowedElements | ~2020 | Safer defaults, less manual security work |
| Manual scroll management | React Virtuoso prepend API | 2021-2023 | Automatic scroll position preservation |
| useState for optimistic UI | React 19 useOptimistic hook | React 19 (2024) | Built-in pattern for optimistic updates |
| Room.scrollback() only | TimelineWindow abstraction | matrix-js-sdk v15+ | Better support for threads and relations |
| Global CSS for markdown | Component-scoped markdown styling | 2023+ | Prevents markdown styles bleeding into app UI |

**Deprecated/outdated:**
- `MatrixClient.on('Room.timeline')` string syntax → Use `RoomEvent.Timeline` enum
- Direct HTML rendering of `formatted_body` → Re-render from plaintext markdown for safety
- `room.timeline` array access → Use `room.getLiveTimeline().getEvents()`

## Open Questions

1. **Virtualization threshold**
   - What we know: Small group (≤8 users), short sessions
   - What's unclear: Exact message count before performance degrades
   - Recommendation: Start without virtualization, add React Virtuoso if timeline exceeds 500 messages or users report lag

2. **Multi-line input UX**
   - What we know: User wants terminal aesthetic with `>` prompt; Shift+Enter is standard pattern
   - What's unclear: Single-line with Shift+Enter or auto-expanding textarea
   - Recommendation: Start with single-line textarea that auto-expands to max 5 rows, keeps terminal aesthetic

3. **Unread indicator persistence**
   - What we know: User wants dot/glow indicator on sidebar rooms
   - What's unclear: Matrix read receipts integration, persistence across refresh
   - Recommendation: Start with client-side tracking (last-read event ID in localStorage), defer Matrix read receipts to Phase 3

4. **Message retry mechanism**
   - What we know: Failed messages turn red, click to retry
   - What's unclear: Auto-retry before manual, exponential backoff, or immediate manual only
   - Recommendation: Show failed state immediately, retry button only (no auto-retry; matches user's preference for explicit control)

## Sources

### Primary (HIGH confidence)

- [matrix-js-sdk Context7 library](/matrix-org/matrix-js-sdk) - Message sending, timeline events, typing indicators
- [react-markdown Context7 library](/remarkjs/react-markdown) - Safe markdown rendering, component customization
- [matrix-js-sdk GitHub README](https://github.com/matrix-org/matrix-js-sdk) - Official SDK patterns and examples
- [RoomMessageTextEventContent API docs](https://matrix-org.github.io/matrix-js-sdk/interfaces/types.RoomMessageTextEventContent.html) - Message event format with body/formatted_body
- [TimelineWindow API docs](https://matrix-org.github.io/matrix-js-sdk/classes/matrix.TimelineWindow.html) - Pagination methods and parameters

### Secondary (MEDIUM confidence)

- [React Virtuoso Tutorial - Loading Older Messages](https://virtuoso.dev/virtuoso-message-list/tutorial/loading-older-messages/) - Scroll position preservation pattern (verified by multiple sources)
- [React useOptimistic Hook - freeCodeCamp](https://www.freecodecamp.org/news/how-to-use-the-optimistic-ui-pattern-with-the-useoptimistic-hook-in-react/) - React 19 optimistic UI pattern
- [Stream Chat DateSeparator Docs](https://getstream.io/chat/docs/sdk/react/components/utility-components/date_separator/) - Date separator component patterns
- [GitHub Issue: Pagination for previous chat](https://github.com/matrix-org/matrix-js-sdk/issues/1564) - TimelineWindow vs paginateEventTimeline discussion
- [React Markdown Security Guide](https://strapi.io/blog/react-markdown-complete-guide-security-styling) - XSS prevention and sanitization best practices
- [color-hash GitHub](https://github.com/zenozeng/color-hash) - Deterministic color generation from strings using HSL + SHA256

### Tertiary (LOW confidence)

- [React textarea shift+enter pattern - GeeksforGeeks](https://www.geeksforgeeks.org/how-to-detect-shiftenter-and-generate-a-new-line-in-textarea/) - Keyboard event handling pattern (common pattern, low risk)
- [Matrix React SDK memory leak fix PR](https://github.com/matrix-org/matrix-react-sdk/pull/9273) - Example of listener cleanup importance

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - matrix-js-sdk in use, react-markdown verified via Context7 and official docs
- Architecture: HIGH - Patterns verified from official SDK docs, established Phase 1 conventions (Zustand, module singleton)
- Pitfalls: MEDIUM - Memory leaks and scroll position issues verified via GitHub issues; XSS risks verified via security docs
- Performance: MEDIUM - Virtualization recommendations based on community patterns, not specific benchmarks for this use case

**Research date:** 2026-02-21
**Valid until:** ~60 days (March 2026) for stable ecosystem; matrix-js-sdk updates quarterly, React patterns stable in 19.x
