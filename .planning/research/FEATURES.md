# Feature Research

**Domain:** Matrix chat client — media, profiles, admin dashboard (v1.1 milestone, subsequent milestone)
**Researched:** 2026-02-23
**Confidence:** HIGH (Matrix spec stable, Synapse Admin API well-documented, codebase fully readable)

---

## Scope Note

This file covers **v1.1 features only**. v1.0 shipped: real-time text chat, forum threading, WebRTC voice, presence/glow, CRT aesthetic. Those features are not re-researched here — they are treated as existing dependencies.

v1.1 adds three feature categories:
1. **Content and Media** — image upload/display, file attachments, message editing/deletion
2. **Runner Dossier** — user profile with avatar, handle, role, bio
3. **Admin Dashboard** — room management, user management via Synapse Admin API

---

## Feature Landscape

### Category A: Content and Media

#### Table Stakes (Users Expect These)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Inline image display | Every active chat client (Discord, Slack, Element) renders images inline. Seeing a raw URL instead of an image registers as broken. | MEDIUM | Upload via `client.uploadContent(blob, { type, name })` → returns `{ content_uri: "mxc://..." }`. Send `m.room.message` with `msgtype: "m.image"`, `url: mxcUri`. Display by resolving MXC to HTTP: `client.mxcUrlToHttp(mxcUri, ..., true)` — the final `useAuthentication: true` arg is required for Synapse 1.139+. Must extend `DisplayMessage` type to carry `msgtype`, `mediaUrl`, and `mediaInfo` fields. `MessageItem` currently uses react-markdown with a strict `allowedElements` list — image rendering must happen outside react-markdown as direct JSX, branching on `message.msgtype`. |
| File attachments with download | RPG groups share character sheets, maps, campaign documents. A chat with no file sharing forces switching to another tool. | LOW | Same upload flow as images. `msgtype: "m.file"`. Render as styled download link with filename and size from event content `info.size`. No inline preview needed. |
| Paste-to-upload | Pasting a screenshot is the dominant workflow in Discord and Signal. The expectation is: Ctrl+V on an image → it uploads and sends. Missing this feels archaic. | MEDIUM | `onPaste` handler on the MessageComposer textarea. Check `e.clipboardData.items` for `image/*` MIME type. Convert `DataTransferItem` to `Blob`, call the shared upload function, send `m.image` event. No new UI components needed — the paste event triggers the upload and send pipeline invisibly. |
| Message editing (own messages) | Typos and corrections are universal. Users have been conditioned by every major chat app to expect this. | MEDIUM | Matrix protocol: send `m.room.message` with `m.relates_to: { rel_type: "m.replace", event_id: "<original_id>" }` plus `m.new_content: { msgtype: "m.text", body: "<new text>" }`. Synapse aggregates edits server-side — the timeline returns events with latest content applied. Client must: (1) detect incoming `m.replace` events in `useRoomTimeline` and call `updateMessage()` on the store (NOT append as new message), (2) expose an "edit" action on own messages via hover menu, (3) render an inline edit textarea in `MessageItem`, (4) show "(edited)" label after the message. |
| Delete own messages | Sending the wrong thing and having no recourse is unacceptable in a private group where all users know each other. | LOW | `client.redactEvent(roomId, eventId, reason?)`. Synapse sends `m.room.redaction` event. `useRoomTimeline` must subscribe to `RoomEvent.Redaction` (separate from `RoomEvent.Timeline`) and dispatch a store action. Tombstone approach is preferable — replace body with `[message deleted]` and set `isRedacted: true` rather than removing the message from the array (removal breaks message grouping). |
| Admin delete any message | Moderation. The server owner needs to clean up content without going to the server CLI. | LOW | Same `client.redactEvent()` call — Synapse allows redaction by any user with power level >= 50 (default moderator threshold). UI: the delete action in the hover menu is conditionally shown on all messages when the current user's power level meets the threshold. Check via `room.currentState.maySendRedactionForEvent(event, userId)`. |
| "(edited)" label on edited messages | Without the label, edits are invisible. Users need to know the message was changed to maintain trust and context. | LOW | Requires `isEdited: boolean` field on `DisplayMessage`. Timeline handler sets it when processing `m.replace` relation events. Rendered as a dim suffix: `(edited)` in reduced-opacity phosphor green, after the message body. |

#### Differentiators (Fit the Aesthetic, Add Value)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Upload progress indicator | With LAN-speed Synapse this is fast, but showing `[UPLOADING... 73%]` in terminal style fits the aesthetic and prevents impatient double-sends. | LOW | `client.uploadContent()` accepts an `uploadProgress` callback `(loaded, total) => void`. Render as terminal-style progress text in the composer area, replacing the normal placeholder. Clear on completion. |
| Drag-and-drop to upload | Natural companion interaction to paste. Users drag files from desktop or browser naturally. | LOW | `onDrop` handler on the chat container area. Same code path as paste handler — convert dropped `File` to the upload pipeline. Share the upload utility function; do not duplicate logic. |
| Image lightbox (click to expand) | Inline thumbnails constrained by chat width. One click to full-size without leaving the interface feels complete. | LOW | Click handler on the inline `<img>`. Open a full-screen overlay (`position: fixed; inset: 0`) with the image centered and an `[X CLOSE]` escape. Pure CSS + React state, no library needed. Fits the terminal aesthetic with a dim backdrop and green border. |
| Inline edit mode (no modal) | Editing in-place in the message item feels native. A separate modal for editing text is over-engineered. | MEDIUM | On "edit" action, swap the message body `<div>` in `MessageItem` for a `<textarea>` pre-populated with current plaintext. Enter to confirm, Escape to cancel. Reuse composer textarea styling so it looks consistent. Send the `m.replace` event on confirm, revert UI on cancel. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Client-side image resize/compression | Saves server disk space | Adds canvas API complexity, breaks future E2EE compatibility (transforms content), and is the wrong layer — Synapse's `max_upload_size` config handles this | Leave uploads untouched; configure `max_upload_size` in `homeserver.yaml` |
| Video inline autoplay | Rich media experience | Bandwidth drain on shared connection, autoplays are disruptive during RPG sessions, not requested | Treat video as a file attachment with a download link |
| Media gallery view | Convenient to browse shared images | Separate view, significant new UI surface, not needed at 8-person scale | The chat timeline is the gallery; scroll up to find images |
| Edit history view per message | Transparency into what was changed | Requires `client.relations(roomId, eventId, "m.replace")` per message — an additional API call; complex to render; low value for trusted private group | Show "(edited)" label only; if transparency is critical, server logs exist |

---

### Category B: Runner Dossier (User Profiles)

#### Table Stakes (Users Expect These)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Display name editing | Users expect to control how their name appears. In an RPG context this is the runner's callsign. | LOW | `client.setDisplayName(newName)`. Synapse propagates via `m.room.member` state event to all joined rooms. `User.displayName` in the SDK updates on next sync. Existing `senderName` display in `MessageItem` picks up changes automatically — no additional propagation logic needed. After save, listen for `RoomMemberEvent.Name` to refresh the member panel. |
| Avatar upload and display in profile | Profile avatar is baseline identity in group tools. In the Shadowrun context it is the runner's face (real or character art). | MEDIUM | Upload via `client.uploadContent()` (same shared function as media uploads) → `client.setAvatarUrl(mxcUri)`. Display in the RunnerDossier modal: resolve via `client.mxcUrlToHttp(..., true)` (authenticated). In the member panel: `room.getMember(userId)?.getMxcAvatarUrl()` then resolve. No change to `MessageItem` needed for MVP — avatar in chat timeline is a differentiator (see below). |
| Profile view for any member | Clicking a username should show their dossier. This is a basic expectation from Discord, Slack, and every team tool. | MEDIUM | New component: `RunnerDossierPanel`. Triggered from clickable items in `MemberPanel` (currently non-interactive `<div>`). Reads: global profile via `client.getProfileInfo(userId)` (returns `{ displayname, avatar_url }`). Renders as a modal overlay panel. Own profile: shows all fields including handle/role/bio. Other runners: shows only displayName and avatar (account data is private — see design decision below). |
| Own profile edit form | Self-service profile editing must be accessible from the UI without going to the server. | MEDIUM | Own RunnerDossierPanel modal has an edit mode. Form fields: displayName (text input), avatar (file upload with preview), handle (text), role (text or select), bio (textarea). On submit: call `setDisplayName`, `setAvatarUrl`, `setAccountData` in sequence. Show `[SAVING...]` state on submit, confirmation on success. |

#### Design Decision: Cross-User Profile Field Visibility

**v1.1 scope:** Handle, role, and bio are stored in own account data under `net.shadowrun.runner_dossier`. Account data is private per Matrix spec — other users cannot read it. In v1.1, these custom fields are **self-visible only**.

**What other users see:** Only what the Matrix profile exposes — `displayName` and `avatarUrl` (from `client.getProfileInfo(userId)`). This is sufficient for v1.1.

**Cross-user sharing deferred to v1.2+:** If the group wants runners to see each other's handles and roles, the cleanest approach is a `net.shadowrun.member_profile` room state event (with `state_key: userId`) set by each user on save. This is readable by all room members without Admin API. It was considered for v1.1 but deferred because: (1) it requires choosing a "canonical" room to host the state event, (2) state events are room-scoped, not user-scoped, so they feel like the wrong abstraction for global profile data, and (3) the displayName + avatar from Matrix profile is already cross-user and sufficient for v1.1.

#### Differentiators (Fit the Shadowrun World)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Custom handle / street name | This is the core in-world identity element. Every Shadowrun runner has a street name separate from their legal name. It makes the profile feel in-world rather than generic. | LOW | Store in Matrix account data under `net.shadowrun.runner_dossier` namespace: `client.setAccountData("net.shadowrun.runner_dossier", { handle, role, bio })`. Reading own data: `client.getAccountData("net.shadowrun.runner_dossier")?.getContent()`. Namespace uses project convention `net.shadowrun.*` to avoid collisions with SDK-internal account data keys. |
| Role / archetype label | "Decker", "Street Samurai", "Fixer" — visible in own profile. Makes the RPG character legible at a glance. | LOW | Same `net.shadowrun.runner_dossier` account data. Shown in own RunnerDossierPanel. Existing `getRoleLabel(powerLevel)` returns power-level-based labels in MemberPanel — this custom role string shown only in the full profile modal for self, not in the member panel sidebar (v1.1). |
| Bio / backstory field | Lets runners define their character's background. Pure in-world flavor that makes the client feel like a real dossier system. | LOW | Stored in own account data (`net.shadowrun.runner_dossier`). Displayed only in own RunnerDossierPanel edit/view mode. Private lore note — not visible to other members in v1.1. |
| Avatar in message timeline | Face/character art next to every message adds immediate visual identity. Makes the chat feel like a proper runner comms channel. | MEDIUM | Requires adding an avatar column to the message layout in `MessageGroup` and `MessageItem`. Adds layout complexity (left-side fixed-width column with `<img>` resolved from `mxcUrlToHttp(..., true)`). Not required for MVP — color-coded display names with presence glow already differentiate senders. Defer unless users request it after v1.1 ships. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Per-room display name override | Matrix spec supports `m.room.member` displayname, some clients expose this | Conflicts with the global profile pattern; small group of 8 does not need multiple identities per room; adds complexity to displayName resolution everywhere | Single global display name + in-world handle stored separately in profile account data |
| Custom profile fields via MSC4133 | Matrix v1.16 added official custom profile field support | Requires recent Synapse AND client-side support for the new capability; account data approach is simpler and sufficient for a private single-server deployment | Custom account data namespace `net.shadowrun.runner_dossier` — same result, no compatibility concerns |
| Public profile URL | Share a runner's dossier externally | This is a private internal tool; external URLs add auth complexity and serve no use case | In-app RunnerDossierPanel modal only |
| Storing runner fields in room state event (v1.1) | Makes handle/role visible to other members immediately | Account data is the right scope for user-level data; state events are room-scoped which creates awkward canonical-room coupling; deferred to v1.2+ with explicit cross-user sharing mechanism | `net.shadowrun.runner_dossier` account data for v1.1; evaluate state event approach in v1.2 if cross-user visibility is needed |

---

### Category C: Admin Dashboard

#### Table Stakes (Users Expect These)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Separate `/admin` route | Admin tools should not intermingle with the main chat interface. A dedicated URL is expected by anyone who has used an admin panel in any webapp. | MEDIUM | **Requires `react-router-dom` v6** — not currently installed. Add as a new dependency. Wrap `App.tsx` in `<BrowserRouter>`. Default route `/*` → existing conditional flow. New route `/admin` → `AdminLayout` with admin auth guard inside. Note: v7 (Nov 2024) has breaking API changes; use v6 for compatibility with existing patterns. |
| Admin auth guard | The admin panel must not be visible to non-admin users. | LOW | On `AdminLayout` mount: `GET /_synapse/admin/v1/server_version` with `Authorization: Bearer <accessToken>`. HTTP 200 = server admin, HTTP 403 = regular user. If 403, navigate to `/`. This is a UX gate — the server enforces admin permission on every API call regardless. |
| List registered users | Admin needs visibility into who is on the server. Without this, account management is server-CLI-only. | LOW | `GET /_synapse/admin/v2/users?guests=false&limit=100` with admin access token. Returns `{ users: [{ name, displayname, admin, deactivated }] }`. Paginate with `from` parameter. |
| View user details | Spot-check a specific account — sessions, admin status, last seen. | LOW | `GET /_synapse/admin/v2/users/<encodedUserId>` — detailed account info. URL-encode the userId (`@user:server` → `%40user%3Aserver`). |
| Reset a user's password | The primary admin action for this group. All accounts are pre-provisioned; forgotten passwords are the #1 admin request. | LOW | `POST /_synapse/admin/v1/reset_password/<encodedUserId>` with body `{ "new_password": "...", "logout_devices": true }`. Show a confirmation dialog. Let admin type the new password and copy-to-clipboard button. |
| List all rooms on the server | Admin needs to see all rooms, not just ones they have joined. | LOW | `GET /_synapse/admin/v1/rooms` — returns all rooms with name, canonical alias, member count. Shows custom `net.shadowrun.room_type` state (requires separate per-room state event read). |
| Create a new room | Adding new text/forum/voice channels is a recurring admin operation as the campaign evolves. | MEDIUM | Standard Matrix (not Admin API): `client.createRoom({ name, visibility: "private", initial_state: [{ type: "net.shadowrun.room_type", state_key: "", content: { type: selectedType } }] })`. The room type is embedded in `initial_state` to avoid a separate state event call. After creation, trigger `loadRooms(client)` on the room store so the sidebar updates. |
| Delete / purge a room | Removing obsolete channels cleanly. | MEDIUM | `DELETE /_synapse/admin/v1/rooms/<encodedRoomId>` with body `{ "purge": true, "block": false }`. v2 API (`POST /_synapse/admin/v2/rooms/<roomId>/delete`) is async and returns a `delete_id` — poll `GET /_synapse/admin/v2/rooms/delete_status/<delete_id>` until `status === "complete"` before refreshing the list. Use v1 (synchronous) for simplicity if available on the installed Synapse version. Requires destructive-action confirmation: show room name, require typing it to confirm. |
| Set room type on existing room | The `net.shadowrun.room_type` system is custom to this client; admins must be able to change it from the UI. | LOW | Standard Matrix: `client.sendStateEvent(roomId, "net.shadowrun.room_type", { type: "forum" }, "")`. No Admin API needed. Type selector (text/forum/voice) in the room config panel. After sending, trigger `loadRooms(client)` to update sidebar grouping. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Room configuration panel | Edit room name, topic, and type in one place rather than separate calls. | MEDIUM | Panel in the admin dashboard showing current values. On save: `client.setRoomName()`, `client.setRoomTopic()`, and the room type state event as needed. |
| Suspend / unsuspend user | Temporary lockout without deleting the account. Useful if a player goes on hiatus and the admin wants to prevent stale presence activity. | LOW | `PUT /_synapse/admin/v1/suspend/<encodedUserId>` with `{ "suspend": true }`. Available in recent Synapse. Reverse: same endpoint with `{ "suspend": false }`. Show suspended status in user list. |
| Deactivate user | Permanently disable an account when someone leaves the group. | LOW | `POST /_synapse/admin/v1/deactivate/<encodedUserId>` with `{ "erase": false }`. Include a strong confirmation gate — deactivation removes the user from all rooms and cannot be easily reversed. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Media management (purge old uploads) | Server disk hygiene | Synapse Admin API has media endpoints but disk is not a concern at 8-person scale; adds significant UI surface | Manage via `homeserver.yaml` settings and Synapse CLI directly |
| User registration flow | Creating accounts from admin UI | Accounts are pre-provisioned; building a registration form duplicates existing Synapse Admin API work without adding value | Use `PUT /_synapse/admin/v2/users/<userId>` directly for one-off account creation, or `synadm` CLI |
| Federation controls | Managing which servers federate | Irrelevant — single private server, no federation | Not applicable |
| Log viewer / audit trail | See all server activity | Very high complexity; privacy concerns even in a private group; not requested by users | Synapse server logs exist at the OS level for any audit needs |
| Room permissions / power level editor | Fine-grained room access control | Power level editor is complex UI for a use case that rarely changes; the 8-person group has stable roles | Set power levels via Element Web or direct API call if ever needed |
| Separate admin access token in `.env` | Admin credentials separate from session | Unnecessary security surface — one more credential that can leak | The logged-in admin user's session token already has admin API access; Synapse enforces it server-side |

---

## Feature Dependencies

```
[Shared Upload Utility — lib/matrix/media.ts]
    └──required by──> [Inline Image Display]
    └──required by──> [File Attachments]
    └──required by──> [Paste-to-Upload]
    └──required by──> [Drag-and-Drop Upload]
    └──required by──> [Avatar Upload]

[MXC → HTTP URL Resolver — mxcUrlToHttp(..., true)]
    └──required by──> [Inline Image Display]  (chat images)
    └──required by──> [Avatar Display in Profile]
    └──required by──> [Avatar in Message Timeline] (differentiator)

[DisplayMessage type — extended]
    └──required by──> [Message Editing]  (add isEdited, editedBody)
    └──required by──> [Message Deletion]  (add isRedacted flag)
    └──required by──> [Inline Image Display]  (add msgtype, mediaUrl, mediaInfo)

[Message Hover Context Menu — new UI surface]
    └──required by──> [Message Editing]  (edit action)
    └──required by──> [Message Deletion — own]  (delete action)
    └──required by──> [Admin Delete Any Message]  (conditional delete action)

[message-store timeline handler — extended]
    └──required by──> [Message Editing]  (handle m.replace events via updateMessage action)
    └──required by──> [Message Deletion]  (handle RoomEvent.Redaction events)

[MemberPanel — clickable items]
    └──required by──> [Runner Dossier View]  (click to open)

[RunnerDossierPanel component — new]
    └──required by──> [Profile View for any member]
    └──required by──> [Own Profile Edit Form]
    └──enhances──> [MemberPanel]

[react-router-dom v6 — new dependency]
    └──required by──> [Admin Dashboard route /admin]
    └──required by──> [Admin auth guard redirect]

[Admin auth gate — is user a Synapse server admin?]
    └──required by──> [Admin Dashboard route]
    └──required by──> [All Synapse Admin API calls]

[Synapse Admin API fetch utility — lib/synapse/admin.ts — new]
    └──required by──> [List Users]
    └──required by──> [View User Details]
    └──required by──> [Reset Password]
    └──required by──> [Delete Room]
    └──required by──> [Suspend User]
    └──required by──> [Deactivate User]

[room-store.loadRooms()]  (existing)
    └──called after──> [Create Room]  (sidebar refresh)
    └──called after──> [Delete Room]  (sidebar refresh)
    └──called after──> [Set Room Type]  (sidebar grouping refresh)
```

### Dependency Notes

- **Shared upload utility is the most critical new building block.** Three separate features (images, files, avatars) all call `client.uploadContent()`. Build `lib/matrix/media.ts` first, before any upload-dependent feature. It should export `uploadFile(file: File)` returning the `mxc://` URI and `mxcToHttp(mxcUri, width?, height?)` that always passes `useAuthentication: true`.

- **Message context menu is the shared UI surface for editing and deletion.** Both features appear on hover. Build the `MessageActions` component once and mount both actions conditionally. Do not build two separate hover mechanisms.

- **`RoomEvent.Redaction` is a separate subscription from `RoomEvent.Timeline`.** The existing `useRoomTimeline` only subscribes to timeline events. Add a `RoomEvent.Redaction` listener in the same hook, with cleanup in the same effect return. If this is missed, deleted messages remain visible indefinitely.

- **`m.replace` events must NOT be appended as new messages.** The `useRoomTimeline` handler must check `event.getContent()['m.relates_to']?.rel_type === 'm.replace'` and call `updateMessage()` on the store instead of `addMessage()`. Without this check, the backward-compat `"* edited text"` body appears as a ghost message.

- **Admin auth guard must be established before any admin UI renders.** The `/admin` route must redirect on 403 before rendering room/user panels. Check on every `AdminLayout` mount, not just on initial login.

- **`react-router-dom` v6 must be installed before the admin dashboard phase begins.** It is not in `package.json` yet. `npm install react-router-dom@^6`. App.tsx routing must be updated before any admin component is buildable.

- **`DisplayMessage` type needs a v1.1 extension.** The current type has no `msgtype`, `mediaUrl`, `mediaInfo`, `isEdited`, or `isRedacted` fields. Both `loadInitialTimeline()` in `messaging.ts` and the real-time handler in `useRoomTimeline.ts` read message content shallowly. Both must be extended to pass `msgtype` and `mediaUrl` through. Add optional fields to avoid breaking existing chat rendering.

---

## MVP Definition

### Launch With (v1.1 — all of these)

**Media:**
- [ ] Inline image display (`m.image` events rendered as `<img>`) — visual content sharing
- [ ] File attachments with download link (`m.file` events) — character sheet sharing
- [ ] Paste-to-upload (Ctrl+V image → auto upload and send) — dominant workflow users expect
- [ ] Upload progress indicator — prevents double-sends and fits terminal aesthetic

**Message Actions:**
- [ ] Edit own messages — inline edit mode with "(edited)" label on `DisplayMessage`
- [ ] Delete own messages — tombstone `[message deleted]` in place of body
- [ ] Admin delete any message — power-level-gated action on all messages

**Runner Dossier:**
- [ ] Display name edit — accessible from own profile view
- [ ] Avatar upload and display in RunnerDossierPanel modal
- [ ] Custom handle, role, bio stored in `net.shadowrun.runner_dossier` account data (self-visible)
- [ ] Clickable member names open RunnerDossierPanel modal (view mode — shows displayName and avatar of others)
- [ ] Own profile edit form accessible from UI (status bar or MemberPanel header)

**Admin Dashboard:**
- [ ] react-router-dom v6 installed, `/admin` route with auth guard
- [ ] List users with basic details
- [ ] Reset user password
- [ ] List all rooms
- [ ] Create room with type selection
- [ ] Delete room with strong confirmation
- [ ] Set room type on existing rooms

### Add After Validation (v1.x if users ask)

- [ ] Drag-and-drop file upload — low risk to defer; paste covers 90% of the use case
- [ ] Image lightbox / full-size view — users will ask once inline thumbnails ship
- [ ] Cross-user handle/role visibility — expose `net.shadowrun.runner_dossier` fields to other members (v1.2, via state event or dedicated mechanism)
- [ ] Avatar display in message timeline — layout change; defer to validate demand
- [ ] Suspend / unsuspend user — useful admin tool, rare operation at 8 users
- [ ] Deactivate user — destructive; defer until explicitly needed

### Future Consideration (v2+)

- [ ] Edit history view per message — API complexity high, trust level in private group makes it low value
- [ ] Media gallery — chat timeline serves as gallery at this scale
- [ ] Role/archetype selector with preset values — nice UX improvement but free-text works fine

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Shared upload utility (lib/matrix/media.ts) | — (infrastructure) | LOW | P1 (prerequisite) |
| Inline image display | HIGH | MEDIUM | P1 |
| Paste-to-upload | HIGH | MEDIUM | P1 |
| File attachments | HIGH | LOW | P1 |
| Edit own messages | HIGH | MEDIUM | P1 |
| Delete own messages | HIGH | LOW | P1 |
| Admin delete any message | MEDIUM | LOW | P1 |
| Runner handle / role / bio | HIGH | LOW | P1 |
| Display name + avatar edit | MEDIUM | MEDIUM | P1 |
| Runner dossier modal (view + edit) | MEDIUM | MEDIUM | P1 |
| react-router-dom v6 + /admin route | — (infrastructure) | LOW | P1 (prerequisite for admin) |
| Admin: list users + password reset | HIGH | LOW | P1 |
| Admin: room create / delete / type | HIGH | MEDIUM | P1 |
| Upload progress indicator | MEDIUM | LOW | P2 |
| Image lightbox | MEDIUM | LOW | P2 |
| Drag-and-drop upload | MEDIUM | LOW | P2 |
| Avatar in message timeline | LOW | MEDIUM | P3 |
| Edit history view | LOW | HIGH | P3 |
| Suspend / deactivate user | LOW | LOW | P3 |

**Priority key:**
- P1: Must have for v1.1 launch
- P2: Ship with v1.1 if time allows; no new phase needed
- P3: Defer to v2

---

## Competitor / Reference Feature Analysis

| Feature | Element Web | Discord | This Client's Approach |
|---------|-------------|---------|------------------------|
| Image upload | File picker button + paste, inline display | Drag-drop + paste + file picker, inline | Paste + file picker in composer, inline `<img>` in `MessageItem` |
| Image expand | Click for full-size lightbox | Click for lightbox with arrow navigation | Click-to-expand fixed overlay, `[X CLOSE]` in terminal style (P2) |
| Message editing | Double-click or pencil icon, inline editor | Double-click opens inline editor | Hover context menu → inline `<textarea>` in `MessageItem` |
| Edited label | "(edited)" in muted color | "(edited)" in muted color | "(edited)" in dim phosphor green after message body |
| Message deletion | Right-click → remove, "[message removed]" tombstone | Delete with optional scope | Hover menu, `[message deleted]` tombstone in terminal style |
| User profiles | Avatar + displayname + custom status | Avatar + username + custom status + banner | Avatar + displayName + handle + role + bio in `RunnerDossierPanel` modal |
| Profile editing | In-app settings panel | In-app settings panel | Own `RunnerDossierPanel` modal with edit mode, accessible from member panel |
| Admin tools | Synapse Admin in separate UI (synapse-admin project) | Server settings panel in-client | Custom `/admin` route in this client, direct Synapse Admin API calls |

---

## Implementation Notes by Category

### Media: Key Technical Details

- **Upload flow:** `client.uploadContent(file, { type: file.type || 'application/octet-stream', name: file.name })` → `{ content_uri: "mxc://homeserver/mediaId" }`. Always validate that `content_uri` starts with `mxc://` before constructing the event — the return type is correct in SDK v41 but silent failures are possible.
- **Progress:** Pass `{ progressHandler: (progress: { loaded, total }) => void }` as upload option.
- **MXC resolution:** `client.mxcUrlToHttp(mxcUri, width, height, 'scale', false, false, true)` — the final `true` is `useAuthentication`, required for Synapse 1.139+. Returns `string | null`. Wrap in a `getMxcUrl()` utility that always passes the flag.
- **`m.image` content shape:** `{ msgtype: "m.image", body: "filename.png", url: "mxc://...", info: { mimetype: "image/png", size: 12345, w: 800, h: 600 } }`. Read `w`/`h` before upload using `Image` + `URL.createObjectURL()`.
- **`m.file` content shape:** `{ msgtype: "m.file", body: "filename.pdf", url: "mxc://...", info: { mimetype: "application/pdf", size: 98765 } }`.
- **Timeline handler gap:** `loadInitialTimeline()` in `messaging.ts` currently filters `m.room.message` events but only reads `body` and `formatted_body` into `DisplayMessage`. It does not read `msgtype` or `url`. Both `loadInitialTimeline()` and the timeline event handler in `useRoomTimeline.ts` must be extended to pass `msgtype`, `mediaUrl` (mxc), `mediaInfo`, and `fileName` through.
- **react-markdown is not the right tool for media.** For `m.image` and `m.file` events, bypass react-markdown entirely — branch on `message.msgtype` at the top of the body rendering block and render JSX directly.

### Message Editing/Deletion: Key Technical Details

- **Edit event shape:** `{ type: "m.room.message", content: { "m.relates_to": { rel_type: "m.replace", event_id: "<original>" }, "m.new_content": { msgtype: "m.text", body: "<new>" }, body: "* <new>" } }`. The `body` field with `* ` prefix is for non-supporting clients.
- **Server-side aggregation:** Synapse returns edited events with content already merged. The original event in the timeline will have `unsigned.relations` containing the most recent edit. Real-time edits arriving via sync must be detected by checking `event.getContent()['m.relates_to']?.rel_type === 'm.replace'` — call `updateMessage()` on the store, not `addMessage()`.
- **Redaction handling:** `RoomEvent.Redaction` fires on the client (subscribed separately from `RoomEvent.Timeline`). Use `event.getAssociatedId()` to get the target event ID. The store action should set `isRedacted: true` and replace `body` with `[message deleted]` rather than removing the message from the array.
- **Power level gate for admin delete:** Use `room.currentState.maySendRedactionForEvent(event, userId)` — this is the correct SDK method, not a raw power level comparison.

### Runner Dossier: Key Technical Details

- **Global profile:** `client.setDisplayName(name)`, `client.setAvatarUrl(mxcUri)`. Read back: `client.getProfileInfo(userId)` returns `{ displayname, avatar_url }` — async HTTP call.
- **Own account data:** `net.shadowrun.runner_dossier` stores `{ handle: string, role: string, bio: string }`. This namespace follows project convention (`net.shadowrun.*`) to avoid collisions with Matrix SDK internal namespaces (`m.direct`, `m.push_rules`, etc.).
- **Read own dossier:** `client.getAccountData("net.shadowrun.runner_dossier")?.getContent()` — sync, from SDK store after first sync. Account data round-trips through the sync loop. Do not read immediately after `setAccountData()` — read from optimistic local state or wait for next sync.
- **TypeScript typing:** `setAccountData<K>` is strongly typed to known event types. Custom namespace requires a type cast: `(client.setAccountData as (type: string, content: Record<string, unknown>) => Promise<void>)("net.shadowrun.runner_dossier", data)`.
- **Display name in member panel after change:** Listen for `RoomMemberEvent.Name` event to refresh the member panel. Own messages in the timeline already show the old `senderName` snapshot — resolve live from `getMatrixClient()?.getUser(ownUserId)?.displayName` for own messages at render time.

### Admin Dashboard: Key Technical Details

- **New dependency:** `react-router-dom@^6` — not currently installed (`package.json` has no router). Install with `npm install react-router-dom@^6`. Use v6 not v7 (v7 introduced breaking API changes in Nov 2024).
- **Admin auth check:** `GET /_synapse/admin/v1/server_version` with `Authorization: Bearer <accessToken>`. HTTP 200 = server admin, HTTP 403 = not admin. This endpoint is lightweight, requires no parameters, and clearly indicates server admin status.
- **Base URL:** Admin endpoints use `<homeserverUrl>/_synapse/admin/`. Pull `homeserverUrl` from auth-store (same env config the Matrix client uses). Pass the current access token as `Authorization: Bearer <token>`. Use native `fetch()` — not `client.http.authedRequest()` (that prepends `/_matrix/client/v3`).
- **User endpoints:**
  - List: `GET /_synapse/admin/v2/users?guests=false&limit=100`
  - Details: `GET /_synapse/admin/v2/users/<encodedUserId>` (URL-encode `@user:server`)
  - Password reset: `POST /_synapse/admin/v1/reset_password/<encodedUserId>` body `{ "new_password": "...", "logout_devices": true }`
  - Deactivate: `POST /_synapse/admin/v1/deactivate/<encodedUserId>` body `{ "erase": false }`
  - Suspend: `PUT /_synapse/admin/v1/suspend/<encodedUserId>` body `{ "suspend": true }`
- **Room endpoints:**
  - List: `GET /_synapse/admin/v1/rooms`
  - Delete: `DELETE /_synapse/admin/v1/rooms/<encodedRoomId>` (synchronous v1) or `POST /_synapse/admin/v2/rooms/<roomId>/delete` (async v2, requires polling `delete_status`)
- **Room creation is NOT Admin API.** Use `client.createRoom()` — standard Matrix. Embed `net.shadowrun.room_type` in `initial_state` to avoid a second round-trip.
- **Room type change is NOT Admin API.** `client.sendStateEvent()` — standard Matrix.
- **CORS:** Browser `fetch()` to `/_synapse/admin/` requires CORS headers on that path. Synapse's built-in CORS covers `/_matrix/*` but not necessarily `/_synapse/*`. Verify browser access to `/_synapse/admin/v1/server_version` before any admin UI work begins. If blocked, add CORS to the proxy config.

---

## Sources

- Matrix Client-Server API Specification: https://spec.matrix.org/v1.11/client-server-api/
- MSC2676 (Message Editing specification): https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/2676-message-editing.md
- MSC3916 (Authenticated Media specification): https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/3916-authentication-for-media.md
- Synapse User Admin API: https://matrix-org.github.io/synapse/latest/admin_api/user_admin_api.html
- Synapse Room Admin API: https://matrix-org.github.io/synapse/latest/admin_api/rooms.html
- matrix-js-sdk type definitions: `node_modules/matrix-js-sdk/lib/client.d.ts` (verified directly)
- matrix-js-sdk ImageInfo type reference: https://matrix-org.github.io/matrix-js-sdk/interfaces/types.ImageInfo.html
- Matrix v1.16 release notes (MSC4133 custom profile fields): https://matrix.org/blog/2025/09/17/matrix-v1.16-release/
- Synapse Admin API overview: https://matrix-org.github.io/synapse/latest/usage/administration/admin_api/
- react-router-dom v6 documentation: https://reactrouter.com/

---

*Feature research for: ShadowrunMatrixClient v1.1 — Content, Profiles and Admin*
*Researched: 2026-02-23 (updated with cross-file consistency fixes)*
