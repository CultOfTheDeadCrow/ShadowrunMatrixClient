# Pitfalls Research

**Domain:** Matrix media, message editing/deletion, user profiles, Synapse Admin API — additions to existing matrix-js-sdk client
**Researched:** 2026-02-23
**Confidence:** MEDIUM-HIGH (authenticated media change verified via official Matrix blog; SDK patterns from matrix-js-sdk docs and GitHub issues; Synapse Admin API from official docs; Zustand pitfalls from codebase analysis + known patterns)

---

## Critical Pitfalls

### Pitfall 1: Authenticated Media — mxcUrlToHttp() Produces Broken URLs on Synapse 1.146+

**What goes wrong:**
Any code that renders MXC URIs as `<img src>` or `<a href>` by calling `client.mxcUrlToHttp()` without the `useAuthentication: true` flag will produce unauthenticated download URLs (old `/_matrix/media/v3/download/` endpoints). Synapse 1.146+ (released January 2026) returns 404 for these old unauthenticated endpoints. Avatar images in profiles, inline images in messages, and file attachment download links will silently break.

**Why it happens:**
Matrix v1.11 (June 2024) introduced authenticated media via MSC3916. Synapse 1.139 enabled it by default in September 2024; Synapse 1.146 enforces it with the old endpoints returning 404. The `mxcUrlToHttp()` function has a `useAuthentication` parameter added to support this, but the default is `false` for backward compatibility. Developers using the old call signature without the parameter get broken URLs on enforcing servers.

**How to avoid:**
Always pass `useAuthentication: true` when calling `mxcUrlToHttp()`. For inline images rendered in React, media cannot be used as a plain `src` URL — the fetch must go through an authenticated proxy or the SDK's blob URL mechanism. The cleanest approach is a small utility function:

```typescript
// In lib/matrix/media.ts
export function getMxcUrl(
  client: MatrixClient,
  mxcUri: string,
  width?: number,
  height?: number
): string | null {
  return client.mxcUrlToHttp(
    mxcUri,
    width,
    height,
    'scale',
    false,
    false,
    true  // useAuthentication — required for Synapse 1.146+
  )
}
```

For `<img>` tags, wrap in a component that generates blob URLs via an authenticated fetch if the homeserver requires it. The matrix-js-sdk docs warn that in future versions `useAuthentication: true` will become mandatory.

**Warning signs:**
- Avatar images fail to load (broken image icons in member panel and profiles)
- Inline images in chat appear as broken image icons
- Browser network tab shows 404 on `/_matrix/media/v3/download/` requests
- Works locally but fails after Synapse upgrade

**Phase to address:**
Media upload phase — set the authenticated URL pattern before the first MXC URI is rendered.

---

### Pitfall 2: uploadContent() Return Value Has Changed — Wrong Property Extracts Empty String

**What goes wrong:**
Code that reads `result.content_uri` from `client.uploadContent()` gets `undefined` in recent matrix-js-sdk versions (v21+). The upload succeeds but the extracted MXC URI is empty, so the message event is sent with `url: ""`. The message appears to send but no image/file is visible.

**Why it happens:**
The SDK went through a breaking change in v21 that restructured the upload response. The current return type is `{ content_uri: string }` matching the Matrix spec's `/_matrix/media/v3/upload` response body. However, some older documentation and tutorials reference a `uri` property on a different wrapper object. The breakage is invisible if TypeScript types are ignored — no error thrown, just undefined assigned silently.

**How to avoid:**
Always use `const { content_uri } = await client.uploadContent(file, opts)` and validate that `content_uri` is a non-empty string starting with `mxc://` before constructing the message event. Add a guard:

```typescript
const { content_uri } = await client.uploadContent(blob, {
  type: mimeType,
  name: fileName,
})
if (!content_uri || !content_uri.startsWith('mxc://')) {
  throw new Error(`Upload returned invalid MXC URI: ${content_uri}`)
}
```

**Warning signs:**
- Images sent without error but no image renders in chat
- Message event arrives with `url: ""` or `url: undefined`
- Upload to server succeeds (200 response) but rendered message is broken

**Phase to address:**
Media upload phase — validate URI immediately after upload before any event construction.

---

### Pitfall 3: m.image Events Missing Required `info` Fields Break Inline Display

**What goes wrong:**
Sending an `m.image` event with only `body`, `msgtype`, and `url` fields (the bare minimum) causes the image to not render inline in clients that check for the `info` object. More critically for this codebase: without `info.w` and `info.h` (width/height), a custom inline renderer cannot reserve layout space, causing layout shift when images load.

**Why it happens:**
The `ImageInfo` type in matrix-js-sdk marks all `info` subfields as optional. Developers testing uploads see the event accepted and assume it is correct. They miss that the `info.mimetype`, `info.size`, `info.w`, and `info.h` fields are strongly expected by well-behaved clients. Without them, Element and other clients may not render the image inline at all.

**How to avoid:**
Always read image dimensions from the File/Blob before uploading and populate the full `info` object:

```typescript
async function getImageInfo(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      resolve({ w: img.naturalWidth, h: img.naturalHeight })
      URL.revokeObjectURL(url)
    }
    img.src = url
  })
}

// In the message event content:
content: {
  msgtype: 'm.image',
  body: file.name,
  url: content_uri,
  info: {
    mimetype: file.type,
    size: file.size,
    w: dims.w,
    h: dims.h,
  }
}
```

For files (non-images), use `msgtype: 'm.file'` with `info.mimetype` and `info.size` at minimum.

**Warning signs:**
- Images send without error but render as download links instead of inline
- No `info` key in the event content when inspecting Matrix Dev Tools
- Layout jumps when images load due to unknown dimensions

**Phase to address:**
Media upload phase — populate info fields as part of the upload flow, not as an afterthought.

---

### Pitfall 4: Edited Messages Not Reflected in the Zustand Message Store

**What goes wrong:**
The existing `useRoomTimeline` hook only handles `RoomEvent.Timeline` events for new `m.room.message` events. When another user edits a message (sends an `m.replace` relation), the edit arrives via `RoomEvent.Timeline` but the existing handler's filter `if (event.getType() !== 'm.room.message') return` passes the edit event through, but the event `body` contains the fallback `"* edited text"` string — not the new content. The Zustand `messagesByRoom` store holds the original unedited message, no update ever fires, and the edit is invisible.

**Why it happens:**
The `m.replace` edit mechanism sends a *new event* with `m.relates_to.rel_type === "m.replace"`. It is typed as `m.room.message`. The edit body deliberately includes `"* [edited text]"` for backward-compat clients. The actual new content lives in `m.new_content`. The existing handler reads `event.getContent().body` which returns the backward-compat fallback, then the deduplication check (`sentEventIds.has(msg.id)`) silently drops the replace event because it is not in sentEventIds, so the original message never updates.

**How to avoid:**
In `useRoomTimeline`, detect `m.replace` relations and update the existing message in the store rather than adding a new one:

```typescript
const relatesTo = event.getContent()['m.relates_to']
if (relatesTo?.rel_type === 'm.replace') {
  const targetId = relatesTo.event_id
  const newContent = event.getContent()['m.new_content']
  if (targetId && newContent) {
    // Update existing message in store, do not add new entry
    updateMessage(roomId, targetId, {
      body: newContent.body || '',
      formattedBody: newContent.formatted_body,
      isEdited: true,
    })
    return
  }
}
```

The `message-store.ts` needs an `updateMessage` action. The `DisplayMessage` type needs an `isEdited?: boolean` field for showing the "(edited)" indicator.

**Warning signs:**
- Users see no change after another user edits a message
- Or worse: the backward-compat `"* edited text"` appears as a new message in the timeline
- `sentEventIds` deduplication silently consuming replace events without updating

**Phase to address:**
Message editing phase — this must be solved before any editing UI is shipped.

---

### Pitfall 5: Own Message Edits Never Update the Store — Sender Filter Skips Them

**What goes wrong:**
The existing `useRoomTimeline` hook has an explicit guard: `if (event.getSender() === userId) return`. This correctly suppresses the echo of new messages (already shown optimistically), but it also silently drops incoming `m.replace` events sent by the local user. When a user edits their own message, the replace event arrives from the server, is immediately skipped by this guard, and the message in the store remains showing the original body.

**Why it happens:**
The `if (event.getSender() === userId) return` guard was written specifically for text messages to suppress echo of optimistic messages. It is the correct behavior for `m.room.message` events without `m.relates_to`. But it is too broad — it applies to ALL events from the local user, including edits and redactions. The code makes no distinction between "new message echo" and "relation event from own user."

**How to avoid:**
Before the sender filter, check whether the event is a relation event (edit or redaction). Allow relation events from the local user through to the store update path, even though new message events from the local user should still be suppressed:

```typescript
const relatesTo = event.getContent()['m.relates_to']
const isRelationEvent = relatesTo?.rel_type === 'm.replace' || relatesTo?.rel_type === 'm.annotation'

// Only suppress own NEW messages (not relations/edits/redactions)
if (!isRelationEvent && event.getSender() === userId) return
```

This ensures the edit update path runs for own edits while preserving the echo suppression for own new messages.

**Warning signs:**
- User edits their own message but the chat still shows the original text
- Works correctly for OTHER users' edits, but not your own
- No JavaScript error — silent failure

**Phase to address:**
Message editing phase — must be fixed alongside Pitfall 4.

---

### Pitfall 6: loadInitialTimeline Renders m.replace Events as Standalone Messages on Page Load

**What goes wrong:**
The current `loadInitialTimeline` in `messaging.ts` filters all events where `event.getType() === 'm.room.message'` and maps them to `DisplayMessage`. Since `m.replace` edit events have type `m.room.message`, they pass this filter. On room load, every edit that happened before the current session appears as a separate message in the timeline — usually starting with `"* "` (the backward-compat prefix). A room with heavy editing will show dozens of orphaned `"* edited text"` messages.

**Why it happens:**
`loadInitialTimeline` was written to handle text messages only. The `m.room.message` type filter is correct for text messages, but it does not discriminate between original messages and replacement events. The `m.relates_to` field in the event content identifies replacements, but `loadInitialTimeline` currently reads only `body` and `formatted_body` from the content.

A secondary related issue: Synapse *does* return events with server-side aggregation applied when fetching `/messages`, meaning the *original* event content may already reflect the latest edit when loading from paginated history. However, the live timeline (in-memory, from `/sync`) may contain the original events plus separate `m.replace` events. This inconsistency means history loads may look correct while live session behavior shows duplicates.

**How to avoid:**
In `loadInitialTimeline`, skip any `m.room.message` event that has `m.relates_to.rel_type === 'm.replace'`:

```typescript
const messages: DisplayMessage[] = events
  .filter((event) => {
    if (event.getType() !== 'm.room.message') return false
    // Skip replacement events — they are handled by the aggregation mechanism
    const relatesTo = event.getContent()['m.relates_to']
    if (relatesTo?.rel_type === 'm.replace') return false
    return true
  })
  .map((event) => {
    // Also check for server-aggregated edits: event.getContent() on an
    // aggregated event returns the latest content; event.getOriginalContent()
    // returns the original. Use getContent() to show the current state.
    ...
  })
```

**Warning signs:**
- Chat timeline shows messages starting with `"* "` on room load
- More orphan messages than actual senders in a room
- Edit-heavy channels look cluttered on first load

**Phase to address:**
Message editing phase — fix `loadInitialTimeline` before shipping editing, not after.

---

### Pitfall 7: Redacted Messages Not Removed from the Zustand Store

**What goes wrong:**
When a message is redacted (deleted), the SDK fires `RoomEvent.Redaction`. The existing codebase has no handler for this event. The redacted message remains visible in `messagesByRoom` with its full content. Users see deleted messages that should be gone.

**Why it happens:**
`RoomEvent.Redaction` is a separate event from `RoomEvent.Timeline`. The existing `useRoomTimeline` hook only subscribes to `RoomEvent.Timeline`. The SDK internally marks the event as redacted and empties its content, but the Zustand store holds a snapshot of the original `DisplayMessage` object that was created when the message first arrived — it is never updated.

There is a secondary issue: `Room.redaction` (the older event name) "only fires if the redaction applied to an event the js-sdk has loaded." For paginated history, events loaded via scrollback may not trigger the redaction listener. (MEDIUM confidence — confirmed in SDK GitHub issue #655.)

**How to avoid:**
Subscribe to `RoomEvent.Redaction` in `useRoomTimeline` and dispatch a store action to remove or redact the message:

```typescript
const handleRedaction = (event: MatrixEvent, room: Room | undefined) => {
  if (room?.roomId !== roomId) return
  const redactedId = event.getAssociatedId()
  if (redactedId) {
    redactMessage(roomId, redactedId) // new store action
  }
}
client.on(RoomEvent.Redaction, handleRedaction)
// Cleanup:
return () => {
  client.off(RoomEvent.Timeline, handleTimeline)
  client.off(RoomEvent.Redaction, handleRedaction)
}
```

The store action should replace the message body with a tombstone: `{ ...msg, body: '[message deleted]', isRedacted: true }` rather than removing it from the array, so message grouping and timestamps do not shift.

**Warning signs:**
- Deleted messages remain visible after redaction
- Redacted event still shows original content in chat
- No `[message deleted]` indicator where the message was

**Phase to address:**
Message deletion phase — handle before the delete button is wired up.

---

### Pitfall 8: MessageList Grouping Breaks When First Message in a Group Is Deleted

**What goes wrong:**
The `MessageList.tsx` grouping algorithm assigns `showSender={index === 0}` in `MessageGroup`. If the first message in a group (the one that shows the sender name and timestamp) is marked as a tombstone (`isRedacted: true`), the tombstone renders with the sender header, but subsequent messages in the group keep their `showSender: false` state. The group visually loses context — later messages appear without attribution unless the group is restarted.

The reverse also occurs: if a tombstone is placed in the *middle* of a group, the group logic uses the original (now deleted) message's sender for grouping, potentially misattributing follow-up messages visually.

**Why it happens:**
The grouping algorithm in `MessageList` groups by sender + 5-minute time window and renders the group as a list. The `showSender` flag is purely positional (index 0). Redacted messages change their visual appearance but remain in the array with the same sender and timestamp, so the grouping logic is unaffected. Visually, however, a tombstone with `[message deleted]` as the leading item followed by real content looks wrong.

**How to avoid:**
When rendering tombstones, break the group at any redacted message that is the first item, OR treat tombstone messages as their own single-item groups:

```typescript
// In MessageList grouping logic: break group on redaction
const needsNewGroup =
  msg.sender !== currentSender ||
  timeGap > 5 * 60 * 1000 ||
  msg.isRedacted  // tombstones break groups
```

Alternatively, filter tombstones from the visible message list entirely if the UX preference is silent deletion. The tombstone approach (`[message deleted]`) is generally preferred for trust/context reasons in a small group.

**Warning signs:**
- Messages after a deleted first-in-group appear with no sender header
- `[message deleted]` appears as the sender-bearing first item in a group followed by real content from the same user
- Confusing visual context in high-edit or moderated channels

**Phase to address:**
Message deletion phase — address alongside the tombstone implementation.

---

### Pitfall 9: Global Unread Listener Marks Edit Events as Unread in Other Rooms

**What goes wrong:**
The `ChatView.tsx` global unread listener fires on `RoomEvent.Timeline` and marks a room unread whenever any `m.room.message` event arrives in a non-active room. Since `m.replace` events are typed as `m.room.message`, every edit in a non-active room triggers an unread indicator. The user opens the room and sees no new content — just existing messages with updated bodies. Confusing and creates phantom unread state.

**Why it happens:**
The global handler in `ChatView` was written before editing support existed. It correctly filters `event.getType() !== 'm.room.message'` but does not filter for `m.relates_to.rel_type`. The distinction between "new content" and "edit to existing content" requires checking the `m.relates_to` field.

**How to avoid:**
In the global unread listener, skip events that are relation events:

```typescript
const handleGlobalTimeline = (event, room, toStartOfTimeline) => {
  if (toStartOfTimeline) return
  if (event.getType() !== 'm.room.message') return
  // Skip relation events (edits, reactions) — not new messages
  const relatesTo = event.getContent()['m.relates_to']
  if (relatesTo?.rel_type === 'm.replace') return
  // ... rest of unread logic
}
```

**Warning signs:**
- Room shows unread indicator after a user edits an existing message
- Opening the room clears the indicator but no new message is visible
- Users report phantom unread notifications

**Phase to address:**
Message editing phase — fix global unread listener when m.replace events are introduced.

---

### Pitfall 10: Synapse Admin API Returns 403 Because Regular Access Token Lacks `admin` Flag

**What goes wrong:**
The Synapse Admin API (`/_synapse/admin/v2/*`) requires the access token used in `Authorization: Bearer <token>` to belong to a user with `admin = true` in the Synapse database. Using the logged-in user's regular access token (from `useAuthStore` — the same token used for Matrix client operations) results in `403 M_FORBIDDEN` for all Admin API calls, even if the user is a room admin or power level 100 in a room.

**Why it happens:**
Matrix room power levels and Synapse server admin status are completely separate concepts. Being power level 100 in a room does not grant Synapse admin privileges. Server admin must be set via the Synapse database (`UPDATE users SET admin = 1 WHERE name = '@admin:server'`) or via `register_new_matrix_user --admin`. The Admin API has no fallback — there is no API to check if the current user is a server admin from the client side before attempting calls.

A known additional issue: admin status changes to an existing user may not take effect until Synapse restarts (confirmed in Synapse GitHub issue #18783 — MEDIUM confidence).

**How to avoid:**
1. Verify the server admin's access token separately before building the admin dashboard UI
2. Check admin status by calling `GET /_synapse/admin/v1/users/{userId}` — if it returns 403, the token lacks admin. Show a clear error in the admin dashboard route
3. Store the admin credential check result in a dedicated Zustand store slice (not reuse auth-store) to avoid conflating regular auth with admin capability
4. Never expose admin credentials in client-side state accessible to non-admin components

```typescript
export async function checkIsServerAdmin(accessToken: string, homeserverUrl: string): Promise<boolean> {
  const resp = await fetch(
    `${homeserverUrl}/_synapse/admin/v1/server_version`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  return resp.ok // 200 = admin, 403 = not admin
}
```

**Warning signs:**
- All Admin API requests return 403 immediately
- User has power level 100 in rooms but admin calls fail
- Admin dashboard loads but every action silently fails

**Phase to address:**
Admin API phase — verify admin status check at the start of the phase, before any room/user management UI is built.

---

### Pitfall 11: Synapse Admin API Room Deletion Is Asynchronous — v1 Returns `delete_id`

**What goes wrong:**
Calling `POST /_synapse/admin/v1/rooms/{roomId}/delete` returns HTTP 200 with a `delete_id` immediately — before the room is actually deleted. Code that re-fetches the room list immediately after the delete call will still see the room. UI that shows "Room deleted successfully" and then re-renders the room list will appear broken.

**Why it happens:**
The room delete endpoint fires deletion in the background and returns a status ID. Developers expecting synchronous REST semantics treat the 200 response as "done." The delete status must be polled separately.

**How to avoid:**
After calling delete, poll `GET /_synapse/admin/v1/rooms/delete_status/{delete_id}` until `status === "complete"` before refreshing the room list. Add a "deletion in progress" indicator in the UI. Alternatively, optimistically remove the room from the admin dashboard list on delete click and reconcile on next full refresh.

The `block: true` parameter should be used with caution — it prevents any user (including server admins) from re-joining or recreating the room. For this project (RPG group with pre-provisioned rooms), deleting without `block` is usually correct.

**Warning signs:**
- Room still appears in admin list immediately after deletion
- Admin UI shows "success" but room is still visible to users
- Confusion about whether the delete actually ran

**Phase to address:**
Admin API phase — implement poll-based status check as part of room deletion flow.

---

### Pitfall 12: Profile Changes (displayName, avatarUrl) Not Reflected in Existing Zustand Stores

**What goes wrong:**
`client.setDisplayName()` and `client.setAvatarUrl()` update the profile on the server, but the in-memory state used for rendering senderName in existing messages is not automatically updated. Messages already in `messagesByRoom` still show the old display name. The member panel (which reads from `RoomMember.name`) may or may not update depending on whether a `RoomMemberEvent.Name` event arrives via sync.

**Why it happens:**
The existing `message-store.ts` snapshots `senderName` at message ingestion time (`member?.name || sender`). It is a string stored in the `DisplayMessage` object — not a live reference to the Matrix user object. The Zustand store has no mechanism to retroactively update senderName across all messages when a user's profile changes.

This is acceptable for other users' names (expensive to re-scan all messages). For the local user's own messages, it can cause a confusing display where the user changes their handle but old messages still show the previous one.

**How to avoid:**
1. For the member panel: listen for `RoomMemberEvent.Name` and `RoomMemberEvent.Avatar` events and force a re-render of the member panel. These events fire when the server sends back the profile state event after a `setDisplayName` / `setAvatarUrl` call.
2. For own messages in the timeline: do not attempt a retroactive store update. Instead, in `MessageItem`, resolve the display name live from the Matrix client for the current user rather than from the stored `senderName`:

```typescript
// In MessageItem, for own messages:
const ownUserId = getMatrixClient()?.getUserId()
const resolvedName = message.sender === ownUserId
  ? (getMatrixClient()?.getUser(ownUserId)?.displayName || message.senderName)
  : message.senderName
```

3. After `setDisplayName()` resolves, optimistically update `presence-store` if it stores the local user's name.

**Warning signs:**
- User changes display name in profile, but their old messages still show the old name
- Member panel shows old avatar immediately after avatar upload

**Phase to address:**
Runner Dossier (profile) phase — handle during profile edit implementation.

---

### Pitfall 13: Account Data Namespace Collision Corrupts Existing SDK State

**What goes wrong:**
Using `client.setAccountData('m.some.type', data)` with a well-known namespace (e.g., `m.direct`, `m.push_rules`, `m.ignored_user_list`) corrupts the SDK's internal state, which reads these same namespaces. The application may stop tracking direct messages, or push rules may behave strangely.

**Why it happens:**
Matrix account data is a flat key-value store shared between the application and the SDK. The SDK's internal sync processing reads and writes specific namespaces. Writing to them from application code overrides the SDK's data silently — no warning, no error. The Shadowrun runner dossier (handle, role, bio) needs a custom namespace.

**How to avoid:**
Use a project-specific namespace prefix for ALL custom account data. The project already uses `net.shadowrun.*` for state events — use the same pattern for account data:

```typescript
// WRONG — risks overwriting SDK internals
client.setAccountData('profile', { handle: 'Ghost' })

// CORRECT — namespaced to the project
client.setAccountData('net.shadowrun.runner_dossier', {
  handle: 'Ghost',
  role: 'Decker',
  bio: 'Former Aztechnology...',
})
```

Retrieve on login/sync start:
```typescript
const dossier = client.getAccountData('net.shadowrun.runner_dossier')?.getContent() ?? {}
```

Account data is synced back to the client on the next `/sync` response — it is not available instantly after `setAccountData` returns. Read it from the event store after sync, not immediately after the set call.

**Warning signs:**
- Direct message room grouping disappears after writing account data
- Push rules reset or stop firing after profile save
- Custom dossier data not available after page reload (read too early, before sync delivers it)

**Phase to address:**
Runner Dossier phase — establish namespace conventions before any account data write.

---

### Pitfall 14: Admin API CORS — Browser Fetch Blocked for `/_synapse/admin/` on Some Proxy Configs

**What goes wrong:**
The Synapse Admin API endpoints are accessible from server-side tools by default, but browser-based clients making direct `fetch()` calls to `/_synapse/admin/` may receive CORS errors if the Synapse reverse proxy (nginx/caddy) doesn't include `Access-Control-Allow-Origin` for the `/_synapse/admin/` path. This is separate from the Matrix client API path (`/_matrix/`) which Synapse configures CORS for automatically.

**Why it happens:**
Synapse's built-in CORS handling covers `/_matrix/*` routes but not necessarily `/_synapse/*` routes. A reverse proxy that adds CORS headers only for `/_matrix/*` (common in tutorials) leaves `/_synapse/admin/*` without CORS headers. Browser preflights (OPTIONS requests) fail silently from the application's perspective — the actual response is a CORS error, not a 403.

**How to avoid:**
Before building admin API integration, verify that browser fetch works to `/_synapse/admin/v1/server_version` with `Authorization: Bearer <token>`. If CORS fails, update the proxy config:

```nginx
# nginx — add CORS to synapse admin routes
location /_synapse/admin/ {
    add_header Access-Control-Allow-Origin "*";
    add_header Access-Control-Allow-Headers "Authorization, Content-Type";
    add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS";
    # ... proxy_pass to Synapse
}
```

For the local dev Podman container in this project, verify `homeserver.yaml` CORS config covers `/_synapse/` prefix.

**Warning signs:**
- Console shows `CORS policy: No 'Access-Control-Allow-Origin' header` for admin calls
- Postman/curl works but browser fetch fails
- Preflight OPTIONS returns 404 or no CORS headers

**Phase to address:**
Admin API phase — test browser CORS access before any admin UI work begins.

---

### Pitfall 15: setAccountData TypeScript Typing Blocks Custom Namespaces

**What goes wrong:**
`client.setAccountData<K extends keyof WritableAccountDataEvents>` is typed to only accept well-known Matrix event type strings. Calling `client.setAccountData('net.shadowrun.runner_dossier', { handle: 'Ghost' })` causes a TypeScript compilation error because `'net.shadowrun.runner_dossier'` is not in `WritableAccountDataEvents`. This blocks custom profile field storage unless the typing issue is explicitly handled.

**Why it happens:**
The matrix-js-sdk TypeScript types are overly restrictive at the setAccountData method level. The underlying HTTP endpoint `PUT /user/{userId}/account_data/{type}` accepts any string key — the TypeScript generic constraint is stricter than the actual API.

**How to avoid:**
Use a type assertion cast on the method call. This is the pattern the codebase should use consistently for all custom account data operations:

```typescript
// Workaround: cast to bypass over-restrictive TypeScript generic
await (client.setAccountData as (eventType: string, content: Record<string, unknown>) => Promise<void>)(
  'net.shadowrun.runner_dossier',
  { handle: 'Ghost', role: 'Decker', bio: '...' }
)

// Reading back:
const event = (client.getAccountData as (eventType: string) => MatrixEvent | undefined)(
  'net.shadowrun.runner_dossier'
)
const content = event?.getContent() as { handle?: string; role?: string; bio?: string }
```

Document this pattern in a comment so future contributors don't remove the cast thinking it is unnecessary.

**Warning signs:**
- TypeScript error: `Argument of type '"net.shadowrun.runner_dossier"' is not assignable to parameter of type 'keyof WritableAccountDataEvents'`
- Build fails when adding custom account data operations

**Phase to address:**
Runner Dossier phase — establish the pattern when first writing profile storage.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Rendering `mxcUrlToHttp(mxc)` without `useAuthentication: true` | Works on older Synapse | Breaks on Synapse 1.146+ (Jan 2026 enforcement) | Never — use the flag from day one |
| Storing `senderName` string snapshot in DisplayMessage | Simple, works for v1 | Display name changes not reflected in old messages | Acceptable for other users; avoid for local user's own messages |
| Using the regular user access token for Admin API | No separate credentials | Fails with 403 if user not marked server admin | Never — check admin status first |
| Skipping `info` fields on `m.image` events | Faster to implement | Images don't render inline in well-behaved clients | Never — populate info fields as part of upload flow |
| Optimistic deletion (remove from UI before confirming) | Snappy UX | Async delete may fail; room reappears on next sync | Only if error recovery is implemented |
| Reading account data immediately after `setAccountData()` | Avoids async complexity | Returns stale data (sync hasn't delivered the update yet) | Never — wait for sync or read from local optimistic state |
| Allowing admins to delete rooms without explicit `block: false` | Simpler API call | Accidental permanent block on an important RPG room | Never — always be explicit about the `block` parameter |
| Not filtering `m.replace` events from unread listener | Less code to write | Edits in other rooms trigger phantom unread indicators | Never — filter immediately when editing is added |
| Skipping the `m.replace` filter in `loadInitialTimeline` | Faster initial implementation | Edit events appear as orphan `"* "` messages on page load | Never — filter before any editing ships |

---

## Integration Gotchas

Common mistakes when connecting to external services.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| `client.uploadContent()` | Not passing `name` and `type` options | Always pass `{ name: file.name, type: file.type }` — some Synapse versions derive Content-Type from this, not from the blob |
| `client.mxcUrlToHttp()` | Omitting `useAuthentication: true` | Always pass `true` as the final param for Synapse 1.139+ |
| `client.setDisplayName()` | Expecting immediate local state update | Wait for `RoomMemberEvent.Name` before updating UI; or optimistically update locally |
| `client.setAccountData()` | Reading data back in same tick | Account data round-trips through sync — read on next sync event |
| `client.setAccountData()` with custom namespace | TypeScript generic blocks compilation | Cast `setAccountData as (eventType: string, content: Record<string, unknown>) => Promise<void>` |
| Admin API `POST /rooms/{id}/delete` | Treating 200 as "done" | 200 returns `delete_id`; poll `delete_status` for completion |
| Admin API `GET /users` | Not URL-encoding `@user:server` in path | `/@user:server/admin` must be `%40user%3Aserver` in the path segment |
| `client.redactEvent()` | Not checking power level first | Call `room.currentState.maySendRedactionForEvent(event, userId)` before showing the delete button |
| Media thumbnail URLs | Using thumbnail URL directly in `<img src>` | Thumbnail endpoints also require authentication on Synapse 1.139+; use same auth pattern |
| `useRoomTimeline` sender filter | Broad `getSender() === userId` guard blocks own edits | Check `m.relates_to.rel_type` before applying the sender filter |
| `loadInitialTimeline` message filter | `getType() === 'm.room.message'` passes replace events | Add `relatesTo?.rel_type !== 'm.replace'` guard |

---

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Re-rendering MessageList on every edit event | Chat flickers whenever anyone edits | Use `updateMessage` store action that does an immutable map, only re-renders changed item | Noticeable at ~10 edits in quick succession |
| Scanning all `messagesByRoom[roomId]` on every `addMessage` call | Message deduplication O(n) per message | Keep a `messageIdSet` alongside the array for O(1) lookup | Noticeable at ~500+ messages in a room |
| Loading full image at original resolution | Large images cause slow page | Send with `info.w`/`info.h`, display at container-constrained size, lazy-load | Any image > 1MB |
| Uploading to admin route before CORS verified | First admin page load fails; user confused | Test CORS in isolation first | Immediately in browsers with strict CORS |
| Fetching `/_synapse/admin/v2/users?limit=100` on admin dashboard mount | Blocks render; shows spinner | Paginate; load first page only | At 8 users irrelevant; matters at scale |
| Creating an `Image` object for each image in the timeline to get dimensions | Excessive memory and layout thrash on load | Read dimensions from `info.w`/`info.h` in event content instead; only fall back to Image loading for display |  Any room with > 20 images |

---

## Security Mistakes

Domain-specific security issues beyond general web security.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Rendering MXC URLs as `<img src>` with `mxcUrlToHttp(mxc, ..., false)` | Unauthenticated media access — leaks media to non-members if URL shared | Always use `useAuthentication: true` |
| Exposing admin access token in client-side localStorage | Admin token theft via XSS → full server compromise | The access token IS persisted to localStorage via `useAuthStore` (existing design). The admin API uses the same token. Mitigate: never store a separate elevated admin credential; the server's admin permission check is the gate. Accept this risk for a private LAN deployment. |
| Trusting client-side power level check for delete permission | Malicious client can bypass delete button restriction | Power level check is UX only; server enforces via redaction power levels |
| Allowing `javascript:` or `data:` URIs in file download links | XSS via crafted file name/URL | Already handled in `MessageItem.tsx` for `<a>` tags — apply same filter to media attachment download links |
| Storing `net.shadowrun.runner_dossier` with no validation | Arbitrary data injection via account data | Validate fields on read (max lengths, allowed characters) before rendering in profile UI |
| Proxying admin API calls without verifying server admin status | Non-admin user could discover admin endpoint exists | Check admin status on every admin route mount, not just on login |
| Rendering image URLs from message content without origin check | `url` field in `m.image` event could reference external URLs | `client.mxcUrlToHttp()` rejects non-`mxc://` URIs; validate that `url` starts with `mxc://` before calling |

---

## UX Pitfalls

Common user experience mistakes in this domain.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| No progress indicator during file upload | User thinks nothing happened; double-submits | Show progress bar using `client.uploadContent(file, { progressHandler })` callback |
| Showing raw MXC URI on image load failure | Confusing hex string in broken image fallback | Show `[image unavailable]` terminal-style error text |
| Edit/delete actions visible on other users' messages (for non-admins) | Confusion; fails with 403 | Check `event.getSender() === client.getUserId()` before showing edit; check power levels before showing delete |
| Profile save with no feedback | User unsure if name/avatar saved | Optimistic local update + async confirm; show `[SAVING...]` state in terminal style |
| Admin room deletion with no confirmation step | Accidental room deletion is permanent | Require typing room name to confirm, cyberpunk style: `CONFIRM DELETE: [type room name]` |
| Displaying `[message deleted]` tombstone but keeping it in grouping | Groups break apart when interior messages deleted | Keep tombstone but mark as non-grouped or collapse into `[N messages deleted]` |
| Inline edit textarea with no Escape-to-cancel handler | User stuck in edit mode with no exit | Always wire Escape key to cancel; restore original body |
| Showing "edited" label on ALL messages including original load | User confusion about what "(edited)" means on old content | Only show `(edited)` if `isEdited: true` is explicitly set during this session or via server-aggregated `unsigned.relations` |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **Media upload:** Uploading works — verify `info.w`, `info.h`, `info.mimetype`, `info.size` are all present in the event content
- [ ] **Inline image display:** Image renders — verify with `useAuthentication: true` in `mxcUrlToHttp()` call
- [ ] **Message editing:** Edit UI works locally — verify edit events from OTHER users also update message in store (not just own edits)
- [ ] **Own message editing:** User edits their own message — verify own `m.replace` event is NOT blocked by the `getSender() === userId` guard in `useRoomTimeline`
- [ ] **Message editing on load:** Room loads without editing support — verify no `"* "` orphan messages appear from historical edits (check `loadInitialTimeline` filter)
- [ ] **Message deletion:** Delete button sends redaction — verify `RoomEvent.Redaction` listener updates store so the message disappears visually
- [ ] **Unread on edit:** Another user edits a message in an inactive room — verify NO unread indicator appears (only new messages should trigger unread)
- [ ] **Profile display name:** `setDisplayName()` saves — verify `RoomMemberEvent.Name` fires and member panel re-renders
- [ ] **Avatar upload:** Avatar MXC URI set — verify it renders via `mxcUrlToHttp(..., true)` in profile view
- [ ] **Runner dossier:** Account data saves — verify data survives page refresh (read after sync, not immediately after save)
- [ ] **Admin API auth:** Admin dashboard loads — verify browser fetch to `/_synapse/admin/v1/server_version` returns 200 (not 403 or CORS error)
- [ ] **Admin room delete:** Delete call returns 200 — verify `delete_id` poll completes before showing "success" and refreshing list
- [ ] **Custom account data TypeScript:** `setAccountData` with `net.shadowrun.*` namespace — verify TypeScript cast is in place and compilation succeeds

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Broken image display (wrong auth flag) | LOW | Add `useAuthentication: true` to all `mxcUrlToHttp()` calls; images start loading immediately |
| Wrong MXC URI extracted from upload | LOW | Add `content_uri` validation guard; throw before sending event |
| Edited messages not updating in store | MEDIUM | Add `updateMessage` action to message-store; add `m.replace` detection to `useRoomTimeline`; all new edits work; old stale messages need page refresh |
| Own edits blocked by sender filter | LOW | Remove the sender guard from the `m.replace` branch; targeted one-line fix in `useRoomTimeline` |
| Orphan `"* "` messages on load | LOW | Add `m.replace` filter to `loadInitialTimeline`; fix takes effect on next room load |
| Phantom unread from edits | LOW | Add `m.replace` check to global unread listener in `ChatView`; one-line fix |
| Redacted messages still showing | MEDIUM | Add `RoomEvent.Redaction` handler; on next sync redactions apply; existing stale messages need `loadRoomMessages` re-call |
| Admin API 403 | LOW | Verify user has `admin = true` in Synapse DB; may need server restart if flag recently changed |
| Admin API CORS blocked | LOW | Add CORS config to proxy for `/_synapse/` prefix; redeploy proxy config |
| Account data read before sync delivers it | LOW | Move read to sync-ready callback rather than component mount |
| setAccountData TypeScript error | LOW | Add type cast; one-line change per call site |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Authenticated media (mxcUrlToHttp) | Media upload phase | Verify images render in chat after upload; check network tab for 404s |
| uploadContent return value | Media upload phase | Log `content_uri` before constructing event; assert `startsWith('mxc://')` |
| Missing `info` fields on m.image | Media upload phase | Inspect sent event in Matrix Dev Tools; verify `info.w`, `info.h` present |
| Edited messages not updating store | Message editing phase | Have second user edit a message; verify first user sees the update |
| Own edits blocked by sender filter | Message editing phase | User edits their own message; verify update shows immediately |
| loadInitialTimeline passes m.replace events | Message editing phase | Reload room that has edited messages; verify no `"* "` orphan messages |
| Phantom unread from edit events | Message editing phase | Edit message in inactive room; verify no unread indicator fires |
| Redacted messages not removed from store | Message deletion phase | Delete a message; verify it shows `[deleted]` tombstone immediately |
| MessageList grouping breaks on tombstones | Message deletion phase | Delete first message in a group; verify subsequent messages retain attribution |
| Admin API 403 on regular token | Admin API phase | First step of admin phase: verify admin status check endpoint works |
| Admin room delete async | Admin API phase | Delete room; verify poll-based status check drives UI |
| Profile changes not reflected in store | Runner Dossier phase | Change display name; verify member panel updates |
| Account data namespace collision | Runner Dossier phase | Use `net.shadowrun.runner_dossier` namespace; verify no SDK state disruption |
| setAccountData TypeScript typing | Runner Dossier phase | Build compiles without error; verify type cast pattern documented |
| Admin API CORS | Admin API phase | Browser fetch to server_version endpoint before any admin UI work |

---

## Sources

- [Matrix v1.11 release — authenticated media announcement](https://matrix.org/blog/2024/06/20/matrix-v1.11-release/) (MEDIUM confidence — verified via web search)
- [MSC3916 authenticated media spec proposal](https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/3916-authentication-for-media.md) (HIGH confidence — official spec)
- [Synapse 1.146 enforces authenticated media](https://github.com/openclaw/openclaw/issues/7788) (MEDIUM confidence — third-party report)
- [Matrix Authenticated Media for Servers guide](https://matrix.org/docs/spec-guides/authed-media-servers/) (HIGH confidence — official)
- [uploadContent regression in matrix-js-sdk v21](https://github.com/matrix-org/matrix-react-sdk/pull/9549) (MEDIUM confidence — Element Web fix PR)
- [m.image upload consistency issue across platforms](https://github.com/matrix-org/matrix-js-sdk/issues/3071) (HIGH confidence — official SDK issue)
- [MSC2676 message editing proposal](https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/2676-message-editing.md) (HIGH confidence — official spec)
- [Room.redaction only fires for loaded events — SDK issue #655](https://github.com/matrix-org/matrix-js-sdk/issues/655) (MEDIUM confidence — GitHub issue)
- [Synapse Admin API authentication requirements](https://matrix-org.github.io/synapse/latest/usage/administration/admin_api/) (HIGH confidence — official Synapse docs)
- [Synapse admin status change not applied until restart — issue #18783](https://github.com/element-hq/synapse/issues/18783) (MEDIUM confidence — GitHub issue)
- [Synapse Admin API Room deletion endpoint](https://matrix-org.github.io/synapse/latest/admin_api/rooms.html) (HIGH confidence — official Synapse docs)
- [Synapse Admin CORS docs in synapse-admin](https://github.com/etkecc/synapse-admin/blob/main/docs/cors-credentials.md) (MEDIUM confidence — community project docs)
- Codebase analysis of `src/stores/message-store.ts`, `src/hooks/useRoomTimeline.ts`, `src/lib/matrix/messaging.ts`, `src/types/matrix.d.ts`, `src/components/chat/MessageItem.tsx`, `src/components/chat/MessageList.tsx`, `src/components/chat/ChatView.tsx`, `src/stores/auth-store.ts` — direct inspection (HIGH confidence)

---
*Pitfalls research for: Matrix media, editing/deletion, profiles, Synapse Admin API additions to existing matrix-js-sdk client*
*Researched: 2026-02-23*
