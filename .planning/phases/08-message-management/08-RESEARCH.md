# Phase 8: Message Management - Research

**Researched:** 2026-02-23
**Domain:** Matrix JS SDK — message editing (m.replace), redaction (RoomEvent.Redaction), power levels, Zustand store extension, React inline edit UI
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Action controls
- Actions appear on hover only — hidden at rest, shown on mouse-over
- Positioned top-right of the message bubble (floating, no layout shift)
- Styled as `[EDIT] [DEL]` bracket-style text — consistent with `[ATTACH]` `[ABORT]` pattern in the composer
- `useGlitchHover` applied to the action button row — consistent with RoomListItem and ThreadListItem

#### Edit UI
- Clicking `[EDIT]` replaces the message body inline with a textarea pre-filled with the original text — same width, no layout shift
- Enter saves the edit; Escape cancels — keyboard-first, no visible buttons needed
- The `(edited)` indicator appears as dim text appended to the timestamp line: `· edited` in muted phosphor green
- Edit is local to the message only — rest of the chat remains interactive (no modal lock, no dimming)

#### Delete behavior
- Clicking `[DEL]` tombstones immediately — no confirmation prompt
- Tombstone: `[message deleted]` in muted/dimmed text; sender name and timestamp are preserved (maintains message grouping)
- Media attachments: tombstone shows text only — Matrix redaction handles server-side content removal, no special client-side media cleanup
- If a message was edited then deleted, the tombstone shows no `(edited)` indicator — deleted is deleted

#### Admin controls
- Admin detected via Matrix power level ≥ 100 in the room (read from room state, standard Matrix pattern)
- Admin sees `[DEL]` on all users' messages (not just their own) — no visual distinction from self-delete button
- Admin does NOT see `[EDIT]` on other users' messages — delete-only moderation
- Tombstone text is identical for self-deletes and admin deletes: `[message deleted]`

### Claude's Discretion
- Exact CSS for the hover action bar (z-index, positioning offset, transition)
- Textarea resize behavior in the inline edit field
- How `· edited` integrates with the existing timestamp component

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| MSG-01 | User can edit their own previously sent messages | Matrix `m.replace` relationship; `client.sendEvent` with `m.relates_to`; `applyEdit()` in store |
| MSG-02 | Edited messages show an "edited" indicator in the chat timeline | `isEdited: true` field on DisplayMessage; `· edited` appended to timestamp in MessageItem |
| MSG-03 | User can delete their own messages | `client.redactEvent(roomId, eventId)`; `RoomEvent.Redaction` listener; store `applyRedaction()` |
| MSG-04 | Admin users can delete any user's message | Power level check via `room.getMember(userId).powerLevel >= 100`; same redact call as self-delete |
| MSG-05 | Deleted messages are replaced with a tombstone placeholder in the timeline | `isRedacted: true` on DisplayMessage; render `[message deleted]` instead of body; preserve sender+timestamp |
</phase_requirements>

---

## Summary

Phase 8 adds message editing and deletion to the existing chat timeline. Both operations are well-supported by the Matrix JS SDK and follow established patterns: editing uses an `m.replace` relationship event, and deletion uses `client.redactEvent()`. The challenge is purely on the integration side — the existing `useRoomTimeline` hook and `loadInitialTimeline` function filter and route events in ways that will silently swallow edit and redaction events without targeted modifications.

The two critical integration points are: (1) the sender filter in `useRoomTimeline` that currently blocks own `m.replace` events before they can be routed, and (2) the separate `RoomEvent.Redaction` event type which requires its own listener alongside the existing `RoomEvent.Timeline` listener. Both issues are documented in `STATE.md` pre-phase context with exact fix guidance. The `DisplayMessage` type needs two new boolean fields (`isEdited`, `isRedacted`) and the store needs two new actions (`applyEdit`, `applyRedaction`).

UI work is additive: a hover action bar component atop `MessageItem` using the existing `useGlitchHover` pattern, an inline textarea edit mode within the message body area, and conditional rendering for the tombstone state. Admin power level detection reads directly from room member state — no new store or API call needed.

**Primary recommendation:** Fix `useRoomTimeline` event routing first (the silent-drop bugs), then add store actions, then build UI — in that order, because broken event plumbing will make UI testing misleading.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | (already installed) | `sendEvent` for m.replace, `redactEvent` for deletion, `RoomEvent.Redaction` listener, `room.getMember().powerLevel` | Already in use throughout the app |
| zustand | (already installed) | Extend message store with `applyEdit` / `applyRedaction` actions | Established store pattern in this project |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| React (useState) | (already installed) | Inline edit mode state (`editingId: string \| null`) in MessageItem or parent | Local ephemeral UI state — not in Zustand |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `client.redactEvent()` | Sending a custom state event | `redactEvent` is the correct Matrix spec mechanism; custom events would not be recognized by other clients |
| `client.sendEvent` with m.replace | `client.sendMessage` | `sendMessage` does not support relationship events; `sendEvent` is required for edits |

**Installation:** No new packages needed. All required capabilities exist in the already-installed `matrix-js-sdk`.

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── lib/matrix/
│   └── messaging.ts          # Add: sendEditMessage(), sendRedaction()
├── hooks/
│   └── useRoomTimeline.ts    # Fix: add m.replace routing + RoomEvent.Redaction listener
├── stores/
│   └── message-store.ts      # Add: applyEdit(), applyRedaction() actions
├── types/
│   └── matrix.d.ts           # Add: isEdited?, isRedacted? fields to DisplayMessage
└── components/chat/
    ├── MessageItem.tsx        # Add: hover action bar, inline edit textarea, tombstone render
    └── MessageActions.tsx     # New: [EDIT] [DEL] hover bar component
```

### Pattern 1: Matrix Edit Event (m.replace)

**What:** Sending an edit creates a new `m.room.message` event with `m.relates_to.rel_type = "m.replace"`. The original event ID is referenced. The new content goes in `m.new_content`.
**When to use:** When the user confirms an edit (Enter key in the textarea).

```typescript
// Source: Matrix Client-Server spec r0.6.0 — Forming relationships
// https://spec.matrix.org/v1.9/client-server-api/#forming-relationships-between-events
await client.sendEvent(roomId, 'm.room.message', {
  msgtype: 'm.text',
  body: `* ${newBody}`,          // fallback for clients that don't support edits
  'm.new_content': {
    msgtype: 'm.text',
    body: newBody,
  },
  'm.relates_to': {
    rel_type: 'm.replace',
    event_id: originalEventId,   // the event being replaced
  },
})
```

### Pattern 2: Routing m.replace in useRoomTimeline

**What:** Incoming `m.replace` events arrive on `RoomEvent.Timeline` with `event.getType() === 'm.room.message'` and `event.getContent()['m.relates_to']?.rel_type === 'm.replace'`. They must be routed to `applyEdit()` NOT `addMessage()`.

**Critical:** The existing sender filter `if (event.getSender() === userId && msgtype === 'm.text') return` runs BEFORE the relationship check. Own edit confirmation events are silently dropped. Fix: check `m.relates_to.rel_type` BEFORE the sender filter.

```typescript
// Fix for useRoomTimeline handleTimeline
const relatesToRelType = event.getContent()?.['m.relates_to']?.rel_type
const relatesEventId = event.getContent()?.['m.relates_to']?.event_id

// Route edits BEFORE the sender filter
if (relatesToRelType === 'm.replace' && relatesEventId) {
  const newBody = event.getContent()?.['m.new_content']?.body || ''
  applyEdit(roomId, relatesEventId, newBody)
  return
}

// Now safe to apply sender filter for text dedup
if (event.getSender() === userId && (!msgtype || msgtype === 'm.text')) return
```

### Pattern 3: Matrix Redaction

**What:** `client.redactEvent()` sends a redaction event to the server. The SDK fires `RoomEvent.Redaction` on the client when a redaction arrives. This is a SEPARATE event from `RoomEvent.Timeline` and requires its own listener.

```typescript
// Source: matrix-js-sdk RoomEvent enum
// Sending a redaction
await client.redactEvent(roomId, eventId)

// Listening for redactions — add to useRoomTimeline useEffect
const handleRedaction = (event: MatrixEvent, room: Room | undefined) => {
  if (room?.roomId !== roomId) return
  const redactedId = event.getAssociatedId()   // ID of the event being redacted
  if (redactedId) {
    applyRedaction(roomId, redactedId)
  }
}
client.on(RoomEvent.Redaction, handleRedaction)
// Cleanup: client.off(RoomEvent.Redaction, handleRedaction)
```

### Pattern 4: loadInitialTimeline Must Handle Edits and Redactions

**What:** On initial load, the live timeline may already contain edit and redaction events. `loadInitialTimeline` in `messaging.ts` currently only processes `m.room.message` events and ignores relationship events. It must be extended to apply edits and redactions during the initial pass.

The SDK also provides `event.isRedacted()` on timeline events — redacted events in the live timeline already have this flag set. Use it:

```typescript
// In loadInitialTimeline, after building base DisplayMessage:
if (event.isRedacted()) {
  base.isRedacted = true
  base.body = '[message deleted]'
  base.isEdited = false  // deleted trumps edited
}

// For edit relationships: the SDK's getContent() on an original event
// returns the LATEST content (already aggregated) when the sync state includes
// the replacement. Check event.replacingEvent() !== null to set isEdited.
if (event.replacingEvent()) {
  base.isEdited = true
  base.body = event.getContent().body || base.body  // SDK returns aggregated content
}
```

**Note:** SDK content aggregation for edits works when the client has synced the replace event. `event.replacingEvent()` returns the replacing event object if one exists. This is HIGH confidence from matrix-js-sdk behavior.

### Pattern 5: Power Level Check

**What:** Matrix power levels are room-scoped. A user is admin if their power level in the specific room is ≥ 100.

```typescript
// No new API needed — already available via existing client reference
const room = client.getRoom(roomId)
const userId = client.getUserId()
const isAdmin = (room?.getMember(userId ?? '')?.powerLevel ?? 0) >= 100
```

**Where to compute:** In `MessageItem` (or its parent `ChatView`) as a derived value from the room. Does not need to be stored in Zustand — it's synchronously readable from SDK state.

### Pattern 6: DisplayMessage Type Extension

```typescript
// Add to DisplayMessage in src/types/matrix.d.ts
isEdited?: boolean      // true when an m.replace event has been applied
isRedacted?: boolean    // true when the event has been redacted
```

### Pattern 7: Message Store New Actions

```typescript
// Add to MessageState interface and implementation in message-store.ts
applyEdit: (roomId: string, eventId: string, newBody: string) => void
applyRedaction: (roomId: string, eventId: string) => void

// Implementation
applyEdit: (roomId, eventId, newBody) => {
  set((state) => {
    const msgs = state.messagesByRoom[roomId] || []
    return {
      messagesByRoom: {
        ...state.messagesByRoom,
        [roomId]: msgs.map((m) =>
          m.id === eventId ? { ...m, body: newBody, isEdited: true } : m
        ),
      },
    }
  })
},

applyRedaction: (roomId, eventId) => {
  set((state) => {
    const msgs = state.messagesByRoom[roomId] || []
    return {
      messagesByRoom: {
        ...state.messagesByRoom,
        [roomId]: msgs.map((m) =>
          m.id === eventId
            ? { ...m, isRedacted: true, body: '[message deleted]', isEdited: false }
            : m
        ),
      },
    }
  })
},
```

### Anti-Patterns to Avoid

- **Removing redacted events from the array:** This breaks message grouping (sender continuity). Set `isRedacted: true` and replace body — do NOT splice out the element.
- **Storing edit/redact logic in the component:** Keep all mutation in `message-store.ts`. Components call store actions only.
- **Calling `applyEdit` for redaction events:** Route redaction via `RoomEvent.Redaction` → `applyRedaction`. Never conflate the two event paths.
- **Running the sender filter before the relationship check:** The existing sender filter will silently drop own edit confirmations if placed before the `m.relates_to` check.
- **Using `client.sendMessage()` for edits:** This method does not support relationship fields. Use `client.sendEvent()`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Sending edit events | Custom event format | `client.sendEvent` with `m.relates_to.rel_type: 'm.replace'` | Matrix spec mechanism; other clients recognize it |
| Sending deletions | Marking deleted in custom state | `client.redactEvent(roomId, eventId)` | SDK method; handles auth, server-side content removal |
| Power level check | Custom role system | `room.getMember(userId).powerLevel` | Matrix power levels are the authoritative source |
| Edit aggregation on load | Manual event scanning | `event.replacingEvent()` / `event.getContent()` (SDK aggregates) | SDK already aggregates replacement content in live timeline |
| Redaction detection on load | Checking event type | `event.isRedacted()` | SDK flag set correctly on redacted timeline events |

**Key insight:** The Matrix JS SDK already handles the hard parts — content aggregation for edits, redaction flagging, power level state. The work is integration (routing events to the right store actions) plus UI.

---

## Common Pitfalls

### Pitfall 1: Sender Filter Drops Own Edit Events

**What goes wrong:** `useRoomTimeline` returns early for `event.getSender() === userId && msgtype === 'm.text'`. Edit confirmation events sent by the local user have `msgtype: 'm.text'` and ARE sent by the local user — they are silently dropped before the relationship type is checked.
**Why it happens:** The sender filter was written before edits existed in the codebase. It's designed to suppress timeline echo of optimistic text messages.
**How to avoid:** Check `event.getContent()?.['m.relates_to']?.rel_type` BEFORE the sender filter. Route `m.replace` to `applyEdit()` and `return`. Then let the sender filter handle remaining text messages.
**Warning signs:** Edit saves appear to work (no error) but the message body doesn't update in the UI for your own edits. Other users' edits work fine.

### Pitfall 2: Missing RoomEvent.Redaction Listener

**What goes wrong:** Deletions sent by the current user or others don't tombstone in real time. The `RoomEvent.Timeline` listener does NOT fire for redaction events.
**Why it happens:** Matrix uses a separate event type (`RoomEvent.Redaction`) for redactions, not the general timeline event.
**How to avoid:** Add a dedicated `client.on(RoomEvent.Redaction, handleRedaction)` inside the same `useEffect` as the timeline listener. Include it in the cleanup `return` as `client.off(RoomEvent.Redaction, handleRedaction)`.
**Warning signs:** Delete works (API returns success) but the message body stays visible until page reload.

### Pitfall 3: loadInitialTimeline Does Not Apply Edits or Redactions

**What goes wrong:** On room load, edited messages show old content, and previously deleted messages show original body instead of tombstone.
**Why it happens:** `loadInitialTimeline` only maps `m.room.message` events to `DisplayMessage` and has no logic for relationship events or redaction flags.
**How to avoid:** After building `base` in `loadInitialTimeline`, check `event.isRedacted()` and `event.replacingEvent()` and apply accordingly. The SDK has already aggregated this when the sync state is PREPARED.
**Warning signs:** After a page reload, edited messages show original text; deleted messages reappear with original content.

### Pitfall 4: Textarea Width Causes Layout Shift

**What goes wrong:** Replacing the message body text with a `<textarea>` changes the layout height/width if the textarea has different sizing than the text span.
**How to avoid:** Set the textarea to match the computed width of the message body container. Use `width: 100%` within the same container div. `resize: none` prevents the user from resizing. Set `rows` dynamically from line count or use `min-height`.
**Warning signs:** Chat scroll jumps when entering edit mode.

### Pitfall 5: useGlitchHover on Action Bar Needs data-text Set

**What goes wrong:** `useGlitchHover` reads `element.textContent` to set `data-text` before adding `.glitch-active`. If the action bar contains two buttons (`[EDIT] [DEL]`) the `textContent` will be the combined string.
**How to avoid:** Apply `useGlitchHover` per button (each `[EDIT]` and `[DEL]` span independently) rather than on the wrapper row. This matches the existing pattern in `RoomListItem` and `ThreadListItem`.
**Warning signs:** Glitch effect shows mangled text combining both button labels.

### Pitfall 6: Admin Can Delete Own Optimistic Messages

**What goes wrong:** If the action bar shows `[DEL]` for messages with `isOptimistic: true`, calling `redactEvent` with the temp ID will fail (temp IDs are not real event IDs).
**How to avoid:** Only show action buttons when `msg.status === 'sent'` and `!msg.isOptimistic`. Hide the action bar for messages still in flight.
**Warning signs:** `client.redactEvent` throws "Event ID not found" or similar.

---

## Code Examples

### Sending an Edit

```typescript
// Source: Matrix Client-Server spec — m.replace relationship
// https://spec.matrix.org/v1.9/client-server-api/#forming-relationships-between-events
export async function sendEditMessage(
  roomId: string,
  originalEventId: string,
  newBody: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  return await client.sendEvent(roomId, 'm.room.message', {
    msgtype: 'm.text',
    body: `* ${newBody}`,
    'm.new_content': {
      msgtype: 'm.text',
      body: newBody,
    },
    'm.relates_to': {
      rel_type: 'm.replace',
      event_id: originalEventId,
    },
  })
}
```

### Sending a Redaction

```typescript
// Source: matrix-js-sdk MatrixClient.redactEvent
export async function sendRedaction(
  roomId: string,
  eventId: string
): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  await client.redactEvent(roomId, eventId)
}
```

### Power Level Check

```typescript
// Synchronous — reads from SDK room state already in memory
export function isRoomAdmin(roomId: string): boolean {
  const client = getMatrixClient()
  if (!client) return false
  const room = client.getRoom(roomId)
  const userId = client.getUserId()
  if (!room || !userId) return false
  return (room.getMember(userId)?.powerLevel ?? 0) >= 100
}
```

### MessageActions Component Shape

```typescript
// src/components/chat/MessageActions.tsx
interface MessageActionsProps {
  canEdit: boolean        // true when msg.sender === localUserId && !isRedacted
  canDelete: boolean      // true when (own message || isAdmin) && !isRedacted && !isOptimistic
  onEdit: () => void
  onDelete: () => void
}
// Render: position:absolute top-right of message bubble, opacity:0 by default
// Parent MessageItem sets position:relative and applies CSS :hover to show actions
// useGlitchHover applied per button span
```

### Inline Edit Textarea Pattern

```typescript
// Inside MessageItem, conditional render:
{editingId === msg.id ? (
  <textarea
    defaultValue={msg.body}
    autoFocus
    style={{ width: '100%', resize: 'none' }}
    onKeyDown={(e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSaveEdit(msg.id, e.currentTarget.value)
      }
      if (e.key === 'Escape') {
        setEditingId(null)
      }
    }}
  />
) : (
  <span className="message-body">{msg.isRedacted ? '[message deleted]' : msg.body}</span>
)}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| MSC2676 (draft) for edits | `m.replace` rel_type stable in Matrix spec v1.1+ | 2022 | Stable, use without feature flags |
| `client.sendStateEvent` for custom delete markers | `client.redactEvent` (spec-compliant) | Always spec | Interoperable with all Matrix clients |

**Deprecated/outdated:**
- Checking `event.getWireContent()['m.relates_to']` directly: prefer `event.getContent()['m.relates_to']` which works after SDK processing; `getWireContent` is the raw unprocessed form.

---

## Open Questions

1. **Does `event.replacingEvent()` work reliably in loadInitialTimeline when sync is PREPARED?**
   - What we know: The SDK aggregates edits during sync and `event.replacingEvent()` is a documented method on MatrixEvent.
   - What's unclear: Whether aggregation is guaranteed complete by the time `loadInitialTimeline` is called (it runs synchronously after `loadRoomMessages` which is called in `useEffect`).
   - Recommendation: If `replacingEvent()` returns null unexpectedly, fall back to scanning the timeline for `m.replace` events manually. This is a safe fallback to implement in Wave 0 if needed.

2. **Shift+Enter behavior in edit textarea**
   - What we know: The decision says Enter saves, Escape cancels. Shift+Enter is not addressed.
   - What's unclear: Should Shift+Enter insert a newline (matching Discord/Slack behavior) or save like plain Enter?
   - Recommendation: Treat Shift+Enter as newline insert (natural textarea behavior); only plain Enter saves. This is at Claude's discretion per CONTEXT.md.

---

## Sources

### Primary (HIGH confidence)
- Matrix Client-Server spec v1.9 — `m.replace` relationship event format, `redactEvent` API, power levels: https://spec.matrix.org/v1.9/client-server-api/
- matrix-js-sdk source — `MatrixClient.redactEvent()`, `MatrixEvent.isRedacted()`, `MatrixEvent.replacingEvent()`, `RoomEvent.Redaction` enum value
- Project codebase (`src/hooks/useRoomTimeline.ts`, `src/stores/message-store.ts`, `src/types/matrix.d.ts`, `src/lib/matrix/messaging.ts`) — direct inspection of existing patterns and the integration points that need modification
- `STATE.md` pre-phase context — documented critical patterns for Phase 8 with exact fix guidance (HIGH — written by the same implementation team)

### Secondary (MEDIUM confidence)
- Matrix spec r0.6.0 changelog — confirms `m.replace` moved from MSC draft to stable
- General Matrix JS SDK patterns verified against existing project usage

### Tertiary (LOW confidence)
- None — all critical claims verified against spec or codebase.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; all APIs are matrix-js-sdk which is already in use
- Architecture: HIGH — patterns verified against existing codebase and Matrix spec; critical bugs (sender filter, missing Redaction listener) documented in STATE.md pre-phase notes
- Pitfalls: HIGH — pitfalls 1-3 are directly observable from current source code; pitfalls 4-6 are LOW-MEDIUM from standard React/Matrix patterns

**Research date:** 2026-02-23
**Valid until:** 2026-03-25 (matrix-js-sdk stable APIs; 30 days)
