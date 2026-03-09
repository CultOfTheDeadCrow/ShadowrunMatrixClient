---
phase: 04-forum-threading
plan: 01
subsystem: forum-threading
tags: [matrix, threading, zustand, store, foundation]
dependency_graph:
  requires: []
  provides: [forum-store, threading-helpers, threadSupport]
  affects: [src/lib/matrix/client.ts, src/stores/forum-store.ts, src/lib/matrix/threading.ts]
tech_stack:
  added: []
  patterns: [zustand-store, matrix-sdk-thread-api, 4-arg-sendEvent]
key_files:
  created:
    - src/stores/forum-store.ts
    - src/lib/matrix/threading.ts
  modified:
    - src/lib/matrix/client.ts
decisions:
  - "4-arg sendEvent(roomId, threadId, eventType, content) for replies — SDK injects m.thread relation automatically"
  - "threadLastViewed Map for timestamp-based unread detection — avoids server receipt reliability issues on Conduit"
  - "markThreadUnread accepts roomId param for future room-scoped unread tracking without breaking API"
  - "buildThreadSummary as private helper — room lookup done once per thread, not per field"
metrics:
  duration: 112
  completed: "2026-02-22"
  tasks: 3
  files: 3
---

# Phase 4 Plan 1: Forum Threading Foundation Summary

**One-liner:** Matrix threadSupport enabled with Zustand forum store (activeThreadId + unread tracking) and threading helper functions (load/send/get).

## What Was Built

Three foundational pieces required by all subsequent forum UI plans:

1. **`src/lib/matrix/client.ts`** — Added `threadSupport: true` to `sdk.createClient()`. This single option enables `client.supportsThreads()` → true, makes `room.fetchRoomThreads()` functional (not a no-op), and ensures `room.getThreads()` returns populated Thread objects.

2. **`src/stores/forum-store.ts`** — Zustand store with the forum navigation and unread state. `activeThreadId` drives the replace-view pattern (null = thread list, string = thread view). `unreadThreadIds` Set tracks threads with new replies. `threadLastViewed` Map stores timestamps for local-first unread detection (avoids relying on thread-level read receipts which may not be reliable on Conduit).

3. **`src/lib/matrix/threading.ts`** — Five exported functions:
   - `loadThreadsForRoom()`: awaits fetchRoomThreads(), maps to ThreadSummary[], sorts by lastActivityTs desc
   - `sendThreadReply()`: 4-arg sendEvent with threadId — SDK auto-injects m.thread relation
   - `sendNewThread()`: 3-arg sendEvent — creates thread root with no relation
   - `getThread()`: synchronous lookup returning Thread | null
   - `ensureThreadEventsLoaded()`: paginates liveTimeline if thread.events is empty (lazy-loading pattern)

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1    | 0f1ea74 | feat(04-01): enable threadSupport in Matrix client |
| 2    | 01aa647 | feat(04-01): create forum-store with activeThreadId and thread unread tracking |
| 3    | 5ff34ce | feat(04-01): create threading.ts with thread helpers and ThreadSummary type |

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check: PASSED

- [x] `src/lib/matrix/client.ts` contains `threadSupport: true` — FOUND
- [x] `src/stores/forum-store.ts` exports `useForumStore` — FOUND
- [x] `src/lib/matrix/threading.ts` exports `ThreadSummary`, `loadThreadsForRoom`, `sendThreadReply`, `sendNewThread`, `getThread`, `ensureThreadEventsLoaded` — FOUND
- [x] `npx tsc --noEmit` — zero errors
- [x] `npm run build` — passes (2.23s)
- [x] Commits 0f1ea74, 01aa647, 5ff34ce — FOUND
