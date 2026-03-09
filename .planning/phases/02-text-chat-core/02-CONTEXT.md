# Phase 2: Text Chat Core - Context

**Gathered:** 2026-02-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can send and receive text messages in real-time within rooms. Messages display with formatting, timestamps, and sender info. History is scrollable with older message loading. This phase covers the core messaging experience — reactions, threads, and media are separate phases.

</domain>

<decisions>
## Implementation Decisions

### Message display
- Block row layout — full-width rows with sender name, timestamp, and message content (Element/Matrix style, not bubbles or IRC)
- Consecutive messages from same sender collapse — show sender once, then just messages with timestamps
- Timestamps always visible on every message/group, not hover-to-reveal
- Unique color per user for sender names — each sender gets a distinct color from a palette for easy scanning
- Markdown formatting support in message bodies

### Compose & send
- Terminal prompt style input — single-line with `>` prefix at bottom of chat area, matching Shadowrun aesthetic
- Enter sends message immediately
- Fixed bottom bar with prompt, blinking cursor, phosphor green styling
- Typing indicator when others are typing — terminal style, e.g., "user is composing..."

### Timeline & history
- Scroll to top triggers automatic load of older messages — no explicit "load more" button
- Preserve scroll position when older messages load (no jump)
- Date separators between messages from different days — horizontal divider with date label
- Empty room state: terminal prompt style, something like "Channel initialized. Begin transmission." — in-world, minimal

### Real-time feel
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

</decisions>

<specifics>
## Specific Ideas

- Terminal prompt input with `>` prefix should feel like typing commands in a cyberpunk terminal
- Empty room state should be in-world text, not generic UI copy
- Send failure indicator matches the "ACCESS DENIED" red error aesthetic from login
- Unread dot on sidebar should be subtle glow, consistent with the phosphor green theme

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 02-text-chat-core*
*Context gathered: 2026-02-21*
