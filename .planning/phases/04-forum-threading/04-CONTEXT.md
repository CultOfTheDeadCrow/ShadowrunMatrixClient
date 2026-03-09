# Phase 4: Forum Threading - Context

**Gathered:** 2026-02-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Forum rooms become threaded discussion spaces — each top-level message is a thread with its own flat reply chain. Users can view the thread list, open individual threads, create new threads, and reply. Text chat and voice rooms are unaffected. Search, filtering, reactions, and bookmarking are out of scope.

</domain>

<decisions>
## Implementation Decisions

### Thread list layout
- Title only — no content preview snippet (MVP)
- Metadata row per thread: original poster · reply count · last activity time (e.g. "shadowrunner · 12 replies · 2h ago")
- Unread threads visually marked — same approach as room unread dot (glow or bold title for threads with new replies since last read)
- Thread ordering: Claude's discretion (latest activity first is the most intuitive default)

### Thread navigation
- Clicking a thread opens it: Claude's discretion — replace-view (thread list disappears, thread fills chat area) preferred if it fits cleanly with existing layout
- Back navigation: BOTH a header back button (e.g. `‹ THREADS`) AND clicking the forum room in the sidebar both return to the thread list

### Thread creation
- Thread title is optional — user can add a subject line, but if omitted the first line of the message acts as the thread title in the list
- Initiation method: Claude's discretion — either a `[NEW THREAD]` button in the thread list header or a transformed composer are both acceptable

### Reply experience
- Flat replies only — original post at top, replies below in chronological order (no nesting)
- Original post is visually distinct from replies — larger treatment or styled differently to make it clearly the thread subject
- Reply composer: Claude's discretion — labeling it differently (e.g. placeholder "Reply to thread...") is acceptable if it reduces confusion

### Claude's Discretion
- Thread ordering algorithm (latest activity first is the obvious default)
- Thread navigation pattern (replace-view vs side pane — replace-view preferred)
- New thread initiation (button in header vs composer transformation)
- Reply composer label/style

</decisions>

<specifics>
## Specific Ideas

- The forum room should feel clearly different from a text chat room on entry — the thread list is the "landing view", not a message stream
- Cyberpunk aesthetic: thread list items should fit the terminal style (monospace, phosphor green, similar density to the room list sidebar)
- For the unread indicator on threads, consistency with the existing room unread dot is more important than novelty

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 04-forum-threading*
*Context gathered: 2026-02-22*
