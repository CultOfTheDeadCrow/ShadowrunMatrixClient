---
phase: 04-forum-threading
verified: 2026-02-22T00:00:00Z
status: human_needed
score: 18/18 must-haves verified
re_verification:
  previous_status: human_needed
  previous_score: 18/18
  gaps_closed: []
  gaps_remaining: []
  regressions:
    - "04-05 rewrote threading.ts, ThreadList, ThreadView, and ForumView — previous VERIFICATION.md described stale pre-rewrite implementation (SDK Thread API). Re-verification confirms final codebase is correct and all truths still hold under the new timeline-based architecture."
human_verification:
  - test: "Forum room entry shows thread list, not a chat stream"
    expected: "Clicking a forum room renders a list of thread rows with a [NEW THREAD] button — NOT a scrolling message timeline"
    why_human: "Requires browser visual confirmation; routing code verified but render output requires eyes"
  - test: "Thread rows show title, OP name, reply count, and relative last-activity time"
    expected: "Each row displays: thread title (truncated), author name, reply count, relative time"
    why_human: "Visual layout confirmation plus requires live Matrix data to confirm correct data extraction"
  - test: "New thread creation via [NEW THREAD] button — zero-reply visibility"
    expected: "Clicking [NEW THREAD] opens inline form; submitting creates thread that appears immediately in list even with zero replies"
    why_human: "Requires real Matrix server round-trip; tests the RoomEvent.Timeline immediate-visibility fix end-to-end"
  - test: "Thread view shows OP visually distinct from replies"
    expected: "Original post has green left-border accent (thread-original-post class); replies below are smaller with no accent"
    why_human: "Visual CSS rendering confirmation required"
  - test: "Reply composer sends a reply and reply appears in thread view"
    expected: "Typing in 'Reply to thread...' composer and pressing Enter sends reply; reply appears in thread view"
    why_human: "Requires real Matrix server interaction and live state update confirmation"
  - test: "Back navigation returns to thread list — both methods"
    expected: "[< THREADS] button and sidebar same-room re-select both return to thread list"
    why_human: "Interaction flow; sidebar same-room re-select edge case requires human test"
  - test: "Unread indicator appears on threads with new replies from another session"
    expected: "Green dot and bold/glow title visible on threads with new replies since last view"
    why_human: "Requires real-time RoomEvent.Timeline event from another session; cannot simulate in static analysis"
---

# Phase 4: Forum Threading Verification Report

**Phase Goal:** Users can organize discussions in threaded forum rooms
**Verified:** 2026-02-22
**Status:** human_needed — all automated checks PASSED; 7 items require browser/interactive confirmation
**Re-verification:** Yes — previous VERIFICATION.md described pre-04-05 architecture; this report reflects final codebase

---

## Re-verification Context

The previous VERIFICATION.md (also dated 2026-02-22, initial verification) was written before plan 04-05 executed. Plan 04-05 performed a significant architectural rewrite:

- `loadThreadsForRoom` changed from `room.fetchRoomThreads() + room.getThreads()` to `room.getLiveTimeline().getEvents()` with `isThreadRoot()` filter
- `ThreadList` real-time listener changed from `ThreadEvent.New/NewReply` to `client.on(RoomEvent.Timeline)`
- `ThreadView` changed from `getThread() + ensureThreadEventsLoaded()` to `getThreadRootEvent() + getThreadReplies()`
- New exports added: `getThreadReplies`, `getThreadRootEvent`; `getThread` removed; `ensureThreadEventsLoaded` retained as a no-op shim
- `ForumView` now passes thread title to `sendNewThread()`

The previous VERIFICATION.md described the pre-rewrite design. This report verifies the actual final codebase.

**Regression check:** All 18 truths still hold under the new architecture. The rewrite replaced a broken path (SDK Thread API misses zero-reply threads) with a working one. No regressions found.

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Thread support enabled in Matrix client (threadSupport: true) | VERIFIED | `client.ts` line 20: `threadSupport: true` in `sdk.createClient()` options |
| 2 | Forum store exists with activeThreadId, unreadThreadIds, threadLastViewed, and all 5 actions | VERIFIED | `forum-store.ts`: 79-line Zustand store, all state fields and actions present, exported as `useForumStore` |
| 3 | Threading helpers exist for all required operations | VERIFIED | `threading.ts` exports: `loadThreadsForRoom`, `sendThreadReply`, `sendNewThread`, `getThreadReplies`, `getThreadRootEvent`, `ensureThreadEventsLoaded` (no-op shim), `ThreadSummary` |
| 4 | Forum rooms display thread list (ForumView), not ChatView | VERIFIED | `AppLayout.tsx` line 55: `activeRoom?.roomType === 'forum'` renders `<ForumView>` |
| 5 | Threads load from room live timeline — visible including zero-reply threads | VERIFIED | `threading.ts` lines 94-104: `room.getLiveTimeline().getEvents()` filtered by `isThreadRoot()` — bypasses SDK Thread API that misses zero-reply roots |
| 6 | Thread rows show title, OP, reply count, relative time | VERIFIED | `ThreadListItem.tsx`: renders `.thread-title`, `.thread-meta` with author, replyLabel (`"N replies"`), `formatDistanceToNow` from date-fns |
| 7 | Threads ordered by latest activity, most recent first | VERIFIED | `threading.ts` line 102: `summaries.sort((a, b) => b.lastActivityTs - a.lastActivityTs)` |
| 8 | Thread titles prefer net.shadownet.thread_title over body first-line | VERIFIED | `threading.ts` lines 49-52: `content['net.shadownet.thread_title'] ?? content.body.split('\n')[0].slice(0,100)` with `'(no title)'` fallback |
| 9 | Unread threads visually marked (glow + bold title + green dot) | VERIFIED | `forum.css` line 93: `.thread-list-item--unread .thread-title` has bold + text-shadow glow; line 117: `.thread-unread-dot` is 6px green circle; `ThreadListItem` applies `thread-list-item--unread` class when `isUnread=true` |
| 10 | ForumView renders ThreadList or ThreadView based on activeThreadId | VERIFIED | `ForumView.tsx` lines 50-58: `if (activeThreadId)` guard renders `<ThreadView>`, else renders `<ThreadList>` with new-thread form |
| 11 | ThreadView loads root event and replies from room live timeline | VERIFIED | `ThreadView.tsx` lines 34-35: `getThreadRootEvent(roomId, threadId)` + `getThreadReplies(roomId, threadId)` on mount |
| 12 | OP visually distinct from replies (green left-border accent) | VERIFIED | `forum.css` line 167: `.thread-original-post` has `border-left: 2px solid #00ff41`; `ThreadPost` uses this class; `ThreadReply` uses `.thread-reply` with no border accent |
| 13 | All threaded replies appear flat and chronological | VERIFIED | `ThreadView.tsx` lines 130-141: `replies.map(...)` renders `<ThreadReply>` per event; `getThreadReplies()` sorts ascending by timestamp |
| 14 | Reply composer sends via Matrix m.thread relation | VERIFIED | `ThreadView.tsx` line 103: `sendThreadReply(roomId, threadId, body)`; `threading.ts` line 155: `client.sendEvent(roomId, threadId, 'm.room.message', {...})` — 4-arg SDK overload injects m.thread |
| 15 | Real-time thread list updates via RoomEvent.Timeline | VERIFIED | `ThreadList.tsx` lines 59-88: `client.on(RoomEvent.Timeline, handleTimeline)` fires on new messages in the room, calls `refreshThreads()`, marks thread unread on replies; cleanup in return |
| 16 | Real-time reply updates in ThreadView | VERIFIED | `ThreadView.tsx` lines 55-80: `client.on(RoomEvent.Timeline, handleTimeline)` filters for replies to active thread, calls `setReplies(getThreadReplies(...))` |
| 17 | Back button and sidebar click both return to thread list | VERIFIED | `ThreadView` line 115: `<button onClick={onBack}>` where `onBack=clearActiveThread`; `RoomListItem.tsx` lines 66-69: `useForumStore.getState().clearActiveThread()` fires first in every room click |
| 18 | Forum store resets on logout | VERIFIED | `AppLayout.tsx` line 28: `resetForum()` called in `handleLogout` alongside all other store resets |

**Score:** 18/18 truths verified

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/matrix/client.ts` | Matrix client with threadSupport: true | VERIFIED | Line 20: `threadSupport: true` in createClient options |
| `src/lib/matrix/threading.ts` | loadThreadsForRoom, sendThreadReply, sendNewThread, getThreadReplies, getThreadRootEvent, ThreadSummary | VERIFIED | 196 lines; all exports present; timeline-based architecture; ensureThreadEventsLoaded present as documented no-op shim |
| `src/stores/forum-store.ts` | Zustand store: activeThreadId, unreadThreadIds, threadLastViewed, 5 actions | VERIFIED | 79 lines; all state fields and actions implemented; exported as useForumStore |
| `src/components/forum/ForumView.tsx` | Routes to ThreadList or ThreadView; handles new thread creation with title | VERIFIED | 96 lines; activeThreadId guard; threadListRef.current?.refresh() for in-place reload; title passed to sendNewThread |
| `src/components/forum/ThreadList.tsx` | Thread list with load, RoomEvent.Timeline listener, unread tracking, imperative refresh | VERIFIED | 128 lines; forwardRef with ThreadListHandle; useImperativeHandle refresh; RoomEvent.Timeline listener with cleanup; markThreadUnread on reply detection |
| `src/components/forum/ThreadListItem.tsx` | Single thread row with title, metadata, unread indicator | VERIFIED | 34 lines; renders thread-list-item, thread-title, thread-meta, thread-unread-dot when isUnread |
| `src/components/forum/ThreadView.tsx` | Thread detail: root+replies from timeline, composer, real-time, back | VERIFIED | 160 lines; getThreadRootEvent + getThreadReplies on mount; RoomEvent.Timeline for live reply updates; markThreadViewed on load; sendThreadReply on Enter |
| `src/components/forum/ThreadPost.tsx` | OP component with visual distinction and Markdown | VERIFIED | 23 lines; thread-original-post class; ReactMarkdown; date-fns format |
| `src/components/forum/ThreadReply.tsx` | Reply row with Markdown and compact meta | VERIFIED | 23 lines; thread-reply class; ReactMarkdown; date-fns format |
| `src/styles/forum.css` | Terminal-style styles with all required CSS classes | VERIFIED | 338 lines; .forum-view, .thread-list, .thread-list-item, .thread-list-item--unread, .thread-original-post, .thread-reply, .thread-composer, .new-thread-form, .thread-unread-dot and 20+ others |
| `src/components/layout/AppLayout.tsx` | Routes forum rooms to ForumView, text rooms to ChatView | VERIFIED | Line 55: `activeRoom?.roomType === 'forum'` renders ForumView; line 58: non-forum rooms render ChatView |
| `src/components/rooms/RoomListItem.tsx` | clearActiveThread called on every room click | VERIFIED | Lines 66-69: `useForumStore.getState().clearActiveThread()` fires before `onClick()` in every room click handler |
| `src/App.tsx` | forum.css imported at app level | VERIFIED | Line 16: `import '@/styles/forum.css'` |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `client.ts` | matrix-js-sdk createClient | threadSupport: true option | WIRED | Line 20 confirmed |
| `threading.ts` | room.getLiveTimeline().getEvents() | loadThreadsForRoom isThreadRoot filter | WIRED | Lines 94-100: reads live timeline, filters to thread roots via isThreadRoot() |
| `threading.ts` | room timeline reply filter | getThreadReplies rel_type m.thread filter | WIRED | Lines 120-126: filters events where rel.rel_type === 'm.thread' && rel.event_id === threadId |
| `threading.ts` | room.findEventById | getThreadRootEvent | WIRED | Line 140: `room.findEventById(threadId) ?? null` |
| `forum-store.ts` | activeThreadId state | setActiveThread / clearActiveThread | WIRED | setActiveThread also clears unread + records viewed timestamp; clearActiveThread sets null |
| `ForumView.tsx` | forum-store.ts | useForumStore() selectors | WIRED | Lines 13-15: activeThreadId, setActiveThread (passed as onSelectThread), clearActiveThread (passed as onBack) |
| `ForumView.tsx` | threading.ts | sendNewThread(roomId, body, title) | WIRED | Line 32: called in handlePostThread; title from threadTitle state |
| `ForumView.tsx` | ThreadList.tsx | threadListRef.current?.refresh() after post | WIRED | Line 38: imperative refresh triggers re-load without component remount or listener teardown |
| `ThreadList.tsx` | threading.ts | loadThreadsForRoom() on mount and via imperative handle | WIRED | Lines 29, 43: both paths call loadThreadsForRoom |
| `ThreadList.tsx` | forum-store.ts | markThreadUnread() on reply detection | WIRED | Lines 76-77: markThreadUnread called when RoomEvent.Timeline fires for a reply event |
| `ThreadList.tsx` | matrix-js-sdk RoomEvent.Timeline | client.on(RoomEvent.Timeline) | WIRED | Lines 83-87: listener registered on client; removed in cleanup |
| `ThreadView.tsx` | threading.ts | getThreadRootEvent() + getThreadReplies() + sendThreadReply() | WIRED | Lines 34, 35, 103: all three used in correct contexts |
| `ThreadView.tsx` | forum-store.ts | markThreadViewed() on mount | WIRED | Line 44: `useForumStore.getState().markThreadViewed(threadId)` called in load() |
| `ThreadView.tsx` | matrix-js-sdk RoomEvent.Timeline | client.on(RoomEvent.Timeline) for live replies | WIRED | Lines 75-79: listener registered on client; filters for replies to active thread; removed in cleanup |
| `AppLayout.tsx` | ForumView.tsx | roomType === 'forum' conditional render | WIRED | Lines 55-56: `activeRoom?.roomType === 'forum'` renders `<ForumView roomId={activeRoomId} />` |
| `RoomListItem.tsx` | forum-store.ts | clearActiveThread() in onClick wrapper | WIRED | Lines 66-69: clearActiveThread fires before passing control to parent onClick |
| `App.tsx` | forum.css | import at module level | WIRED | Line 16 confirmed |

---

## Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| FORUM-01 | 04-01, 04-02, 04-04, 04-05 | User can view a list of threads with reply count and last activity | SATISFIED | ThreadList renders ThreadSummary[] from loadThreadsForRoom (timeline-based); ThreadListItem shows author, replyLabel, lastActivityTs via formatDistanceToNow; sorted by lastActivityTs desc |
| FORUM-02 | 04-01, 04-03, 04-04, 04-05 | User can click a thread to see OP and all threaded replies | SATISFIED | ThreadView: getThreadRootEvent on mount renders ThreadPost (OP with border-left); getThreadReplies renders flat chronological list via ThreadReply; markThreadViewed clears unread |
| FORUM-03 | 04-01, 04-02, 04-04, 04-05 | User can create a new thread by posting a top-level message | SATISFIED | ForumView: [NEW THREAD] form calls sendNewThread(roomId, body, title); sendNewThread sends m.room.message with no m.relates_to; RoomEvent.Timeline listener fires immediately for new root messages; threadListRef.current?.refresh() ensures immediate visibility |
| FORUM-04 | 04-01, 04-03, 04-04, 04-05 | User can reply using Matrix m.thread relation type | SATISFIED | sendThreadReply uses 4-arg SDK sendEvent(roomId, threadId, 'm.room.message', content) — the 4-arg overload automatically injects m.thread relation; confirmed in threading.ts line 155 |

No orphaned requirements. REQUIREMENTS.md traceability table maps FORUM-01 through FORUM-04 to Phase 4. All four claimed and satisfied.

---

## Architecture Note: 04-05 Rewrite vs. 04-01 Plan Must-Haves

The 04-01 PLAN must_haves listed `getThread` and `ensureThreadEventsLoaded` as required exports from threading.ts. The final implementation:

- `getThread` (returning an SDK Thread object): **removed** — replaced by `getThreadRootEvent()` + `getThreadReplies()` which read from the room live timeline. This is a deliberate improvement: the SDK Thread API only surfaces threads with at least one reply; the timeline approach works for all threads.
- `ensureThreadEventsLoaded`: **retained as a no-op shim** — exported for API compatibility but not imported by any component. The comment documents this: `// No-op: ThreadView reads from room.getLiveTimeline() directly`.

The 04-01 must_haves described the intended design at plan time. The 04-05 rewrite delivered better functionality. FORUM-01 through FORUM-04 are fully satisfied by the new architecture.

---

## Anti-Patterns Found

| File | Line | Pattern | Severity | Notes |
|------|------|---------|----------|-------|
| None | — | — | — | No TODOs, FIXMEs, placeholder returns, or stub implementations found in any forum component |

The three `placeholder=` matches are HTML attribute strings on `<input>` and `<textarea>` elements — not code anti-patterns.

The `ensureThreadEventsLoaded` no-op has an explanatory comment and is documented in SUMMARY — intentional behavior, not a stub.

---

## TypeScript Build Status

`npx tsc --noEmit` — **zero errors** (empty output, confirmed).

All phase commits verified in git log:
- `0f1ea74` feat(04-01): enable threadSupport in Matrix client
- `01aa647` feat(04-01): create forum-store with activeThreadId and thread unread tracking
- `5ff34ce` feat(04-01): create threading.ts with thread helpers and ThreadSummary type
- `c8bdf39` feat(04-02): create forum.css with terminal-style thread list and thread view styles
- `70976cc` feat(04-02): create ThreadListItem, ThreadList, and ForumView components
- `e23f805` feat(04-03): create ThreadPost and ThreadReply display components
- `6fe8905` feat(04-03): create ThreadView with event loading, real-time replies, and reply composer
- `4b7ca3e` feat(04-04): wire AppLayout to route forum rooms to ForumView
- `1357b42` feat(04-04): clear active thread on sidebar room click
- `38676ea` fix(04-05): new threads appear in list after creation
- `4663896` fix(04-05): load threads from room timeline — shows threads with zero replies
- `3f2f2fd` docs(04-05): update summary and state for timeline-based thread loading fix

---

## Human Verification Required

These items require browser interaction with a running dev server and a real Matrix/Conduit instance.

### 1. Forum Room Entry — Thread List View

**Test:** Log in, click a forum room (roomType = 'forum') in the sidebar.
**Expected:** You see a list of thread rows with a `[NEW THREAD]` button in the header — NOT a scrolling chat message stream.
**Why human:** Code routing is verified, but visual output requires browser confirmation.

### 2. Thread Row Metadata Display

**Test:** With threads present, inspect each row.
**Expected:** Each row shows: truncated title (from net.shadownet.thread_title or body first line), `{author} · N replies · X ago` metadata line, green dot for unread threads.
**Why human:** Requires live Matrix data; correct data extraction cannot be confirmed without real timeline events.

### 3. New Thread Creation (FORUM-03) — Zero-Reply Visibility

**Test:** Click `[NEW THREAD]`, enter a title and body (or body only), click `[POST THREAD]`.
**Expected:** Form closes, new thread appears immediately in the list — even before any replies exist. No page refresh needed.
**Why human:** This is the specific scenario fixed in 04-05. Requires real Matrix server round-trip to confirm RoomEvent.Timeline listener fires and immediate visibility works.

### 4. Thread View — OP Visual Distinction (FORUM-02)

**Test:** Click any thread row.
**Expected:** Header shows `[< THREADS]` and thread title. Original post has a green left-border accent clearly distinguishing it from replies below.
**Why human:** Visual CSS rendering confirmation required.

### 5. Reply Composer — Send and Appear (FORUM-04)

**Test:** In thread view, type a reply and press Enter (not Shift+Enter).
**Expected:** Reply is sent (textarea clears, `[SENDING...]` briefly visible), reply appears in the thread view.
**Why human:** Requires real Matrix server interaction and live RoomEvent.Timeline update confirmation.

### 6. Back Navigation — Both Methods

**Test A:** In thread view, click `[< THREADS]`.
**Expected:** Returns to thread list.
**Test B:** While viewing a thread, click the same forum room in the sidebar.
**Expected:** Returns to thread list (not frozen in thread view — the clearActiveThread fix from 04-04).
**Why human:** Interaction flow, especially Test B same-room re-select requires human verification.

### 7. Unread Thread Indicator — Real-Time

**Test:** From another session/user, post a reply to a thread. Then observe the forum room in the primary session.
**Expected:** That thread shows a green dot and bold/glowing title (unread indicator).
**Why human:** Requires a second Matrix session to fire a real RoomEvent.Timeline event; the markThreadUnread path in ThreadList cannot be simulated in static analysis.

---

## Phase Summary

Phase 4 goal "users can organize discussions in threaded forum rooms" is **fully implemented** across 5 execution plans with a final architectural fix:

- **Foundation (04-01):** threadSupport enabled in client, Zustand forum store, threading helper functions
- **Thread List UI (04-02):** ForumView shell, ThreadList with event listeners, ThreadListItem with metadata, forum.css with 30+ terminal-style classes
- **Thread View UI (04-03):** ThreadView orchestrator, ThreadPost (OP with border-left accent), ThreadReply (flat chronological), reply composer
- **App Wiring (04-04):** AppLayout routes by roomType, RoomListItem clears activeThreadId on click, forum.css imported in App.tsx
- **Architecture Fix (04-05):** SDK Thread API replaced with room live timeline — threads with zero replies are now visible; RoomEvent.Timeline replaces ThreadEvent listeners; new helpers getThreadRootEvent and getThreadReplies added

All 4 FORUM requirements have complete implementation chains. TypeScript compiles clean. Human verification is the final gate.

---

_Verified: 2026-02-22_
_Verifier: Claude (gsd-verifier)_
_Re-verification: Yes — previous VERIFICATION.md described pre-04-05 architecture; this report reflects final codebase_
