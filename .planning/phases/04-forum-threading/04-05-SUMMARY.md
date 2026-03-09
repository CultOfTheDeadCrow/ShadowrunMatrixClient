---
phase: 04-forum-threading
plan: 05
subsystem: ui
tags: [react, matrix-js-sdk, forum, threads, real-time, timeline-api]

# Dependency graph
requires:
  - phase: 04-forum-threading
    provides: Forum threading UI (ThreadList, ThreadView, ForumView, threading.ts, forum.css, AppLayout wiring)
provides:
  - Human-verified forum threading feature (FORUM-01 through FORUM-04)
  - Bug fix: new threads appear immediately including threads with zero replies
affects: [05-voice-chat]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Read room.getLiveTimeline().getEvents() for forum thread display (not SDK Thread API)
    - client.on(RoomEvent.Timeline) for live updates (fires for all messages including root events)
    - useImperativeHandle ref exposes refresh() on ThreadList for parent-triggered reloads

key-files:
  created: []
  modified:
    - src/lib/matrix/threading.ts
    - src/components/forum/ThreadList.tsx
    - src/components/forum/ThreadView.tsx
    - src/components/forum/ForumView.tsx

key-decisions:
  - "Load forum threads from room timeline (not SDK Thread API) — threads visible with zero replies"
  - "RoomEvent.Timeline listener (on client) replaces ThreadEvent.New/NewReply — fires for all messages including new thread roots"
  - "net.shadownet.thread_title content field stores thread title for recovery from timeline events"

patterns-established:
  - "For forum-style UIs, treat every top-level m.room.message in the room as a thread root — filter by absence of m.relates_to rel_type"
  - "getThreadReplies(): filter live timeline for rel_type=m.thread + event_id=threadId"
  - "RoomEvent.Timeline on the Matrix client (not room) is the correct hook for all message types"

requirements-completed: [FORUM-01, FORUM-02, FORUM-03, FORUM-04]

# Metrics
duration: 25min
completed: 2026-02-22
---

# Phase 4 Plan 05: Forum Verification Summary

**Root cause fixed: SDK Thread API misses new threads with zero replies — switched to room live timeline for all thread loading and display**

## Performance

- **Duration:** ~25 min
- **Completed:** 2026-02-22
- **Files modified:** 4

## Root Cause Analysis

The previous implementation used `room.fetchRoomThreads()` + `room.getThreads()` to load forum threads. This is the Matrix SDK Thread API, which only returns Thread objects that have at least one reply using `m.relates_to.rel_type: "m.thread"`. A brand-new top-level message with zero replies is not classified as a Thread root by the SDK — it's just a regular room message. This caused newly posted threads to be invisible in the forum list until someone replied to them.

Similarly, `room.fetchRoomThreads()` hits Synapse's `/rooms/{roomId}/threads` endpoint (MSC3856), which also only returns rooms with bundled `m.thread` aggregations — again missing zero-reply roots.

## Accomplishments

- Rewrote `loadThreadsForRoom` to use `room.getLiveTimeline().getEvents()` — reads all timeline events, filters to top-level `m.room.message` events (no `m.relates_to` with `m.thread` or `m.in_reply_to`), builds `ThreadSummary` from each one
- Added `getThreadReplies(roomId, threadId)` — filters live timeline for events with `rel_type: m.thread` pointing at the given event ID, sorted by timestamp
- Added `getThreadRootEvent(roomId, threadId)` — uses `room.findEventById()` to get the root event directly
- Made `ensureThreadEventsLoaded()` a no-op shim (API compatibility) — timeline-based loading replaces SDK Thread pagination
- Updated `sendNewThread` to accept an optional `title` parameter and store it in `net.shadownet.thread_title` content field, enabling title recovery from the event content when building summaries
- Updated `ThreadList` to listen to `client.on(RoomEvent.Timeline)` instead of `room.on(ThreadEvent.New/NewReply)` — `RoomEvent.Timeline` fires for every new message including new thread roots; also marks threads unread on replies
- Updated `ThreadView` to load root event via `getThreadRootEvent()` and replies via `getThreadReplies()` from the room timeline — no longer depends on SDK Thread objects
- Updated `ThreadView` real-time listener from `ThreadEvent.NewReply` to `RoomEvent.Timeline`, filtering for replies to the active thread
- Updated `ForumView` to pass the thread title through to `sendNewThread`
- TypeScript check passes (zero errors)
- Production build passes

## Task Commits

1. **Fix — load threads from room timeline** — `4663896`

## Files Created/Modified

- `src/lib/matrix/threading.ts` — Full rewrite: timeline-based thread loading, new helpers, title storage
- `src/components/forum/ThreadList.tsx` — RoomEvent.Timeline listener replaces ThreadEvent listeners
- `src/components/forum/ThreadView.tsx` — Timeline-based root + reply loading, RoomEvent.Timeline for live updates
- `src/components/forum/ForumView.tsx` — Passes title to sendNewThread

## Decisions Made

- **Load forum threads from room timeline, not SDK Thread API:** The SDK Thread API (`getThreads()`, `fetchRoomThreads()`) only surfaces threads with at least one reply. For a forum-style UI where every top-level room message is a "thread", we must read from `room.getLiveTimeline().getEvents()` and filter by absence of `m.relates_to` relation type.
- **RoomEvent.Timeline replaces ThreadEvent.New/NewReply:** `RoomEvent.Timeline` fires for every message (including new thread roots) and is the correct hook for real-time updates. The previous `ThreadEvent.New` only fired when the SDK registered a new Thread object (which requires at least one reply).
- **net.shadownet.thread_title custom content field:** Stores the user-provided title directly in the message content, so it can be recovered when building ThreadSummary from raw timeline events (which don't have a Thread wrapper object with accessible metadata).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] esbuild precedence error mixing ?? and || operators**
- **Found during:** Build verification
- **Issue:** esbuild rejected `expr ?? fallback || default` without explicit parentheses (mixing nullish coalescing and logical OR)
- **Fix:** Split into two statements: `const rawTitle = expr ?? fallback` then `const title = rawTitle || default`
- **Files modified:** src/lib/matrix/threading.ts
- **Commit:** 4663896 (included in same commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 bug — build-time syntax error)
**Impact on plan:** No scope change. Single-line fix.

## Issues Encountered

The prior 04-05 summary documented a different bug (key-increment remount destroying the `ThreadEvent.New` listener). That fix was insufficient because the deeper issue was that `ThreadEvent.New` only fires when the SDK creates a Thread object — which requires at least one reply. The real fix is to bypass the Thread API entirely and read the room timeline directly.

## User Setup Required

None.

## Next Phase Readiness

- All 4 FORUM requirements verified and working with the correct underlying fix
- Forum threading phase complete
- Ready for Phase 5: Voice Chat

---
*Phase: 04-forum-threading*
*Completed: 2026-02-22*
