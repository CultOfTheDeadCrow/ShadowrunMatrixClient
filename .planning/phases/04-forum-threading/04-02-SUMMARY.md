---
phase: 04-forum-threading
plan: 02
subsystem: ui
tags: [react, matrix-sdk, zustand, date-fns, css, forum, threading]

dependency_graph:
  requires:
    - phase: 04-01
      provides: forum-store with activeThreadId/unreadThreadIds, threading.ts with loadThreadsForRoom/sendNewThread/ThreadSummary
  provides:
    - ForumView component (thread list / thread view switcher + new thread form)
    - ThreadList component with real-time ThreadEvent listeners
    - ThreadListItem component with metadata and unread indicator
    - forum.css with all thread list, thread view, new thread form styles
  affects:
    - 04-03 (ThreadView will replace ForumView placeholder)
    - 04-04 (App.tsx wires forum.css import and renders ForumView for forum rooms)

tech-stack:
  added: []
  patterns:
    - key-increment refresh pattern for ThreadList after new thread post
    - ThreadEvent.New + ThreadEvent.NewReply listeners with room.on/room.off cleanup
    - Zustand store selector per field to avoid unnecessary re-renders

key-files:
  created:
    - src/styles/forum.css
    - src/components/forum/ForumView.tsx
    - src/components/forum/ThreadList.tsx
    - src/components/forum/ThreadListItem.tsx
  modified: []

key-decisions:
  - "key-increment pattern on ThreadList to force refresh after sendNewThread — simpler than imperative callback threading"
  - "ThreadList renders forum-header internally (not in ForumView) so loading state also shows the header shell"
  - "forum.css not imported in App.tsx this plan — deferred to Plan 04 per plan spec"

patterns-established:
  - "Thread item layout: unread dot (flex-shrink:0) + flex column (title + meta row)"
  - "Unread glow: text-shadow on .thread-title inside .thread-list-item--unread (not on root element)"

requirements-completed: [FORUM-01]

duration: 2min
completed: "2026-02-22"
---

# Phase 4 Plan 2: Thread List UI Summary

**Terminal-style forum thread list with ForumView shell, real-time ThreadEvent listeners, and full metadata display using date-fns relative timestamps.**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-22T10:07:16Z
- **Completed:** 2026-02-22T10:09:00Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- Created `forum.css` with 42 CSS classes covering all thread list, thread view, new thread form, and header styles — phosphor green on near-black, consistent with chat.css and presence.css
- Built `ThreadListItem` rendering title (truncated with ellipsis), metadata row (author · replies · relative time via date-fns), and unread dot indicator
- Built `ThreadList` that loads threads on mount via `loadThreadsForRoom()`, listens to `ThreadEvent.New` and `ThreadEvent.NewReply` for real-time updates, marks threads unread in forum store on new replies
- Built `ForumView` that switches between ThreadList and ThreadView placeholder based on `activeThreadId`, inline new-thread form calls `sendNewThread()` and refreshes list on success

## Task Commits

1. **Task 1: Create forum.css** - `c8bdf39` (feat)
2. **Task 2: Create ThreadListItem, ThreadList, ForumView** - `70976cc` (feat)

## Files Created/Modified

- `src/styles/forum.css` — 42 classes: forum layout, thread list, thread item, unread indicator, thread view, new thread form; terminal aesthetic
- `src/components/forum/ThreadListItem.tsx` — Single thread row with unread dot, truncated title, metadata with date-fns relative time
- `src/components/forum/ThreadList.tsx` — Thread list with mount load, ThreadEvent.New/NewReply listeners, useForumStore unread tracking
- `src/components/forum/ForumView.tsx` — Top-level forum switcher, new-thread inline form with sendNewThread, key-increment refresh

## Decisions Made

- Key-increment pattern to force ThreadList remount after new thread post — simpler than passing an imperative refresh callback through ForumView to ThreadList
- ThreadList renders the forum header internally so the loading state also shows the header structure
- forum.css import in App.tsx deferred to Plan 04 per plan specification

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- ForumView, ThreadList, ThreadListItem are complete and TypeScript-clean
- ThreadView placeholder in ForumView ready to be replaced by Plan 03's ThreadView component
- forum.css has all thread view classes pre-written (thread-original-post, thread-replies, thread-composer, thread-reply, etc.) — Plan 03 can use them immediately
- Plan 04 needs to import forum.css in App.tsx and wire ForumView into the room routing logic

---
*Phase: 04-forum-threading*
*Completed: 2026-02-22*

## Self-Check: PASSED

- [x] `src/styles/forum.css` — FOUND (42 classes)
- [x] `src/components/forum/ForumView.tsx` — FOUND
- [x] `src/components/forum/ThreadList.tsx` — FOUND
- [x] `src/components/forum/ThreadListItem.tsx` — FOUND
- [x] `npx tsc --noEmit` — zero errors
- [x] `npm run build` — passes (2.20s)
- [x] Commit c8bdf39 — FOUND
- [x] Commit 70976cc — FOUND
