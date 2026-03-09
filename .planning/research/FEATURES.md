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

---
---

# Feature Research — v1.2 Addendum: Runner Sheets and Dice

**Domain:** In-app tabletop RPG character sheets and dice rolling — Shadowrun 5e and 6e
**Researched:** 2026-03-06
**Confidence:** MEDIUM (SR5/SR6 rules well-established in community; official PDFs not directly accessible; field lists cross-referenced across multiple community sources and digital implementations)

---

## Scope Note

This addendum covers **only the new v1.2 features**: SR5/SR6 character sheet data model, dice mechanics, dice roll display format, cross-user sheet access, and GM designation. Existing v1.1 features are not reconsidered. The sheet backend (CouchDB + Node middleware) is architecture scope, not feature scope — this file focuses on what the UI must expose and what data fields the schema must contain.

---

## SR5 vs SR6 System Overview

### Shared Foundation (Both Editions)

Both editions use a **d6 dice pool** system:
- Pool = Attribute + Skill (+ modifiers)
- Each die showing **5 or 6** = 1 hit
- **Glitch:** More than half the dice in the pool show 1s (e.g., 3+ ones on a 5-die pool)
- **Critical Glitch:** Glitch condition AND zero hits rolled
- Tests succeed by meeting or beating a threshold number of hits; opposed tests compare hit totals

### SR5 Limits (edition-specific)

Limits cap the maximum number of hits that count from any roll:
- **Physical Limit** = `floor((STR×2 + BOD + REA) / 3)` (round up)
- **Mental Limit** = `floor((LOG×2 + INT + WIL) / 3)` (round up)
- **Social Limit** = `floor((CHA×2 + WIL + Essence) / 3)` (round up)
- Each skill is associated with one limit type; excess hits above the limit are discarded
- Edge in SR5 can temporarily bypass limits

### SR6 Edge (edition-specific)

SR6 replaces the limits system with a fluid **Edge economy**:
- No hit caps on rolls (limits removed entirely)
- Edge is a numeric attribute with a natural maximum (typically 4–7 based on character build)
- Edge accumulates and depletes during play; players gain edge from gear advantage, situational positioning, and GM awards
- Edge is spent on a menu of actions — one expenditure per action:
  - 1 Edge: Reroll one die; add 1 to any die result
  - 2 Edge: Reroll up to 3 dice; negate one opponent's hit
  - 3 Edge: Add 1 automatic hit; add dice equal to Edge rating to pool
  - 4 Edge: Heal 1 Stun box; count 2s as glitch dice for target
  - 5 Edge: Heal 1 Physical box; make a critical glitch worse
- Gear Attack Rating vs Defense Rating comparison generates edge at start of action (if AR exceeds DR by 4+, attacker gains 1 edge; if DR exceeds AR by 4+, defender gains 1 edge)

**Implementation implication:** SR6 does not need a limit cap in the dice roller but does need an Edge tracker with spend/gain UI. SR5 needs a limit applied to the hit count before displaying the result.

---

## SR5 Complete Data Model

### Primary Attributes (8 core)

| Attribute | Abbreviation | Description | Typical Range |
|-----------|-------------|-------------|---------------|
| Body | BOD | Physical toughness, damage resistance | 1–6 (racially modified) |
| Agility | AGI | Fine motor control, ranged/melee accuracy | 1–6 |
| Reaction | REA | Reflexes, dodge, initiative contribution | 1–6 |
| Strength | STR | Melee damage, carrying capacity | 1–6 |
| Willpower | WIL | Mental fortitude, resist spells | 1–6 |
| Logic | LOG | Technical skills, hacking, knowledge | 1–6 |
| Intuition | INT | Perception, initiative contribution | 1–6 |
| Charisma | CHA | Social skills, social limit | 1–6 |

### Special Attributes (4 conditional)

| Attribute | Abbreviation | Who Has It | Notes |
|-----------|-------------|------------|-------|
| Edge | EDG | Everyone | Luck pool; 1–7; spent for rerolls and limit bypass |
| Magic | MAG | Magically Awakened only | Powers spells, adept powers; lost with essence damage |
| Resonance | RES | Technomancers only | Powers complex forms and sprites |
| Essence | ESS | Everyone | Starts at 6.0; decreases with cyberware/bioware; affects Social Limit |

**Note:** Characters who are neither Awakened nor Technomancers have Magic=0 and Resonance=0 and these fields should be hidden or shown as N/A on the sheet.

### Derived Values (SR5 only)

| Value | Formula | Notes |
|-------|---------|-------|
| Physical Condition Monitor | `8 + ceil(BOD / 2)` | Boxes of physical damage; overflow = death |
| Stun Condition Monitor | `8 + ceil(WIL / 2)` | Boxes of stun damage; overflow carries to physical at 2:1 |
| Physical Limit | `ceil((STR×2 + BOD + REA) / 3)` | Caps hits on physical-linked skill rolls |
| Mental Limit | `ceil((LOG×2 + INT + WIL) / 3)` | Caps hits on mental-linked skill rolls |
| Social Limit | `ceil((CHA×2 + WIL + Essence) / 3)` | Caps hits on social-linked skill rolls |
| Initiative | `INT + REA` (+ 1d6 per initiative pass) | Base score without dice; dice added at roll time |
| Composure | `WIL + CHA` | Social/stress resistance threshold |
| Judge Intentions | `INT + CHA` | Reading social situations |
| Memory | `LOG + WIL` | Recall threshold |
| Lift/Carry | `BOD + STR` | Encumbrance |
| Wound Modifier | `-1 per 3 boxes of damage filled` | Applied at render; not stored — computed from damage state |

### SR5 Active Skills (complete list by skill group)

**Athletics Group:** Gymnastics (AGI), Running (STR), Swimming (STR)

**Stealth Group:** Disguise (INT), Palming (AGI), Sneaking (AGI)

**Outdoors Group:** Navigation (INT), Survival (WIL), Tracking (INT)

**Firearms Group:** Automatics (AGI), Longarms (AGI), Pistols (AGI), Shotguns (AGI), Sporting Rifles (AGI)

**Close Combat Group:** Blades (AGI), Clubs (AGI), Unarmed Combat (AGI)

**Electronics Group:** Computer (LOG), Hardware (LOG), Software (LOG)

**Cracking Group:** Cybercombat (LOG), Electronic Warfare (LOG), Hacking (LOG)

**Engineering Group:** Aeronautics Mechanic (LOG), Automotive Mechanic (LOG), Industrial Mechanic (LOG), Nautical Mechanic (LOG)

**Biotech Group:** Cybertechnology (LOG), First Aid (LOG), Medicine (LOG)

**Influence Group:** Etiquette (CHA), Leadership (CHA), Negotiation (CHA)

**Con Group:** Con (CHA), Impersonation (CHA), Performance (CHA)

**Conjuring Group (Magic):** Banishing (MAG), Binding (MAG), Summoning (MAG)

**Sorcery Group (Magic):** Counterspelling (MAG), Ritual Spellcasting (MAG), Spellcasting (MAG)

**Enchanting Group (Magic):** Alchemy (MAG), Artificing (MAG), Disenchanting (MAG)

**Tasking Group (Resonance):** Compiling (RES), Decompiling (RES), Registering (RES)

**Standalone skills (no group):** Archery (AGI), Exotic Ranged Weapon (AGI), Heavy Weapons (AGI), Throwing Weapons (AGI), Diving (BOD), Free-Fall (BOD), Escape Artist (AGI), Locksmith (AGI), Perception (INT), Pilot: Aerospace (REA), Pilot: Aircraft (REA), Pilot: Ground Craft (REA), Pilot: Walker (REA), Pilot: Watercraft (REA), Astral Combat (WIL), Assensing (INT)

**Schema implication:** Each skill record needs: `name`, `linkedAttribute`, `rating` (0–12), `specialization` (string or null), `skillGroup` (string or null), `isGrouped` (bool). Unrated skills default 0 (no training — defaulting penalty applies but is handled at roll time, not stored).

---

## SR6 Data Model Changes

### Attributes: Identical to SR5

All 8 primary attributes and special attributes carry over unchanged. The attribute names, abbreviations, and formulas are the same.

### Derived Values (SR6)

SR6 removes limits. The derived values that remain:

| Value | Formula | Notes |
|-------|---------|-------|
| Physical Condition Monitor | `8 + ceil(BOD / 2)` | Same as SR5 |
| Stun Condition Monitor | `8 + ceil(WIL / 2)` | Same as SR5 |
| Initiative | `INT + REA` | Same as SR5; limits removed from initiative |
| Composure, Judge Intentions, Memory, Lift/Carry | Same formulas as SR5 | Unchanged |
| **Edge (current/max)** | Max set at character creation; current tracked dynamically | New: Edge is a spendable resource, not just a rating |

**Physical Limit, Mental Limit, Social Limit are removed in SR6.** They should not appear on SR6 sheets. The edition flag in the data model determines which derived values to calculate and display.

### SR6 Skills (consolidated, ~19 total)

SR6 collapses the ~70 SR5 individual skills into 19 broader skills. Each SR6 skill covers what was a skill group in SR5:

| SR6 Skill | Linked Attribute | Covers (SR5 equivalent) |
|-----------|-----------------|------------------------|
| Athletics | AGI | Gymnastics, Running, Swimming, and physical movement |
| Stealth | AGI | Sneaking, Disguise, Palming |
| Outdoors | INT | Navigation, Survival, Tracking |
| Firearms | AGI | Pistols, Automatics, Longarms, Shotguns |
| Close Combat | AGI | Blades, Clubs, Unarmed Combat |
| Exotic Weapons | AGI | Exotic Ranged/Melee weapons |
| Electronics | LOG | Computer, Hardware, Software, Electronic Warfare |
| Cracking | LOG | Cybercombat, Hacking |
| Engineering | LOG | All mechanic skills, armorer |
| Biotech | LOG | First Aid, Medicine, Cybertechnology |
| Influence | CHA | Etiquette, Leadership, Negotiation, Con, Performance |
| Con | CHA | Con, Impersonation, Performance (sometimes merged into Influence) |
| Perception | INT | Perception (standalone) |
| Piloting | REA | All pilot skills |
| Conjuring | MAG | Summoning, Binding, Banishing |
| Sorcery | MAG | Spellcasting, Counterspelling, Ritual Spellcasting |
| Enchanting | MAG | Alchemy, Artificing, Disenchanting |
| Astral | WIL | Astral Combat, Assensing |
| Tasking | RES | Compiling, Decompiling, Registering |

**Schema implication:** The skill list is edition-dependent. The data model should store `edition: "SR5" | "SR6"` at the sheet level and serve the appropriate skill set. Do not conflate SR5 and SR6 skill records in the same schema — they have different cardinality and different grouping.

### SR6 Gear Fields: Attack Rating and Defense Rating

SR6 replaced the SR5 Damage/AP/Availability gear model with simpler fields:

| Field | SR5 Equivalent | Notes |
|-------|---------------|-------|
| Attack Rating (AR) | Damage + AP | Ranges: Close/Near/Medium/Far — weapon has different AR at each range |
| Defense Rating (DR) | Armor value | Cumulative from worn armor and cyberware |

For the sheet, each weapon entry in SR6 needs: `name`, `attackRating` (object with close/near/medium/far values), `availability`, `cost`, `notes`.

---

## Gear and Augmentation Fields

### Weapons (both editions)

| Field | SR5 | SR6 |
|-------|-----|-----|
| Name | yes | yes |
| Damage value | `xP` or `xS` format | removed (replaced by AR) |
| AP (Armor Penetration) | yes | removed |
| Attack Rating | n/a | yes (4-value by range) |
| Accuracy / limit override | yes (weapon accuracy) | removed |
| Mode (SA/BF/FA) | yes | yes |
| Recoil compensation | yes | yes |
| Availability | yes | yes |
| Cost (nuyen) | yes | yes |
| Modifications | yes | yes |

### Armor (both editions)

| Field | SR5 | SR6 |
|-------|-----|-----|
| Name | yes | yes |
| Armor value | yes | removed (contributes to Defense Rating) |
| Defense Rating bonus | n/a | yes |
| Availability | yes | yes |
| Modifications | yes | yes |

### Cyberware / Bioware

| Field | Both Editions |
|-------|--------------|
| Name | yes |
| Grade (Standard/Alpha/Beta/Delta) | yes |
| Essence cost | yes |
| Rating | yes (if applicable) |
| Notes / active status | yes |

**Essence tracking:** Starts at 6.0; each installed piece reduces it. Social Limit (SR5) is recalculated whenever Essence changes. Must display to 2 decimal places. Current Essence = 6.0 - sum(all installed cyberware/bioware essence costs).

---

## Condition Monitors (Damage Tracking)

Both editions use the same damage model:

| Track | Boxes | Overflow |
|-------|-------|----------|
| Physical | `8 + ceil(BOD/2)` | Excess from Stun (2:1 ratio) and Physical overflow = death |
| Stun | `8 + ceil(WIL/2)` | Overflow carries to Physical at 2:1 |

- Filled boxes are checked off; each 3 filled = -1 wound modifier to all actions
- Wound modifier is derived, not stored — compute at render: `floor(total_filled / 3) * -1`

**UI implication:** Condition monitors render as clickable checkbox grids. Clicking a box toggles damage. The current damage state (array of checked box indices or a single integer count) is stored, not the derived wound modifier.

---

## Dice Roll System

### SR5 Roll Mechanics — Complete Logic

```
Input:
  pool      = number of d6s to roll (Attribute + Skill + modifiers)
  limit     = Physical, Mental, or Social (from linked skill type)
  threshold = 0 (for free hits) or N for a threshold test

Roll:
  results = array of N random d6 values (1–6)

Calculate:
  hits          = count(results where value >= 5)
  ones          = count(results where value == 1)
  is_glitch     = ones > floor(pool / 2)
  is_crit_glitch = is_glitch && hits == 0
  applied_hits  = min(hits, limit)   // limit cap
  net_hits      = applied_hits - threshold  // success margin

Display:
  - All dice values shown (sorted or unsorted)
  - Hits highlighted (5s and 6s in one color)
  - 1s highlighted (in warning/red color)
  - applied_hits shown (with notation if capped by limit)
  - Glitch warning shown if is_glitch
  - Critical glitch warning shown if is_crit_glitch
  - Net hits shown if threshold > 0
```

### SR6 Roll Mechanics — Complete Logic

```
Input:
  pool      = number of d6s to roll (same composition as SR5)
  threshold = 0 or N (no limit parameter — limits removed)
  edge_spent = number (if player spent edge on this roll)

Roll:
  results = array of N random d6 values (1–6)

Calculate:
  hits          = count(results where value >= 5)
  ones          = count(results where value == 1)
  is_glitch     = ones > floor(pool / 2)
  is_crit_glitch = is_glitch && hits == 0
  // No limit cap applied
  net_hits      = hits - threshold

Display:
  - Same dice display as SR5
  - No "limited by X" notation (no limit exists)
  - Edge current value shown (if spent, show new value)
  - Glitch and critical glitch same as SR5
```

### Dice Roll Result Display Format

A roll result posted to chat should contain all of the following in a single structured message:

```
[DICE ROLL] Pistols + Agility  (pool: 9, limit: 5)
▌ Results: 6 3 5 1 2 5 1 4 6
▌ Hits: 4  |  1s: 2  |  Pool: 9
▌ Limit applied: 4 hits (limit 5 — not capped)
▌ GLITCH — more than half the dice showed 1s
▌ Net: 4 hits vs threshold 3 → SUCCESS (+1)
```

For a critical glitch:
```
[DICE ROLL] Hacking + Logic  (pool: 5, limit: 4)
▌ Results: 1 1 3 1 2
▌ Hits: 0  |  1s: 3  |  Pool: 5
▌ !! CRITICAL GLITCH — zero hits, majority ones
```

**SR6 variant** (no limit line, shows edge if spent):
```
[DICE ROLL] Firearms + Agility  (pool: 9)
▌ Results: 6 3 5 1 2 5 1 4 6
▌ Hits: 4  |  1s: 2  |  Pool: 9
▌ Edge spent: 1  |  Edge remaining: 3
```

**CRT terminal aesthetic:** Use phosphor green for the header, dim green for result lines, bright green for hit dice, amber/yellow for 1s, red bold for GLITCH/CRITICAL GLITCH. Matrix event type: `net.shadowrun.dice_roll`.

---

## Feature Landscape

### Table Stakes (Users Expect These for an In-App Sheet)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| View own character sheet in-app | Any group tool that tracks character data must show it in the interface. Going to Chummer or a PDF to check your own Agility is not acceptable once a sheet panel exists. | MEDIUM | Panel component with tabbed sections: Attributes, Skills, Derived, Gear. Own sheet is editable; edits save to CouchDB via authenticated Node middleware. |
| Edit own sheet attributes and skills | Sheet data changes after every session (karma spends, augmentations). Manual data entry must be fast and reliable. | MEDIUM | Inline number inputs for attribute ratings, clamped to valid range (1–racial max). Skill list with rating inputs and optional specialization text. Autosave or explicit save button. |
| Dice roll from any skill | Clicking a skill should produce a roll — this is the core RPG interaction. Opening a separate dice app to roll breaks immersion. | HIGH | Click handler on each skill row → dice roll dialog pre-populated with pool (Attribute + Skill rating). |
| Dice roll dialog with pool preview | Player needs to see the pool before rolling and add situational modifiers. | MEDIUM | Modal or inline dialog: shows calculated pool (e.g., "Pistols 4 + AGI 5 = 9 dice"), +/- buttons for boni/mali (wound modifier auto-applied from sheet), roll button. |
| Post roll result to current chat room | The roll must be visible to all players. A private roll that only you see is useless for a trust-based RPG group. | MEDIUM | On roll confirm, send Matrix event `net.shadowrun.dice_roll` to current room with structured result. Must render as a rich message in chat timeline. |
| Hits / glitch / critical glitch display | These are the three outcomes of every SR roll. Missing any of them means the result is incomplete. | MEDIUM | All three must be computed and displayed in the chat post. Glitch and critical glitch shown as prominent colored warnings. |
| View other runners' sheets (read-only) | Party coordination requires knowing allies' capabilities. "Can Ghost pick that lock?" needs a visible Locksmith rating. | MEDIUM | Any room member can open any other member's sheet in read-only mode. No edit controls rendered. Triggered from member panel click → sheet view. |
| Edition selection (SR5 vs SR6) | Groups play one edition or the other; the dice math and sheet fields differ. A sheet for the wrong edition is unusable. | LOW | Per-sheet `edition` field set at sheet creation. Determines which derived values and skill set to show. Cannot be changed after creation without data migration. |

### Differentiators (Competitive Advantage)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Condition monitor as clickable grid | Clicking boxes to track damage is tactile and immediate — far better than typing numbers. Standard in every quality VTT implementation. | MEDIUM | Grid of checkboxes rendered from derived box count. Click to toggle. Current filled count stored, wound modifier computed. SR5 and SR6 use same formula. |
| Wound modifier auto-applied to roll | Forgetting wound penalties is a common error at the table. Auto-applying them to the roll pool removes a source of mistakes and player frustration. | LOW | At roll dialog build time, compute current wound modifier from damage state and subtract from displayed pool. Show the breakdown: "Pistols 4 + AGI 5 – 1 wound = 8 dice". |
| SR5 limit auto-applied and shown | Limit capping is easy to forget. Showing it in the roll result (and visually distinguishing capped from uncapped hits) prevents disputes. | LOW | Compute and display in roll result. Show both raw hits and applied hits when they differ: "6 hits, limited to 5". |
| SR6 Edge tracker with spend/gain UI | Edge is the primary tactical resource in SR6; it changes every round. An inline tracker with +/– buttons is essential for the edition. | MEDIUM | Persistent counter in sheet header. Spend edge: decrement. Gain edge: increment (capped at max). Edge spent on a roll decremented before posting result. |
| GM can edit any sheet | GMs make corrections, apply consequences, award improvements. Without GM edit access, the GM has to ask players to make their own corrections. | MEDIUM | GM designation stored per room in backend. If current user is GM for current room, sheet renders in edit mode for any user's sheet. Non-GM users see read-only for others. |
| Specialization bonus shown in pool | SR5/SR6 specializations give +2 dice. A specialization indicator on a skill row that auto-adds the bonus when selected prevents forgetting the bonus. | LOW | Skill row toggle: select specialization → pool auto-adds 2. Specialization name shown in roll post. |
| Archetype/role display | Showing "Street Samurai" or "Decker" next to the runner's name on their sheet makes party roles legible at a glance. | LOW | Read from existing `net.shadowrun.runner_dossier` account data (`role` field). Display in sheet header. No new data storage needed. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Full character creation / point-buy builder | Having a full chargen tool in-app would be convenient | Chargen is a separate problem domain with complex validation (priority tables, karma math, racial modifiers, quality interactions). Building it is 10x the scope of a sheet viewer. Chummer5 and OMAE already exist for this. | Import sheet data from Chummer (JSON export) or enter manually. Sheet is a record of a built character, not a builder. |
| Automatic combat resolution | "Roll attack AND defense AND compare in one button" | Two-party mechanics require simultaneous input from attacker and defender. Automating this creates a pacing/control problem (who presses the button?). | Roll dice individually per actor; GM adjudicates hits vs defense verbally as normal. |
| Spell list / adept power list full management | Mages and adepts have complex spell lists with Force ratings | Spell management is deep domain logic with interactions (drain, sustaining, counterspelling). A simple text/notes section covering magic gear is sufficient. | Store spells as a text notes field or a simple name+rating list. Full spell resolution stays at the table. |
| Karma / nuyen ledger with full transaction history | Audit trail for character advancement | High complexity, low value — the GM and players track advancement informally in a private trusted group. | Store current karma available + total earned + current nuyen as simple integers on the sheet. |
| Initiative tracking / combat turn order | Centralizing initiative in the client | Requires real-time synchronization across all clients, conflict resolution, GM override. Significantly out of scope. | Roll initiative as a dice roll posted to chat; GM tracks order verbally or on a separate notepad. |
| Auto-calculations for all weapon stats | Compute DV, modified recoil, etc. | Requires a full weapon database with all SR5/SR6 gear tables. Maintaining accuracy over edition errata is unsustainable. | Store weapon stats as typed-in values. Players enter the numbers from their book/Chummer sheet. |

---

## Feature Dependencies

```
[Character Sheet Service — CouchDB + Node middleware]
    └──required by──> [View Own Sheet]
    └──required by──> [Edit Own Sheet]
    └──required by──> [View Other Runners' Sheets]
    └──required by──> [GM Edit Any Sheet]
    └──required by──> [Condition Monitor tracking]
    └──required by──> [Edge tracker (SR6)]

[Sheet Panel — SheetPanel component]
    └──required by──> [Dice Roll Dialog]  (needs attribute/skill values to build pool)
    └──required by──> [Wound Modifier Auto-Apply]  (reads damage state)
    └──required by──> [Condition Monitor UI]
    └──required by──> [Edge tracker UI (SR6)]

[Dice Roll Dialog — DiceRollDialog component]
    └──required by──> [Post Roll Result to Chat]
    └──requires──> [Sheet Panel data]  (pool construction)
    └──requires──> [SR5/SR6 dice math logic]

[SR5/SR6 dice math — pure function module]
    └──required by──> [Dice Roll Dialog]
    └──required by──> [Roll Result Chat Message renderer]
    └──required by──> [Glitch / Critical Glitch detection]

[Matrix event type net.shadowrun.dice_roll]
    └──required by──> [Post Roll Result to Chat]
    └──required by──> [Roll Result Chat Message renderer]  (incoming events)
    └──requires──> [Chat timeline handler extended]  (to render new event type)

[GM designation per room — backend storage]
    └──required by──> [GM Edit Any Sheet]
    └──required by──> [Sheet Panel edit mode gating]

[Edition flag (SR5/SR6) — per sheet]
    └──required by──> [Limit calculation (SR5 only)]
    └──required by──> [Edge tracker (SR6 only)]
    └──required by──> [Correct skill list rendering]
    └──required by──> [Dice roll dialog limit/edge display]
```

### Dependency Notes

- **The dice math module must be edition-aware.** SR5 rolls apply a limit to the hit count; SR6 rolls do not. Pass `edition` and `limit` (or `null` for SR6) into the roll function. The function returns a structured result object consumed by both the dialog and the chat post formatter.

- **Roll result must post to current room.** The dice roll dialog needs to know which Matrix room is currently active. Pull from the room store (already in Zustand). The Matrix send call uses the existing messaging infrastructure — same `client.sendEvent()` pattern as other custom events.

- **Cross-user sheet access requires the middleware to enforce permissions.** The Node/CouchDB middleware must:
  - Allow any authenticated user to READ any sheet in a room they belong to
  - Restrict WRITE to the sheet owner and designated GM for that room
  - Store GM designation per `roomId → userId` mapping (not per-sheet — GM role is room-scoped)

- **Condition monitor state is write-heavy.** Every time a player takes damage, a CouchDB write fires. Design the schema so damage state is a small sub-object, not the entire sheet. Consider debouncing writes (500ms) to avoid flooding on rapid box-ticking.

- **SR5 Social Limit depends on Essence.** When cyberware is added/removed and Essence changes, Social Limit must recompute. Derive at render time from current sheet values; do not store derived values in the database.

- **The dice roll dialog must be launchable without a sheet.** Some players may not have a sheet created yet, or may want to roll a quick pool without a character. Provide a "freeform" roll path: enter pool size and limit manually, no sheet required. This also unblocks testing the dice system before sheet persistence is built.

---

## MVP Definition

### Launch With (v1.2 — all of these)

**Sheet Backend:**
- [ ] CouchDB + Node middleware, containerized alongside Synapse — sheet data persistence
- [ ] Matrix token auth on middleware — same credentials as chat, no new login
- [ ] Per-sheet `edition` field — determines skill list and derived value rendering

**Sheet Panel:**
- [ ] Primary attributes (8 core) — view and edit own sheet
- [ ] Special attributes (Edge/Magic/Resonance/Essence) — conditionally shown
- [ ] SR5: Physical/Mental/Social limits computed and displayed
- [ ] SR6: Edge tracker with current/max display and +/– spend/gain controls
- [ ] Skills list with rating and specialization — own sheet editable
- [ ] Physical and Stun condition monitors as clickable grids
- [ ] Derived values computed and displayed (condition monitor sizes, wound modifier)
- [ ] Gear section — weapons, armor, cyberware as simple name+stats lists
- [ ] Read-only view of any room member's sheet (triggered from member panel)

**Dice Rolling:**
- [ ] Click any skill row → dice roll dialog with auto-calculated pool
- [ ] Boni/mali modifier input in dialog — wound modifier auto-applied from sheet
- [ ] SR5: limit auto-applied, shown in dialog and result
- [ ] SR6: no limit cap; edge spent shown
- [ ] Hits / glitch / critical glitch computed and displayed
- [ ] Post full result to current room as `net.shadowrun.dice_roll` Matrix event
- [ ] Roll result renders as rich chat message with CRT aesthetic

**Access Control:**
- [ ] GM designation per room stored in backend
- [ ] GM can edit any sheet in rooms where they are designated GM
- [ ] Non-GM users see read-only for sheets they do not own

### Add After Validation (v1.2.x)

- [ ] Freeform roll dialog (pool + limit entered manually, no sheet required) — unblocks ad-hoc rolls
- [ ] Initiative roll shortcut (INT + REA + 1d6 for SR5, same for SR6) — common table action
- [ ] Clickable attribute cells → roll against attribute-only pool — useful for raw resistance tests
- [ ] SR6 Attack Rating / Defense Rating comparison for edge generation — tactical edge tracking

### Future Consideration (v2+)

- [ ] JSON import from Chummer5 export — would eliminate manual data entry for SR5 sheets
- [ ] Dice roll history log per character — audit of past rolls
- [ ] Custom roll presets (save "Stealth + AGI + specialization" as a named button) — QoL after the system is stable

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| SR5/SR6 dice math module | HIGH (foundation) | LOW | P1 |
| Freeform dice roll dialog | HIGH | LOW | P1 (can ship before sheet is built) |
| Post roll result to chat | HIGH | LOW | P1 |
| Sheet backend (CouchDB + middleware) | HIGH (foundation) | HIGH | P1 |
| Sheet panel — attributes + skills (own) | HIGH | MEDIUM | P1 |
| Condition monitor grids | HIGH | MEDIUM | P1 |
| Read-only sheet view for others | HIGH | LOW | P1 (once own sheet works) |
| SR5 limits — computed + applied | HIGH | LOW | P1 |
| SR6 Edge tracker | HIGH (SR6 groups) | LOW | P1 |
| GM designation + edit access | MEDIUM | MEDIUM | P1 |
| Wound modifier auto-apply to pool | MEDIUM | LOW | P1 |
| Gear section (weapons/armor/cyber) | MEDIUM | MEDIUM | P1 |
| Glitch / critical glitch detection | HIGH | LOW | P1 |
| Initiative roll shortcut | MEDIUM | LOW | P2 |
| Attribute-click roll (no skill) | LOW | LOW | P2 |
| SR6 AR vs DR edge generation | LOW | MEDIUM | P3 |
| Chummer JSON import | HIGH | HIGH | P3 (separate project) |
| Roll history log | LOW | MEDIUM | P3 |

**Priority key:**
- P1: Must have for v1.2 launch
- P2: Add if time allows, no new phase needed
- P3: Defer to v2

---

## Competitor / Reference Feature Analysis

| Feature | Foundry VTT (SR6 system) | Roll20 SR5 Sheet | This Client's Approach |
|---------|--------------------------|------------------|------------------------|
| Attribute display | Full sheet with derived values | Form-fillable sheet | Tabbed panel inside existing Matrix client UI |
| Skill roll | Click skill → auto-roll dialog | Macro-based rolls | Click skill row → pre-populated dialog → post to Matrix room |
| Condition monitors | Clickable boxes, updates sheet | Checkbox grid | Same clickable grid pattern; state persists to CouchDB |
| Glitch detection | Automated in roll output | Partially automated (Roll20 has limitations with conditional formatting) | Fully computed in pure function; displayed in rich chat message |
| Limits (SR5) | Applied automatically | Applied but requires correct sheet data | Derived from attributes, auto-applied in roll logic |
| Edge (SR6) | Tracker with spend actions | Sheet field only | +/– tracker with roll integration; spend recorded in roll post |
| Cross-user access | GM and player roles per system | All players see all sheets | Room-scoped GM designation; all members read-only, owner + GM edit |
| Storage | Local Foundry world data | Roll20 server | CouchDB behind authenticated Node middleware, co-hosted with Synapse |

---

## Sources

- SR5 Attributes and Derived Values: https://shadowrun-5th-srd.fandom.com/wiki/Attributes (MEDIUM confidence — community wiki, cross-referenced with multiple sources)
- SR5 Dice Mechanics: https://shadowrun-5th-srd.fandom.com/wiki/Dice_Mechanics (MEDIUM confidence)
- SR5 Limits: https://shadowrun-5th-srd.fandom.com/wiki/Tests_and_Limits (MEDIUM confidence)
- SR6 Edge system overview: https://www.shadowrunsixthworld.com/shadowrun-sixth-world-faq/ (MEDIUM confidence — official publisher FAQ)
- SR6 Edge actions cheat sheet: https://cheatography.com/blmage/cheat-sheets/shadowrun-edge-actions/ (LOW confidence — community-authored)
- SR6 skill list: https://www.shadowrunsixthworld.com/skill-sets/ (MEDIUM confidence — official publisher site)
- SR5→SR6 skill mapping: https://forums.shadowruntabletop.com/index.php?topic=29918.0 (LOW confidence — community forum)
- SR6 Attack Rating / Defense Rating changes: cohost.org/Jama/post/1297556-sr5e-6e-changes (LOW confidence — single community post, cross-referenced with forum discussion)
- SR5 condition monitors / wound modifiers: http://projects.dungeonsanddecimals.com/websites/shadowrun/Combat/damageAndHealing.html (LOW confidence — community reference)
- Chummer5a (SR5 digital character tool, open source reference): https://github.com/chummer5a/chummer5a (MEDIUM confidence — well-maintained open source project, verifiable field names)
- Foundry VTT SR6 system (digital implementation reference): https://foundryvtt.com/packages/shadowrun6-eden (MEDIUM confidence)
- Roll20 SR6 dice macro with glitch detection: https://app.roll20.net/forum/post/8771370/ (LOW confidence — community implementation, shows standard display pattern)

---

*Feature research for: ShadowrunMatrixClient v1.2 — Runner Sheets and Dice*
*Researched: 2026-03-06*
