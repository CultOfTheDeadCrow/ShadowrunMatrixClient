# Phase 8: Message Management - Context

**Gathered:** 2026-02-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can edit their own sent messages in-place and delete their own messages. Admins (Matrix power level ≥ 100) can delete any user's message. The timeline reflects edits with an `(edited)` marker and deletions with a `[message deleted]` tombstone. Editing others' messages is out of scope even for admins.

</domain>

<decisions>
## Implementation Decisions

### Action controls
- Actions appear on hover only — hidden at rest, shown on mouse-over
- Positioned top-right of the message bubble (floating, no layout shift)
- Styled as `[EDIT] [DEL]` bracket-style text — consistent with `[ATTACH]` `[ABORT]` pattern in the composer
- `useGlitchHover` applied to the action button row — consistent with RoomListItem and ThreadListItem

### Edit UI
- Clicking `[EDIT]` replaces the message body inline with a textarea pre-filled with the original text — same width, no layout shift
- Enter saves the edit; Escape cancels — keyboard-first, no visible buttons needed
- The `(edited)` indicator appears as dim text appended to the timestamp line: `· edited` in muted phosphor green
- Edit is local to the message only — rest of the chat remains interactive (no modal lock, no dimming)

### Delete behavior
- Clicking `[DEL]` tombstones immediately — no confirmation prompt
- Tombstone: `[message deleted]` in muted/dimmed text; sender name and timestamp are preserved (maintains message grouping)
- Media attachments: tombstone shows text only — Matrix redaction handles server-side content removal, no special client-side media cleanup
- If a message was edited then deleted, the tombstone shows no `(edited)` indicator — deleted is deleted

### Admin controls
- Admin detected via Matrix power level ≥ 100 in the room (read from room state, standard Matrix pattern)
- Admin sees `[DEL]` on all users' messages (not just their own) — no visual distinction from self-delete button
- Admin does NOT see `[EDIT]` on other users' messages — delete-only moderation
- Tombstone text is identical for self-deletes and admin deletes: `[message deleted]`

### Claude's Discretion
- Exact CSS for the hover action bar (z-index, positioning offset, transition)
- Textarea resize behavior in the inline edit field
- How `· edited` integrates with the existing timestamp component

</decisions>

<specifics>
## Specific Ideas

- The bracket style `[EDIT] [DEL]` must match the existing terminal aesthetic exactly — same font, same phosphor green as other bracket controls in the app
- Power level check should be per-room (not global) since Matrix power levels are room-scoped

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 08-message-management*
*Context gathered: 2026-02-23*
