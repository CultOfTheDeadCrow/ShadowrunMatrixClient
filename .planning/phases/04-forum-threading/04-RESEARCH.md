# Phase 4: Forum Threading - Research

**Researched:** 2026-02-22
**Domain:** Matrix thread relations (m.thread), React view-switching, Zustand state
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **Thread list layout:** Title only — no content preview snippet (MVP). Metadata row per thread: original poster · reply count · last activity time (e.g. "shadowrunner · 12 replies · 2h ago"). Unread threads visually marked — same approach as room unread dot (glow or bold title for threads with new replies since last read). Thread ordering: latest activity first.
- **Thread navigation:** Replace-view — thread list disappears, thread fills chat area. Back navigation: BOTH a header back button (e.g. `< THREADS`) AND clicking the forum room in the sidebar both return to the thread list.
- **Thread creation:** Thread title is optional — if omitted the first line of the message acts as the thread title in the list. Initiation method: Claude's discretion (button in thread list header or transformed composer).
- **Reply experience:** Flat replies only — original post at top, replies below in chronological order (no nesting). Original post is visually distinct from replies. Reply composer: Claude's discretion (labeling differently acceptable).

### Claude's Discretion
- Thread ordering algorithm (latest activity first is the obvious default)
- Thread navigation pattern (replace-view vs side pane — replace-view preferred)
- New thread initiation (button in header vs composer transformation)
- Reply composer label/style

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| FORUM-01 | User can view a list of threads (top-level messages) in forum rooms with reply count and last activity | Thread list built from `room.getThreads()` — each `Thread` has `.length` (reply count), `.rootEvent` (OP), `.lastReply()` for last activity TS. Sort by `lastReply().getTs()` descending. |
| FORUM-02 | User can click a thread to see the original post and all threaded replies | Thread view reads `thread.rootEvent` for OP, `thread.events` for all replies in chronological order. Replace-view navigation via `activeThreadId` in Zustand store. |
| FORUM-03 | User can create a new thread by posting a top-level message in a forum room | Send plain `m.room.message` (no relation) in forum room — this becomes the thread root. Client must have `threadSupport: true` for SDK to create Thread objects from it. |
| FORUM-04 | User can reply to a thread using Matrix `m.thread` relation type | `client.sendEvent(roomId, threadId, 'm.room.message', { body, msgtype: 'm.text' })` — SDK's `addThreadRelationIfNeeded` automatically adds the `m.relates_to` relation. |
</phase_requirements>

## Summary

Forum threading in this project is implemented via the Matrix `m.thread` relation type (MSC3440, stable in Matrix v1.4+). The SDK version in use (matrix-js-sdk ^41.0.0-rc.0) has full thread support built in. The homeserver (Conduit) has supported threads since v0.6.0 (August 2023). The critical enablement step is adding `threadSupport: true` to `createClient()` options — without it, `client.supportsThreads()` returns `false` and `room.fetchRoomThreads()` is a no-op.

The thread data model maps cleanly to the requirements. `room.getThreads()` returns all known `Thread` objects. Each `Thread` has `.rootEvent` (the top-level post), `.length` (reply count), `.lastReply()` (last activity event), and `.events` (all reply events in chronological order for the thread timeline). Sending a reply uses the SDK's overloaded `sendEvent(roomId, threadId, eventType, content)` signature — the SDK automatically injects the `m.relates_to.rel_type: 'm.thread'` relation.

For the forum room's landing view (thread list) vs thread view (reply chain), the cleanest integration is an `activeThreadId: string | null` field in the Zustand room store or a dedicated forum store. When a forum room is active, the main content area renders `ForumView` instead of `ChatView`. Inside `ForumView`, if `activeThreadId` is null it shows `ThreadList`; if set it shows `ThreadView`. This is a replace-view pattern consistent with the existing `activeRoomId` pattern in `AppLayout.tsx`.

**Primary recommendation:** Enable `threadSupport: true` in `createMatrixClient()`, call `room.fetchRoomThreads()` after initial sync completes for forum rooms, then build a `ForumView` component with `ThreadList` / `ThreadView` sub-views driven by `activeThreadId` in Zustand.

## Standard Stack

### Core (already in project)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | ^41.0.0-rc.0 | Thread API (Thread class, room.getThreads(), sendEvent with threadId) | Already in project, has full m.thread support |
| zustand | ^5.0.11 | Forum view state (activeThreadId, thread unread tracking) | Already in project, established pattern |
| react | ^19.2.4 | ForumView / ThreadList / ThreadView components | Already in project |
| date-fns | ^4.1.0 | Relative timestamps ("2h ago") in thread list metadata | Already in project |

### Supporting (already in project)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| react-markdown | ^10.1.0 | Render OP body and replies with markdown | Thread view OP and reply bodies |

### Alternatives Considered
None needed — all required libraries are already present.

**No new installations required.** The entire feature is built on existing dependencies.

## Architecture Patterns

### Recommended Project Structure
```
src/
├── components/
│   ├── forum/           # New — all forum-specific components
│   │   ├── ForumView.tsx        # Top-level: either ThreadList or ThreadView
│   │   ├── ThreadList.tsx       # Thread list with metadata rows
│   │   ├── ThreadListItem.tsx   # Single thread row in list
│   │   ├── ThreadView.tsx       # Thread detail: OP + flat replies
│   │   ├── ThreadPost.tsx       # Original post (styled distinctly)
│   │   └── ThreadReply.tsx      # Reply item in thread
│   └── chat/
│       └── MessageComposer.tsx  # Reuse for reply composer (new prop: placeholder)
├── stores/
│   └── forum-store.ts   # New — activeThreadId, thread unread state
├── lib/matrix/
│   └── threading.ts     # New — loadThreads(), sendThreadReply(), sendNewThread()
└── styles/
    └── forum.css        # New — thread list and thread view styles
```

### Pattern 1: Enabling Thread Support in SDK
**What:** Add `threadSupport: true` to the Matrix client options so `room.getThreads()` returns populated Thread objects and `room.fetchRoomThreads()` fetches thread data from the server.
**When to use:** At client creation time — required before any thread API calls work.
**Example:**
```typescript
// Source: matrix-js-sdk/src/client.ts — clientOpts.threadSupport
// File: src/lib/matrix/client.ts

matrixClient = sdk.createClient({
  baseUrl: config.homeserverUrl,
  accessToken: config.accessToken,
  userId: config.userId,
  deviceId: config.deviceId,
  threadSupport: true,  // REQUIRED: enables Thread objects and fetchRoomThreads()
})
```

### Pattern 2: Loading Threads for a Forum Room
**What:** After sync completes, call `room.fetchRoomThreads()` to populate `room.getThreads()`.
**When to use:** When a forum room becomes active. May need debouncing if called frequently.
**Example:**
```typescript
// Source: matrix-js-sdk/src/models/room.ts — Room.fetchRoomThreads()
// File: src/lib/matrix/threading.ts

export async function loadThreadsForRoom(roomId: string): Promise<Thread[]> {
  const client = getMatrixClient()
  if (!client) return []

  const room = client.getRoom(roomId)
  if (!room) return []

  // fetchRoomThreads is a no-op if client.supportsThreads() is false
  // (i.e., threadSupport was not set to true in createClient)
  await room.fetchRoomThreads()

  return room.getThreads()
}
```

### Pattern 3: Building Thread List Data
**What:** Convert Thread objects to display-ready data for ThreadListItem components.
**When to use:** Rendering ThreadList component.
**Example:**
```typescript
// Source: matrix-js-sdk/src/models/thread.ts — Thread class
// File: src/components/forum/ThreadList.tsx

interface ThreadSummary {
  threadId: string          // thread.id (root event ID)
  title: string             // thread.rootEvent content body (first line)
  author: string            // thread.rootEvent.getSender() display name
  replyCount: number        // thread.length (reply count, not including root)
  lastActivityTs: number    // thread.lastReply()?.getTs() ?? thread.rootEvent?.getTs()
  hasUnread: boolean        // compare lastActivityTs to last-read tracking
}

function buildThreadSummary(thread: Thread, room: Room): ThreadSummary {
  const rootEvent = thread.rootEvent
  const body = rootEvent?.getContent().body || ''
  const title = body.split('\n')[0] || '(no title)'  // first line as title
  const sender = rootEvent?.getSender() || 'Unknown'
  const senderName = room.getMember(sender)?.name || sender
  const lastReply = thread.lastReply()
  const lastActivityTs = lastReply?.getTs() ?? rootEvent?.getTs() ?? 0

  return { threadId: thread.id, title, author: senderName, replyCount: thread.length, lastActivityTs, hasUnread: false }
}

// Sort by latest activity descending:
const sorted = threads.sort((a, b) => b.lastActivityTs - a.lastActivityTs)
```

### Pattern 4: Sending a Thread Reply
**What:** Use the SDK's overloaded `sendEvent(roomId, threadId, eventType, content)` — the SDK automatically adds the `m.relates_to` relation with `rel_type: 'm.thread'`.
**When to use:** User submits reply in ThreadView composer.
**Example:**
```typescript
// Source: matrix-js-sdk/src/client.ts — addThreadRelationIfNeeded auto-injects relation
// File: src/lib/matrix/threading.ts

export async function sendThreadReply(
  roomId: string,
  threadId: string,    // root event ID of the thread
  body: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  // threadId as second arg triggers addThreadRelationIfNeeded internally
  // Result event will have: m.relates_to.rel_type = 'm.thread', event_id = threadId
  return client.sendEvent(roomId, threadId, 'm.room.message', {
    body,
    msgtype: 'm.text',
  })
}
```

### Pattern 5: Creating a New Thread
**What:** Send a plain `m.room.message` with no `m.relates_to` relation. This becomes the thread root. The SDK creates a Thread object from it automatically when `threadSupport: true`.
**When to use:** User submits new thread form.
**Example:**
```typescript
// Source: matrix-js-sdk/src/client.ts — sendEvent without threadId creates root
// File: src/lib/matrix/threading.ts

export async function sendNewThread(
  roomId: string,
  body: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  // No threadId (second arg) = no m.relates_to injected = this IS the thread root
  return client.sendEvent(roomId, 'm.room.message', {
    body,
    msgtype: 'm.text',
  })
}
```

### Pattern 6: Real-time Thread Updates
**What:** Listen to `RoomEvent.Timeline` filtering for `m.thread`-related events, or use `ThreadEvent.New` / `ThreadEvent.NewReply` for cleaner handling.
**When to use:** Keeping thread list and thread view up to date without polling.
**Example:**
```typescript
// Source: matrix-js-sdk/src/models/thread.ts — ThreadEvent enum
// Source: matrix-js-sdk/src/models/room.ts — Room emits ThreadEvent.New, ThreadEvent.NewReply

import { ThreadEvent } from 'matrix-js-sdk'

// Listen for new thread replies (for unread tracking):
room.on(ThreadEvent.NewReply, (thread: Thread, event: MatrixEvent) => {
  // Update forum store: mark this thread as having new replies
  useForumStore.getState().markThreadUnread(roomId, thread.id)
})

// Listen for new threads created:
room.on(ThreadEvent.New, (thread: Thread, toStartOfTimeline: boolean) => {
  // Refresh thread list in store
  useForumStore.getState().refreshThreads(roomId)
})
```

### Pattern 7: Forum View Navigation (Replace-View)
**What:** `AppLayout.tsx` renders `ForumView` for forum rooms instead of `ChatView`. Inside `ForumView`, `activeThreadId` in the forum store controls which sub-view renders.
**When to use:** Any forum room selection.
**Example:**
```typescript
// File: src/components/layout/AppLayout.tsx (modified)
// File: src/stores/forum-store.ts (new)

// In AppLayout:
const activeRoom = rooms.find((r) => r.roomId === activeRoomId)
if (activeRoom?.roomType === 'forum') {
  return <ForumView roomId={activeRoomId} />
}
return <ChatView roomId={activeRoomId} />

// ForumView internally:
const { activeThreadId, setActiveThread, clearActiveThread } = useForumStore()
if (activeThreadId) {
  return <ThreadView roomId={roomId} threadId={activeThreadId} onBack={clearActiveThread} />
}
return <ThreadList roomId={roomId} onSelectThread={setActiveThread} />

// Clicking forum room in sidebar while thread is open → clearActiveThread in setActiveRoom:
setActiveRoom: (roomId: string) => {
  // Also clear any active thread when switching rooms
  useForumStore.getState().clearActiveThread()
  set(...)
}
```

### Anti-Patterns to Avoid
- **Calling `room.getThreads()` before `room.fetchRoomThreads()` completes:** Returns empty array. Always await `fetchRoomThreads()` first.
- **Using `sendEvent(roomId, eventType, content)` (3-arg form) for replies:** This form cannot attach a threadId. Use the 4-arg form `sendEvent(roomId, threadId, eventType, content)`.
- **Omitting `threadSupport: true` in `createClient()`:** `client.supportsThreads()` returns false, `fetchRoomThreads()` is a no-op, and `room.getThreads()` is always empty. This is the most likely implementation-breaking mistake.
- **Parsing `m.relates_to` manually to detect thread replies:** Use `event.isRelation(THREAD_RELATION_TYPE.name)` or `event.getRelation()?.rel_type === 'm.thread'`.
- **Treating `thread.length` as total post count:** `thread.length` is reply count only (excludes the root event). To show "12 replies" in the UI, use `thread.length` directly.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Thread metadata (reply count, last event) | Manual counting via timeline scan | `thread.length` + `thread.lastReply()` | SDK maintains this via server aggregation |
| Thread reply detection | Parse `m.relates_to` manually | `event.isRelation(THREAD_RELATION_TYPE.name)` | Handles stable+unstable rel_type names |
| Adding thread relation to reply event | Build `m.relates_to` content manually | `client.sendEvent(roomId, threadId, ...)` (SDK's `addThreadRelationIfNeeded`) | Also handles `m.in_reply_to` fallback chain |
| Thread object management | Manual Map<threadId, events[]> | `room.getThreads()` / `room.getThread(id)` | SDK handles dedup, ordering, server aggregation |
| Relative timestamps | Custom "time ago" formatting | `date-fns formatDistanceToNow()` | Already in project, handles edge cases |

**Key insight:** The matrix-js-sdk Thread model handles all the complex aggregation. The app's job is to read `room.getThreads()`, display it, and send events with the correct `threadId` argument.

## Common Pitfalls

### Pitfall 1: Thread Support Not Enabled
**What goes wrong:** `room.getThreads()` returns `[]`. `room.fetchRoomThreads()` is a no-op. Forum view shows no threads even when the room has them.
**Why it happens:** `threadSupport: true` is not in `createClient()` options. `client.supportsThreads()` returns `false`.
**How to avoid:** Add `threadSupport: true` to `createMatrixClient()` in `src/lib/matrix/client.ts` as the first step of implementation.
**Warning signs:** `room.getThreads()` always returns empty array; `client.supportsThreads()` returns false.

### Pitfall 2: `fetchRoomThreads()` Called Before Sync Ready
**What goes wrong:** Returns without loading thread data, or throws an error.
**Why it happens:** The room timeline hasn't populated yet when `fetchRoomThreads()` is called.
**How to avoid:** Only call `fetchRoomThreads()` inside a handler that fires after sync state is `SYNCING`, consistent with how `loadRooms()` is called in `App.tsx`.
**Warning signs:** `room.threadsReady` stays false, thread list empty on first load.

### Pitfall 3: Thread List Stale After New Reply
**What goes wrong:** Thread list doesn't update when another user posts a reply. Reply counts and last-activity times are stale.
**Why it happens:** `room.getThreads()` is called once and result is cached in local state without subscribing to thread events.
**How to avoid:** Subscribe to `ThreadEvent.NewReply` (and `ThreadEvent.New` for new threads) on the Room object. Re-read `room.getThreads()` or update the specific thread's data in the store when these fire.
**Warning signs:** Thread list only updates after page reload.

### Pitfall 4: Thread View Shows No Events
**What goes wrong:** `thread.events` returns empty array when thread view opens.
**Why it happens:** Thread timeline hasn't been fetched from the server. Unlike the room timeline which is populated during sync, thread timelines are lazy-loaded.
**How to avoid:** Call `client.paginateEventTimeline(thread.liveTimeline, { backwards: false })` or use `client.getThreadTimeline(roomId, threadId)` after navigating into a thread to populate `thread.events`.
**Warning signs:** `thread.events.length === 0` even when `thread.length > 0`.

### Pitfall 5: Thread Unread Tracking With No Server Read Receipts
**What goes wrong:** The unread indicator on threads is always on, or never on, because thread-level read receipts are handled differently from room-level ones.
**Why it happens:** Thread read receipts use `thread_id` field in the receipt body (MSC3771). The existing room unread tracking (based on RoomEvent.Timeline) won't naturally track per-thread unread state.
**How to avoid:** Track thread unread state locally in the forum store: when a thread is opened (ThreadView mounted), mark it as read locally. Track `lastReadTs` per thread in the store. Compare incoming `ThreadEvent.NewReply` timestamps against `lastReadTs`.
**Warning signs:** All threads always appear unread, or unread indicator never appears for new replies.

### Pitfall 6: Sidebar Forum Room Click Not Returning to Thread List
**What goes wrong:** Clicking the active forum room in the sidebar while viewing a thread does nothing (because `setActiveRoom(sameRoomId)` may be a no-op).
**Why it happens:** `setActiveRoom` in the room store skips update if roomId hasn't changed. `activeThreadId` in the forum store is not cleared.
**How to avoid:** In `RoomListItem` click handler (or in `setActiveRoom`), also call `useForumStore.getState().clearActiveThread()` to reset to thread list view.
**Warning signs:** Back navigation via sidebar doesn't work, only the header back button does.

## Code Examples

Verified patterns from the installed matrix-js-sdk (^41.0.0-rc.0):

### Thread List Load Pattern
```typescript
// Source: matrix-js-sdk/src/models/room.ts
import { ThreadEvent, type Thread, type Room } from 'matrix-js-sdk'

// After room.fetchRoomThreads() resolves:
const threads: Thread[] = room.getThreads()

// Sort by last activity (descending):
const sorted = threads.sort((a, b) => {
  const aTs = a.lastReply()?.getTs() ?? a.rootEvent?.getTs() ?? 0
  const bTs = b.lastReply()?.getTs() ?? b.rootEvent?.getTs() ?? 0
  return bTs - aTs
})
```

### Thread Reply Send Pattern
```typescript
// Source: matrix-js-sdk/src/client.ts — sendEvent overload with threadId
// The 4-arg form automatically injects m.relates_to with rel_type: 'm.thread'
const result = await client.sendEvent(roomId, threadId, 'm.room.message', {
  body: replyText,
  msgtype: 'm.text',
})
```

### Thread Root Event Data Access
```typescript
// Source: matrix-js-sdk/src/models/thread.ts
const thread: Thread = room.getThread(threadId)
const rootEvent = thread.rootEvent                    // MatrixEvent (the OP)
const body = rootEvent?.getContent().body ?? ''
const sender = rootEvent?.getSender() ?? 'Unknown'
const ts = rootEvent?.getTs() ?? 0
const replyCount = thread.length                      // excludes root event
const lastReply = thread.lastReply()                  // MatrixEvent | null
const allReplies = thread.events                      // MatrixEvent[] (live timeline)
```

### Thread Real-Time Listener
```typescript
// Source: matrix-js-sdk/src/models/room.ts — emits ThreadEvent.New and ThreadEvent.NewReply
import { ThreadEvent, type Thread, type MatrixEvent } from 'matrix-js-sdk'

room.on(ThreadEvent.NewReply, (thread: Thread, event: MatrixEvent) => {
  // thread.id is the root event ID
  // event is the new reply MatrixEvent
})

room.on(ThreadEvent.New, (thread: Thread, toStartOfTimeline: boolean) => {
  // A completely new thread was created in this room
})
```

### Relative Timestamp with date-fns
```typescript
// Source: date-fns documentation — formatDistanceToNow
import { formatDistanceToNow } from 'date-fns'

const relativeTime = formatDistanceToNow(new Date(lastActivityTs), { addSuffix: true })
// → "about 2 hours ago"
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| MSC3440 unstable (`io.element.thread`) | Stable `m.thread` (Matrix v1.4) | September 2022 | SDK uses stable by default when server supports v1.4 |
| Manual thread timeline fetch | `room.fetchRoomThreads()` populating `room.getThreads()` | matrix-js-sdk ~14+ | No manual REST calls needed |
| Per-thread read receipts via custom state | MSC3771 `thread_id` in receipt body | Matrix v1.4 | SDK handles automatically when threadSupport enabled |

**Deprecated/outdated:**
- `io.element.thread` unstable rel_type: SDK uses `m.thread` stable unless server lacks v1.4 support. Conduit supports v1.4, so stable is used.
- 3-arg `sendEvent(roomId, eventType, content)` for replies: use 4-arg form with `threadId`.

## Open Questions

1. **Conduit thread list endpoint support (fetchRoomThreadList)**
   - What we know: Conduit has supported threads since v0.6.0 (August 2023). `doesServerSupportThread()` checks if server version is v1.4+.
   - What's unclear: Whether Conduit's specific version supports the `/rooms/{roomId}/threads` endpoint (MSC3856 — thread list API) or only the thread relation. If not, `fetchRoomThreads()` falls back to filtering the message history, which is slower.
   - Recommendation: This is a non-blocking concern. The SDK fallback (filter all messages for thread roots) works correctly. For an 8-person group with low message volume, the fallback is acceptable.

2. **Thread timeline lazy loading behavior**
   - What we know: `thread.events` is populated lazily — not guaranteed to be populated when `room.getThreads()` first runs.
   - What's unclear: Whether `fetchRoomThreads()` also fetches thread events, or just root events.
   - Recommendation: When opening a thread view, check `thread.events.length` and call `client.paginateEventTimeline(thread.liveTimeline, { backwards: false })` if empty. This is the safe pattern.

3. **Thread unread tracking without server-side receipt checking**
   - What we know: Per-thread read receipts exist in the SDK (MSC3771) but may not be reliable on Conduit.
   - What's unclear: Whether Conduit properly acknowledges thread-level read receipts.
   - Recommendation: Use local timestamp-based unread tracking in the forum store. Store `lastViewedTs` per thread in a `Map<threadId, number>`. Compare against `thread.lastReply()?.getTs()` for unread status. This is simple and works regardless of server support.

## Sources

### Primary (HIGH confidence)
- matrix-js-sdk installed source `node_modules/matrix-js-sdk/src/models/thread.ts` — Thread class, ThreadEvent enum, thread API
- matrix-js-sdk installed source `node_modules/matrix-js-sdk/src/models/room.ts` — getThreads(), fetchRoomThreads(), createThread(), ThreadEvent emissions
- matrix-js-sdk installed source `node_modules/matrix-js-sdk/src/client.ts` — sendEvent 4-arg overload, addThreadRelationIfNeeded, doesServerSupportThread, threadSupport option
- matrix-js-sdk installed source `node_modules/matrix-js-sdk/src/models/event.ts` — IThreadBundledRelationship interface
- Project source `src/lib/matrix/client.ts` — confirmed threadSupport is NOT currently set
- Project source `src/stores/room-store.ts` — RoomInfo type, setActiveRoom pattern
- Project source `src/components/layout/AppLayout.tsx` — replace-view pattern to follow

### Secondary (MEDIUM confidence)
- https://conduit.rs/changelog/ — Confirmed Conduit thread support since v0.6.0 (August 2023)
- Matrix v1.4 release (September 2022) — m.thread stable, MSC3440 merged

### Tertiary (LOW confidence)
- Conduit MSC3856 (thread list endpoint) support status — not confirmed, SDK fallback assumed

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies, all verified in installed source
- Architecture: HIGH — patterns derived from actual SDK source code, not assumptions
- Pitfalls: HIGH for pitfalls 1-3 (verified from SDK internals), MEDIUM for pitfalls 4-6 (inferred from patterns)
- Conduit thread support: MEDIUM — confirmed v0.6.0 added threads, specific MSC coverage not fully verified

**Research date:** 2026-02-22
**Valid until:** 2026-03-22 (matrix-js-sdk 41.x stable, Conduit support won't regress)
