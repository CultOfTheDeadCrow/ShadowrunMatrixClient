# Architecture Research

**Domain:** Cyberpunk Matrix Chat Client — v1.1 Feature Integration
**Researched:** 2026-02-23
**Confidence:** HIGH (based on direct codebase inspection + matrix-js-sdk v41 type definitions + Synapse Admin API docs)

---

## Note on Scope

This document supersedes the v1.0 architecture document. v1.0 shipped. This document addresses the v1.1 integration question: where do the three new feature clusters plug into the existing architecture, how do they connect, and in what order should they be built given dependencies.

Three feature clusters:

1. **Media** — image/file upload in composer, inline rendering in MessageItem, message edit (`m.replace` relation), message delete (`m.redact`)
2. **Runner Dossier** — edit Matrix profile (displayName, avatarUrl via media upload), custom account data (handle, role, bio), profile view accessible from MemberPanel
3. **Admin Dashboard** — separate `/admin` route, room management via Matrix API, user management via Synapse Admin API v2

---

## Existing Architecture (v1.0 shipped)

Verified by direct source inspection, February 2026.

```
App.tsx (routing — conditional render, NO router library)
    │
    ├─ TabBlockedScreen (multi-tab guard)
    ├─ LoginScreen (unauthenticated)
    ├─ SyncScreen (initial sync)
    └─ AppLayout (authenticated + synced)
            │
            ├─ RoomList (sidebar)
            ├─ ChatView (text + voice rooms) [includes MemberPanel]
            ├─ ForumView (forum rooms)
            ├─ VoiceBar (always mounted)
            ├─ VoicePeerPanel (voice session only)
            ├─ StatusBar
            └─ ConnectionOverlay

State Layer (Zustand stores):
  auth-store     → accessToken, userId, deviceId, homeserverUrl, isAuthenticated
  connection-store → isInitialSync, syncState
  room-store     → rooms[], activeRoomId, unreadRooms
  message-store  → messagesByRoom{}, sentEventIds
  forum-store    → forum thread state
  voice-store    → peer connections, session state
  presence-store → ownPresence, isMemberPanelVisible

Hooks (src/hooks/):
  useRoomTimeline.ts    → RoomEvent.Timeline listener, bridges SDK to message-store
  useMatrixClient.ts    → client lifecycle
  useScrollPagination.ts → backward pagination on scroll-to-top
  useVoiceSession.ts    → WebRTC session management
  useAmbientGlitch.ts   → random glitch on interactive elements
  useGlitchHover.ts     → glitch on hover (requires data-text attribute)
  useCRTToggle.ts       → CRT scanline toggle + localStorage
  useAutoScroll.ts      → auto-scroll to bottom on new messages
  useMultiTabDetection.ts → prevents duplicate tabs
  useSyncState.ts       → sync state management
  (others in src/components/chat/ — co-located hooks)

Lib Layer (src/lib/matrix/):
  auth.ts      → login, logout
  client.ts    → singleton MatrixClient (createMatrixClient, getMatrixClient, destroyMatrixClient)
  messaging.ts → sendTextMessage, loadInitialTimeline
  presence.ts  → getUserPresence, getRoomMembersWithPresence
  sync.ts      → sync loop management
  threading.ts → forum thread logic

Types (src/types/):
  matrix.d.ts  → MatrixSessionData, SyncStatus, RoomType, MessageStatus, DisplayMessage
  presence.ts  → PresenceState, MemberWithPresence
```

**Key architectural invariants established in v1.0:**

- `getMatrixClient()` singleton — all lib functions call this to get the client; components never import from sdk directly
- Zustand stores are the source of truth for UI state; SDK objects (Room, MatrixEvent, RTCPeerConnection) are never stored in Zustand
- CSS Modules only — no Tailwind, no CSS-in-JS
- All Matrix API calls go through `src/lib/` — never directly from components
- `useRoomTimeline` hook is the real-time event bridge from SDK to message-store
- `react-router-dom` is NOT installed (confirmed from package.json)

---

## Integration Map: Where Each Feature Cluster Plugs In

### Cluster 1: Media (image/file upload, inline rendering, edit, delete)

**New lib file** `src/lib/matrix/media.ts`:
- `uploadMedia(file: File): Promise<string>` — calls `client.uploadContent(file, { type: file.type })`, returns `result.content_uri` (mxc:// URI)
- `mxcToHttp(mxcUrl: string): string | null` — wraps `client.mxcUrlToHttp(mxcUrl)` for rendering HTTP URLs

Note on SDK types: `client.uploadContent()` returns `Promise<UploadResponse>` where `UploadResponse.content_uri: string`. The mxc URI is accessed as `result.content_uri`. `client.mxcUrlToHttp()` returns `string | null` — always null-check before use in img src.

**Additions to `src/lib/matrix/messaging.ts`** (extends existing file):
- `sendImageMessage(roomId, mxcUrl, info): Promise<ISendEventResponse>` — sends `msgtype: 'm.image'`
- `sendFileMessage(roomId, mxcUrl, filename, mimeType, size): Promise<ISendEventResponse>` — sends `msgtype: 'm.file'`
- `editMessage(roomId, targetEventId, newBody): Promise<ISendEventResponse>` — sends `m.replace` relation event
- `deleteMessage(roomId, eventId): Promise<ISendEventResponse>` — calls `client.redactEvent(roomId, eventId)`

Note on `redactEvent` in SDK v41: the method has two overloads. Use the shorter form: `client.redactEvent(roomId, eventId)` — this maps to the `(roomId, eventId, txnId?, opts?)` overload. Do NOT accidentally use the `(roomId, threadId, eventId)` form unless redacting inside a thread.

**Modified: `src/types/matrix.d.ts`** — extend `DisplayMessage` interface:
```typescript
export interface DisplayMessage {
  id: string
  body: string
  formattedBody?: string
  sender: string
  senderName: string
  timestamp: number
  status: MessageStatus
  isOptimistic: boolean
  error?: string
  // v1.1 additions:
  msgtype?: string          // 'm.text' | 'm.image' | 'm.file' (undefined = text)
  mediaUrl?: string         // mxc:// URI — resolve to HTTP at render time
  mediaInfo?: {
    w?: number
    h?: number
    size?: number
    mimetype?: string
  }
  filename?: string         // for m.file download display
  isEdited?: boolean        // true when m.replace has been applied
  isRedacted?: boolean      // true when event has been redacted
}
```

**Modified: `src/stores/message-store.ts`** — add actions:
- `editMessage(roomId, eventId, newBody)` — optimistic update + SDK call + revert on failure
- `deleteMessage(roomId, eventId)` — optimistic `isRedacted=true` + SDK redactEvent + revert on failure
- `applyEdit(roomId, targetEventId, newBody)` — called by useRoomTimeline when m.replace event arrives
- `applyRedaction(roomId, eventId)` — called by useRoomTimeline when redaction arrives

**Modified: `loadInitialTimeline`** in `messaging.ts`:
- The current implementation filters `event.getType() === 'm.room.message'` — keep this
- Additionally map `m.image` and `m.file` events: populate `msgtype`, `mediaUrl` (from `event.getContent().url`), `mediaInfo`, `filename`
- Detect edit events: `event.getContent()['m.relates_to']?.rel_type === 'm.replace'` — do NOT append these; instead find the target event and apply edit + set `isEdited=true`
- Detect redacted events: `event.isRedacted()` — set `isRedacted=true`

**Modified: `src/hooks/useRoomTimeline.ts`** — real-time edit/delete handling:
- The current hook filters `event.getType() !== 'm.room.message'` and skips own sender — keep both
- Add: when `RoomEvent.Timeline` fires, also check `event.getType() === 'm.room.redaction'` (redaction events have their own type)
- For message events: check `event.getRelation()?.rel_type` — if `RelationType.Replace` (`'m.replace'`), call `applyEdit()` on target; do not append
- For redaction events: call `applyRedaction()` on the redacted event ID (`event.getContent().redacts`)

**Modified: `src/components/chat/MessageItem.tsx`**:
- Branch rendering on `message.msgtype`:
  - `'m.image'`: render `<img src={mxcToHttp(mediaUrl) ?? ''}>` with constrained dimensions and cyberpunk border (null-guard mxcToHttp return)
  - `'m.file'`: render download `<a href={mxcToHttp(mediaUrl) ?? '#'} download>` with filename and size
  - `'m.text'` or undefined: existing Markdown render (unchanged)
- Add hover-revealed edit/delete actions (visible for own messages; admins can delete any)
- Render `(edited)` indicator if `isEdited === true`
- Render `[REDACTED]` tombstone if `isRedacted === true` (suppress Markdown render)

**Modified: `src/components/chat/MessageComposer.tsx`**:
- Add hidden `<input type="file" accept="image/*,*/*">` controlled via ref
- Add attachment button that triggers `fileInputRef.current?.click()`
- Add `onPaste` handler on the textarea to detect `e.clipboardData.files` (clipboard image paste)
- Add local state: `uploadState: 'idle' | 'uploading' | 'error'`
- On file selected: `uploadMedia(file)` → returns mxc URI → then `sendImageMessage()` or `sendFileMessage()` based on `file.type.startsWith('image/')`
- Disable composer textarea during upload (prevent double-send while uploading)

No new Zustand store needed for media. Upload is transient UI state — local component state in `MessageComposer` is sufficient for progress tracking.

---

### Cluster 2: Runner Dossier (profile edit, profile view)

**New lib file** `src/lib/matrix/profile.ts`:
- `getProfile(userId: string): Promise<{ displayname?: string; avatar_url?: string }>` — wraps `client.getProfileInfo(userId)` — NOTE: SDK returns `displayname` (lowercase n) and `avatar_url` (snake_case) per Matrix spec
- `setDisplayName(name: string): Promise<void>` — wraps `client.setDisplayName(name)`
- `setAvatar(mxcUrl: string): Promise<void>` — wraps `client.setAvatarUrl(mxcUrl)`
- `getRunnerDossier(): RunnerDossierData | null` — wraps `(client.getAccountData('net.shadowrun.runner_dossier') as MatrixEvent | undefined)?.getContent()`
- `setRunnerDossier(data: RunnerDossierData): Promise<void>` — wraps raw fetch to `PUT /_matrix/client/v3/user/{userId}/account_data/net.shadowrun.runner_dossier` (see NOTE below)

**Critical SDK type constraint**: `client.setAccountData()` is typed for known event keys from `AccountDataEvents` interface. The custom key `net.shadowrun.runner_dossier` is not in that interface. TypeScript will error if called directly. Two options:
1. Cast: `(client.setAccountData as any)('net.shadowrun.runner_dossier', data)` — works but ugly
2. Use raw fetch against `PUT /_matrix/client/v3/user/{userId}/account_data/net.shadowrun.runner_dossier` with `Authorization: Bearer <token>` — cleaner, no SDK type fighting

Recommended: use raw fetch for `setRunnerDossier` (consistent with the `lib/synapse/admin.ts` pattern for non-SDK-wrapped API calls). Reading back via `client.getAccountData()` still works with a cast since it returns `MatrixEvent | undefined` for unknown keys.

**Custom account data key**: `net.shadowrun.runner_dossier` stores `{ handle: string, role: string, bio: string }`. Account data is private to the user who owns it — Matrix spec does not provide a way for other users to read another user's account data through the client-server API. This is an intentional design constraint.

**Implication for v1.1**: For viewing another runner's profile (handle, role, bio), those fields cannot come from their account data. Options:
1. Own profile edit only — other users see displayName + avatar (Matrix profile, publicly readable). Dossier fields are self-only. This is the recommended approach for v1.1.
2. Shared room state event — store dossier in a room state event (e.g., `net.shadowrun.runner_dossier.<userId>`). Visible to all room members. But room-scoped, not user-global.

**Recommended for v1.1**: Own profile edit reads/writes account data. Profile view of others shows only what `getProfileInfo()` exposes (displayname, avatar_url). Dossier fields (handle, role, bio) are self-visible in edit mode only.

**New store** `src/stores/profile-store.ts`:
- `ownProfile: RunnerProfile | null` — loaded after sync; includes displayName, avatarMxc, handle, role, bio
- `profileCache: Record<string, { displayName: string; avatarMxc?: string }>` — caches displayName + avatarMxc for other users (used by AvatarDisplay)
- `isSaving: boolean` — for save UI state
- Actions: `loadOwnProfile()`, `saveOwnProfile(data)`, `loadProfile(userId)`, `clearCache()`

**New component** `src/components/profile/RunnerDossierPanel.tsx`:
- Modal overlay panel (not a route — no router needed for this feature)
- Props: `userId: string`, `mode: 'edit' | 'view'`, `onClose: () => void`
- Edit mode (own profile only): editable fields for displayName, handle, role, bio; avatar upload
- View mode (other runner): read-only displayName and avatar only (dossier fields not shown — see constraint above)
- Avatar: shows current avatar (`mxcToHttp(avatarMxc)` with null-guard, or initials fallback), click to upload new image
- Save sequence: `setDisplayName()` then `setRunnerDossier()` (or raw fetch for dossier), optimistic update in store, revert on failure

**New component** `src/components/profile/AvatarDisplay.tsx`:
- `<AvatarDisplay userId={string} size?: "sm" | "md" | "lg" />` — reusable across all views
- On mount: check `profileCache[userId]`; if missing, call `profile-store.loadProfile(userId)`
- Renders `<img src={mxcToHttp(avatarMxc) ?? undefined}>` or initials fallback with phosphor glow border
- Fallback: first letter of displayName, styled as a terminal-aesthetic circle

**Modified: `src/components/chat/MemberPanel.tsx`**:
- Member list items (`<div className="member-item">`) become `<button>` or add `onClick`
- Clicking a member item opens `RunnerDossierPanel` in `'view'` mode for that user
- Add own-profile trigger: "[DOSSIER]" button or own member item opens panel in `'edit'` mode
- `RunnerDossierPanel` rendered in the same component tree as `ChatView` as a conditional overlay, controlled by local state: `profilePanelState: { userId: string; mode: 'view' | 'edit' } | null`
- Where to render the panel: inside `ChatView.tsx` rather than `AppLayout.tsx` — keeps the panel scoped to chat context and avoids AppLayout changes

**No changes to AppLayout.tsx needed** — `RunnerDossierPanel` can be rendered within `ChatView`'s component tree as a fixed-position overlay, the same way `MemberPanel` is conditionally rendered.

**Dependency on Cluster 1**: Avatar upload calls `uploadMedia()` from `lib/matrix/media.ts`. Build Cluster 1 first.

---

### Cluster 3: Admin Dashboard (separate route, room + user management)

**Routing change** — the app currently has no router (`react-router-dom` is NOT installed, confirmed from package.json). Admin dashboard requires a `/admin` route. Install `react-router-dom` v6.

Wrap `App.tsx` in `<BrowserRouter>` with `<Routes>`. Minimal disruption: the existing conditional logic in `App.tsx` (isDuplicate, isAuthenticated, isInitialSync) stays intact — it moves inside the default catch-all route.

```
Route /admin    → AdminLayout (admin auth guard inside, redirects to / if not admin)
Route /*        → existing App conditional flow → TabBlocked | Login | Sync | AppLayout
```

Login and SyncScreen remain as full-screen overlays outside the route content — they are initialization states, not navigable URL destinations. The existing `useMatrixClient`, `useSyncState`, `useMultiTabDetection` hooks remain at App level.

**Package to install**: `react-router-dom@^6` — use v6, NOT v7. v7 (released late 2024) introduced breaking changes (file-based routing, new data layer APIs). v6 `BrowserRouter + Routes + Route` pattern is what's needed here and is stable/well-documented.

**New lib file** `src/lib/synapse/admin.ts`:
- All functions use raw `fetch()` — NOT via the Matrix SDK (SDK does not wrap Synapse-specific admin endpoints)
- Auth: `homeserverUrl` and `accessToken` from `auth-store.getState()` — the logged-in admin's own token; Synapse enforces admin permission server-side
- `isCurrentUserAdmin(): Promise<boolean>` — `GET /_synapse/admin/v2/users/<ownUserId>` and checks `response.admin`
- `listUsers(from?: number, limit?: number): Promise<SynapseUserList>` — `GET /_synapse/admin/v2/users?from=0&limit=100`
- `deactivateUser(userId: string): Promise<void>` — `POST /_synapse/admin/v1/deactivate/<userId>` with `{ erase: false }`
- `resetPassword(userId: string, newPassword: string): Promise<void>` — `POST /_synapse/admin/v1/reset_password/<userId>` with `{ new_password: newPassword }`
- `listRooms(from?: number, limit?: number): Promise<SynapseRoomList>` — `GET /_synapse/admin/v1/rooms?from=0&limit=100`
- `deleteRoom(roomId: string): Promise<void>` — `DELETE /_synapse/admin/v1/rooms/<roomId>` with optional `{ purge: true }` body

**Create room via Matrix SDK (not Admin API)** — the Synapse Admin API has no "create room" endpoint. Use: `client.createRoom({ name, preset: 'private_chat' })` then `client.sendStateEvent(roomId, 'net.shadowrun.room_type', { type: selectedType }, '')`. Admin dashboard uses `getMatrixClient()` for this same as rest of app.

**New component** `src/components/admin/AdminLayout.tsx`:
- Top-level admin shell: sidebar tab nav (Rooms | Users), main content area
- On mount: calls `isCurrentUserAdmin()` — if false or 403, navigate to `/`
- Uses terminal aesthetic consistent with AppLayout (same CSS variable palette, monospace, phosphor green)
- No Outlet needed unless sub-routes are added — simple conditional render based on selected tab

**New component** `src/components/admin/RoomsPanel.tsx`:
- Table: room name, room type tag (from `net.shadowrun.room_type` state event), member count, actions
- Create room form: name input, type selector (text / forum / voice), submit
- On create: `getMatrixClient().createRoom()` then `sendStateEvent()` for room type, then refresh list
- On delete: `deleteRoom(roomId)` from admin lib, remove from local table state

**New component** `src/components/admin/UsersPanel.tsx`:
- Table: userId, displayName, admin badge, deactivated badge
- Per-user actions: Deactivate button (with confirm prompt), Reset Password button (prompts for new password inline)
- No user creation — accounts are pre-provisioned server-side per PROJECT.md

**No new Zustand store for admin** — admin data is transient and only needed while admin panel is open. `useState` in each panel component is sufficient. No cross-component sharing needed.

**New CSS files**:
- `src/styles/admin.css` — admin panel styles (terminal table, tab nav, confirm dialogs)
- `src/styles/profile.css` — profile panel styles (avatar, dossier fields, overlay modal)

---

## Suggested Build Order

The dependency graph determines the order. Media upload is the foundational primitive that both profile avatar and the messaging enhancements depend on. Admin is independent of media and profile.

```
Step 1: lib/matrix/media.ts  (uploadMedia, mxcToHttp)
         │
         ├─── Step 2: MessageItem inline image/file rendering
         │             └── Step 3: MessageComposer file attach + paste
         │                         └── Step 4: Message edit (m.replace)
         │                                     └── Step 5: Message delete (m.redact)
         │
         └─── Step 6: lib/matrix/profile.ts + profile-store
                       └── Step 7: RunnerDossierPanel — own profile edit
                                   └── Step 8: AvatarDisplay + MemberPanel link

[Parallel track — no deps on media or profile]
         │
         └─── Step 9:  react-router-dom install + App.tsx routing
                        └── Step 10: AdminLayout + admin auth guard
                                      ├── Step 11: RoomsPanel
                                      └── Step 12: UsersPanel
```

| Step | What to Build | Key Dependency | Why This Order |
|------|--------------|----------------|----------------|
| 1 | `lib/matrix/media.ts` | none | Foundational primitive — both image upload in chat AND avatar upload need it |
| 2 | MessageItem inline rendering | Step 1 (mxcToHttp) | Read-only first — lets you see images others send before sending works |
| 3 | MessageComposer file attach + paste | Step 1 (uploadMedia) | Sending images builds on rendering |
| 4 | Message edit (m.replace) | Steps 2+3 (message render established) | Edit logic touches same timeline handling as media; pattern is set |
| 5 | Message delete (m.redact) | Step 4 (applyEdit pattern reused for applyRedaction) | Simpler than edit; do after edit so tombstone handling is consistent |
| 6 | `lib/matrix/profile.ts` + profile-store | Step 1 (uploadMedia for avatar) | All profile CRUD in one lib before building UI |
| 7 | RunnerDossierPanel (own profile edit) | Step 6 | Edit mode first — self-profile is the primary use case |
| 8 | AvatarDisplay + MemberPanel link | Step 7 (panel exists to link to) | Wire read-only view into MemberPanel after panel is built |
| 9 | react-router-dom + App.tsx routing | none (parallel track) | Admin needs a route; install before building admin UI |
| 10 | AdminLayout + admin auth guard | Step 9 | Shell before any admin features; guard is safety-critical |
| 11 | RoomsPanel | Step 10 | Lower complexity admin feature; establishes admin API fetch pattern |
| 12 | UsersPanel | Steps 10+11 | Builds on admin fetch pattern established by RoomsPanel |

**Critical ordering constraints**:
- Step 1 (media upload) must precede Step 6 (profile) because avatar upload calls `uploadMedia()`
- Steps 9-10 (routing + guard) must precede Steps 11-12 (admin features) to ensure no admin UI is reachable without the guard
- Steps 2-5 (media in chat) can be built before or after Steps 6-8 (profile) — neither depends on the other
- Steps 9-12 (admin) can be built entirely in parallel with Steps 1-8 if two tracks are open

---

## Data Flows

### Media Upload to Image Message

```
User picks file (file input or clipboard paste)
    │
    ▼
MessageComposer.handleFileSelect(file: File)
    │  [set uploadState = 'uploading', disable textarea]
    ▼
lib/matrix/media.ts: uploadMedia(file)
    │  → client.uploadContent(file, { type: file.type })
    │  → returns UploadResponse { content_uri: 'mxc://server/mediaId' }
    │  [set uploadState = 'idle', re-enable textarea]
    ▼
lib/matrix/messaging.ts: sendImageMessage(roomId, content_uri, info)
    │  → client.sendEvent(roomId, 'm.room.message', {
    │      msgtype: 'm.image',
    │      body: file.name,
    │      url: content_uri,
    │      info: { w, h, size, mimetype }
    │    })
    ▼
useRoomTimeline fires RoomEvent.Timeline with the new event
    │  → message-store.addMessage() with msgtype='m.image', mediaUrl=content_uri
    ▼
MessageItem renders: <img src={mxcToHttp(mediaUrl) ?? ''} />
    │  [null-guard on mxcToHttp — returns string | null]
```

### Message Edit Flow

```
User clicks Edit on own message → inline edit input appears
    │
    ▼
MessageItem: calls message-store.editMessage(roomId, eventId, newBody)
    │  [optimistic: update body in store, set isEdited=true]
    ▼
lib/matrix/messaging.ts: editMessage(roomId, targetEventId, newBody)
    │  → client.sendEvent(roomId, 'm.room.message', {
    │      msgtype: 'm.text',
    │      body: '* ' + newBody,
    │      'm.relates_to': {
    │        rel_type: 'm.replace',   // RelationType.Replace
    │        event_id: targetEventId
    │      },
    │      'm.new_content': { msgtype: 'm.text', body: newBody }
    │    })
    ▼
useRoomTimeline receives m.replace event via RoomEvent.Timeline
    │  → event.getType() === 'm.room.message' AND
    │  → event.getRelation()?.rel_type === RelationType.Replace
    │  → calls message-store.applyEdit(roomId, targetEventId, newBody)
    │  → does NOT call addMessage() — edit events are never appended
```

### Message Delete (Redaction) Flow

```
User clicks Delete → confirmation dialog
    │
    ▼
MessageItem: calls message-store.deleteMessage(roomId, eventId)
    │  [optimistic: set isRedacted=true in store]
    ▼
lib/matrix/messaging.ts: deleteMessage(roomId, eventId)
    │  → client.redactEvent(roomId, eventId)
    │  → SDK overload used: redactEvent(roomId, eventId, txnId?, opts?)
    │  → NOT the thread overload: redactEvent(roomId, threadId, eventId, ...)
    ▼
useRoomTimeline receives m.room.redaction event
    │  → event.getType() === 'm.room.redaction'
    │  → calls message-store.applyRedaction(roomId, event.getContent().redacts)
    │  → marks target message isRedacted=true (not removed from array — preserves timeline)
    ▼
MessageItem renders: [REDACTED] tombstone (Markdown render suppressed)
```

### Profile Edit (Avatar Upload) Flow

```
User opens RunnerDossierPanel (edit mode) → profile-store.loadOwnProfile()
    │  → lib/matrix/profile.ts: getProfile(ownUserId) → displayname, avatar_url
    │  → lib/matrix/profile.ts: getRunnerDossier() → client.getAccountData(...)
    │
User clicks avatar → hidden file input opens → file selected
    │
    ▼
lib/matrix/media.ts: uploadMedia(avatarFile)
    │  → UploadResponse { content_uri: 'mxc://server/avatarId' }
    ▼
lib/matrix/profile.ts: setAvatar(content_uri)
    │  → client.setAvatarUrl(content_uri)
    ▼
profile-store: optimistically update ownProfile.avatarMxc
    ▼
AvatarDisplay re-renders: <img src={mxcToHttp(ownProfile.avatarMxc) ?? undefined} />
```

### Profile Edit (Fields) Flow

```
User edits displayName, handle, role, bio → clicks Save
    │
    ▼
profile-store.saveOwnProfile({ displayName, handle, role, bio })
    │  [set isSaving=true]
    │
    ├──> lib/matrix/profile.ts: setDisplayName(displayName)
    │      → client.setDisplayName(displayName)
    │
    └──> lib/matrix/profile.ts: setRunnerDossier({ handle, role, bio })
           → raw fetch: PUT /_matrix/client/v3/user/{userId}/account_data/net.shadowrun.runner_dossier
           → headers: { Authorization: `Bearer ${accessToken}`, Content-Type: 'application/json' }
           → body: JSON.stringify({ handle, role, bio })
    │
    │  Both complete → [set isSaving=false]
    │  Either fails → revert ownProfile in store, surface error in panel
    ▼
profile-store.ownProfile updated (optimistic or confirmed)
```

### Admin Auth Guard Flow

```
User navigates to /admin (or app navigates there)
    │
    ▼
AdminLayout mounts → calls lib/synapse/admin.ts: isCurrentUserAdmin()
    │  → fetch(`${homeserverUrl}/_synapse/admin/v2/users/${ownUserId}`, {
    │      headers: { Authorization: `Bearer ${accessToken}` }
    │    })
    │
    ├─ response.admin === true → render admin UI tabs
    └─ response.admin !== true OR 403 → navigate('/')
```

### Admin Room Create Flow

```
RoomsPanel: admin fills room name + selects type → clicks Create
    │
    ▼
getMatrixClient().createRoom({ name, preset: 'private_chat' })
    │  → returns { room_id }
    ▼
getMatrixClient().sendStateEvent(
    room_id,
    'net.shadowrun.room_type',
    { type: selectedType },  // 'text' | 'forum' | 'voice'
    ''  // state key (empty string for singleton state events)
)
    ▼
room-store.loadRooms(client) → refreshes sidebar room list
RoomsPanel re-fetches lib/synapse/admin.ts: listRooms() → updates table
```

---

## Component Boundary Map

### New Components

| Component | File | Responsibility |
|-----------|------|---------------|
| `RunnerDossierPanel` | `src/components/profile/RunnerDossierPanel.tsx` | Edit own profile or view another runner's public info |
| `AvatarDisplay` | `src/components/profile/AvatarDisplay.tsx` | Resolve mxc URI to HTTP, render image or initials fallback |
| `MediaMessage` | `src/components/chat/MediaMessage.tsx` | Render m.image inline or m.file as download link |
| `MessageActions` | `src/components/chat/MessageActions.tsx` | Hover-revealed edit/delete buttons for a message |
| `AdminLayout` | `src/components/admin/AdminLayout.tsx` | Admin route shell with tab nav and admin auth guard |
| `RoomsPanel` | `src/components/admin/RoomsPanel.tsx` | Room table + create/delete UI |
| `UsersPanel` | `src/components/admin/UsersPanel.tsx` | User table + deactivate/reset password UI |

### Modified Components

| Component | What Changes |
|-----------|-------------|
| `MessageItem.tsx` | Branch on msgtype for media rendering; add MessageActions on hover; show (edited) / [REDACTED] indicators |
| `MessageComposer.tsx` | Add file input, paste handler for clipboard images, upload progress state |
| `MemberPanel.tsx` | Member items become clickable; open RunnerDossierPanel; add own-profile trigger |
| `App.tsx` | Add `BrowserRouter` + `Routes`; `/admin` route renders AdminLayout; default route wraps existing conditional flow |
| `src/types/matrix.d.ts` | Extend `DisplayMessage` with msgtype, mediaUrl, mediaInfo, filename, isEdited, isRedacted |

### New Lib Files

| File | Responsibility |
|------|---------------|
| `src/lib/matrix/media.ts` | `uploadMedia()`, `mxcToHttp()` — shared primitive for chat media and profile avatars |
| `src/lib/matrix/profile.ts` | Profile get/set, runner dossier account data get/set |
| `src/lib/synapse/admin.ts` | Synapse Admin API wrapper (raw fetch, not SDK) |

### New Stores

| Store | File | Responsibility |
|-------|------|---------------|
| `profile-store` | `src/stores/profile-store.ts` | Own profile data, profile cache for other users, isSaving flag |

### Modified Stores

| Store | What Changes |
|-------|-------------|
| `message-store.ts` | Add `editMessage()`, `deleteMessage()`, `applyEdit()`, `applyRedaction()` actions; extend `loadInitialTimeline` to populate msgtype/mediaUrl/isEdited/isRedacted |

---

## Structural Changes to `src/`

```
src/
├── components/
│   ├── admin/                   [NEW folder]
│   │   ├── AdminLayout.tsx      [NEW]
│   │   ├── RoomsPanel.tsx       [NEW]
│   │   └── UsersPanel.tsx       [NEW]
│   ├── chat/
│   │   ├── ChatView.tsx         [UNCHANGED — RunnerDossierPanel renders as overlay inside it]
│   │   ├── MediaMessage.tsx     [NEW]
│   │   ├── MessageActions.tsx   [NEW]
│   │   ├── MessageComposer.tsx  [MODIFIED — file attach + paste]
│   │   ├── MessageItem.tsx      [MODIFIED — media render + edit/delete actions]
│   │   └── ... (rest unchanged)
│   ├── profile/                 [NEW folder]
│   │   ├── AvatarDisplay.tsx    [NEW]
│   │   └── RunnerDossierPanel.tsx [NEW]
│   └── ... (all existing folders unchanged)
├── lib/
│   ├── matrix/
│   │   ├── media.ts             [NEW]
│   │   ├── messaging.ts         [MODIFIED — sendImage, sendFile, editMessage, deleteMessage]
│   │   ├── profile.ts           [NEW]
│   │   └── ... (rest unchanged)
│   ├── synapse/                 [NEW folder]
│   │   └── admin.ts             [NEW]
│   └── ... (rest unchanged)
├── stores/
│   ├── profile-store.ts         [NEW]
│   ├── message-store.ts         [MODIFIED — edit/delete/applyEdit/applyRedaction]
│   └── ... (rest unchanged)
├── styles/
│   ├── admin.css                [NEW]
│   ├── profile.css              [NEW]
│   └── ... (rest unchanged)
└── types/
    └── matrix.d.ts              [MODIFIED — extend DisplayMessage]
```

---

## Synapse Admin API Auth Approach

**Verdict**: Use the logged-in user's existing access token. No separate admin token.

The Synapse Admin API requires the requester to be a Synapse admin (`admin: true` on the Synapse user record). The same `accessToken` stored in `auth-store` (from the regular Matrix login) is sent as `Authorization: Bearer <token>`. Synapse returns 403 if the user is not an admin. This is enforced server-side on every request.

**Client-side guard**: On `AdminLayout` mount, call `isCurrentUserAdmin()`. If false or receives 403, navigate to `/`. This prevents the admin UI from rendering for non-admin users. The server enforces the actual security — the client guard only prevents confusing UX.

**No env var for a separate admin token needed.** The server owner logs in normally through the existing LoginScreen. Their session token has admin API access automatically. No additional configuration required.

---

## Routing Integration Pattern

Current `App.tsx` uses inline conditional rendering — no router. Minimal change to add react-router-dom v6:

**Before:**
```
App → conditional renders → TabBlocked | LoginScreen | SyncScreen | AppLayout
```

**After:**
```
App → BrowserRouter → Routes
  Route /admin  → AdminLayout (admin check inside, redirect to / if not admin)
  Route /*      → existing conditional flow → TabBlocked | Login | Sync | AppLayout
```

The existing logic in `App.tsx` (isDuplicate, isAuthenticated, isInitialSync checks, useMatrixClient, useMultiTabDetection hooks) stays at App level — it simply moves inside the catch-all route handler or stays as a top-level wrapper. Login and SyncScreen remain as full-screen overlays — they are initialization states, not navigable URL destinations.

**Why not react-router v7**: v7 introduced file-based routing conventions and a new data layer API that would require a larger migration. v6's `BrowserRouter + Routes + Route + useNavigate` is exactly sufficient for this use case.

---

## Established Patterns to Follow

### Pattern: Lib Functions, Not Inline SDK Calls

All Matrix SDK calls and Synapse Admin API calls go through `src/lib/` functions. Components never call the SDK directly. This is the v1.0 invariant.

Apply to: `media.ts`, `profile.ts`, `lib/synapse/admin.ts` — all follow this rule.

### Pattern: Optimistic Updates in Stores

Stores apply the expected state change immediately, issue the async call, revert on failure. `message-store.sendMessage()` already does this for text messages.

Apply to: `editMessage`, `deleteMessage` in message-store; `saveOwnProfile` in profile-store.

### Pattern: mxc URI Stored, HTTP URL Resolved at Render Time

Store `DisplayMessage.mediaUrl` as the `mxc://` URI. Call `mxcToHttp()` at render time inside the component. Null-guard the return (SDK returns `string | null`).

Same pattern for `profile-store.ownProfile.avatarMxc` and `profileCache[userId].avatarMxc`.

Rationale: MXC URIs are stable identifiers. HTTP resolution depends on `homeserverUrl` from auth-store, which is only available at render time via the client.

### Pattern: Separate Matrix vs Synapse Admin Concerns

`lib/matrix/` covers Matrix protocol (SDK-based or Matrix client-server API). `lib/synapse/` covers Synapse-specific Admin API (raw fetch). If homeserver is ever switched to a non-Synapse implementation, `lib/synapse/` is the clearly-identified replacement target.

---

## Anti-Patterns to Avoid

### Anti-Pattern: Appending Edit Events as New Messages

**What people do:** When `m.replace` arrives on the timeline, call `message-store.addMessage()`.

**Why it's wrong:** Edit events have `rel_type: m.replace` — they are relation events that modify the original event's content, not new standalone messages. Appending them creates ghost messages in the chat.

**Do this instead:** In `useRoomTimeline`, check `event.getRelation()?.rel_type === RelationType.Replace`. If true, call `applyEdit()` on the target event ID. Never append relation events.

### Anti-Pattern: Using mxc:// URLs Directly in img src

**What people do:** `<img src="mxc://server/mediaId">`.

**Why it's wrong:** Browsers cannot fetch `mxc://` scheme URIs. Image renders blank with no error in devtools.

**Do this instead:** Always call `mxcToHttp(url)` before using in `src`. Null-guard the return: `src={mxcToHttp(mediaUrl) ?? ''}`.

### Anti-Pattern: Calling Admin API from Main Chat UI

**What people do:** Add room-delete or user-deactivate actions to the main chat interface for convenience.

**Why it's wrong:** Synapse Admin API calls return 403 for non-admin users. These errors appearing in the main chat UI cause confusing UX for regular runners.

**Do this instead:** All Admin API calls live exclusively inside `components/admin/` components, behind the `AdminLayout` auth guard.

### Anti-Pattern: Separate Admin Token in Environment

**What people do:** Add `VITE_ADMIN_TOKEN` to `.env` with a long-lived server admin token hardcoded.

**Why it's wrong:** Unnecessary security surface — one more credential that can leak. The logged-in admin user's session token already has admin API access enforced server-side.

**Do this instead:** Use `auth-store.accessToken` for all API calls including admin. No additional token needed.

### Anti-Pattern: Storing RunnerDossier in a Room State Event

**What people do:** Store handle/role/bio in a Matrix room state event to make them visible to all room members.

**Why it's wrong:** Room state events are room-scoped. User leaves room → profile gone. Updating requires room permission checks. User-global identity data does not belong in room state.

**Do this instead:** Store in account data (`net.shadowrun.runner_dossier`). Account data is user-global and persists regardless of room membership. Accept the v1.1 limitation that dossier fields are only self-visible; add a sharing mechanism in a future milestone if needed.

### Anti-Pattern: SDK setAccountData with Custom Event Type Without Cast

**What people do:** `client.setAccountData('net.shadowrun.runner_dossier', data)` — TypeScript error because the key is not in `AccountDataEvents`.

**Why it's wrong:** Produces a compile error. The SDK's `setAccountData` is typed to known event types only.

**Do this instead:** Use raw fetch for `setRunnerDossier`: `PUT /_matrix/client/v3/user/{userId}/account_data/net.shadowrun.runner_dossier`. This avoids SDK type fighting and is consistent with the `lib/synapse/admin.ts` pattern for non-SDK-wrapped calls.

### Anti-Pattern: Wrong redactEvent Overload for Non-Thread Messages

**What people do:** `client.redactEvent(roomId, threadId, eventId)` for non-thread messages.

**Why it's wrong:** In SDK v41, `redactEvent` has two overloads. The three-argument form `(roomId, threadId, eventId)` is for redacting events inside a specific thread. For regular chat messages, this would incorrectly treat the eventId as a threadId.

**Do this instead:** Use the standard form: `client.redactEvent(roomId, eventId)` for non-threaded messages. If redaction inside a forum thread is needed in a future phase, use the thread-aware overload.

---

## Integration Points: External APIs

| API | Integration Pattern | Auth | Return Value Note |
|-----|---------------------|------|------------------|
| Matrix Content Repository (`/_matrix/media/v3/upload`) | `client.uploadContent(file, opts)` | Session access token | Returns `UploadResponse { content_uri: string }` — use `.content_uri` |
| Matrix Profile (`/_matrix/client/v3/profile`) | `client.setDisplayName()`, `client.setAvatarUrl()`, `client.getProfileInfo()` | Session access token | `getProfileInfo` returns `{ displayname?, avatar_url? }` (snake_case) |
| Matrix Account Data (read) | `client.getAccountData('net.shadowrun.runner_dossier')` | Session access token | Returns `MatrixEvent \| undefined` — call `.getContent()` |
| Matrix Account Data (write) | Raw `fetch()` — `PUT /_matrix/client/v3/user/{userId}/account_data/net.shadowrun.runner_dossier` | Session access token | SDK `setAccountData` is typed for known keys only |
| Synapse Admin Users (`/_synapse/admin/v2/users`) | Raw `fetch()` in `lib/synapse/admin.ts` | Session access token of admin user | 403 if not admin |
| Synapse Admin Rooms (`/_synapse/admin/v1/rooms`) | Raw `fetch()` in `lib/synapse/admin.ts` | Session access token of admin user | 403 if not admin |

---

## Synapse Admin API Quick Reference

Auth header on all requests: `Authorization: Bearer <accessToken>`

| Action | Method | Path | Body |
|--------|--------|------|------|
| Check if user is admin | GET | `/_synapse/admin/v2/users/<userId>` | — |
| List all users | GET | `/_synapse/admin/v2/users?from=0&limit=100` | — |
| Deactivate user | POST | `/_synapse/admin/v1/deactivate/<userId>` | `{ erase: false }` |
| Reset password | POST | `/_synapse/admin/v1/reset_password/<userId>` | `{ new_password: string }` |
| List rooms | GET | `/_synapse/admin/v1/rooms?from=0&limit=100` | — |
| Get room detail | GET | `/_synapse/admin/v1/rooms/<roomId>` | — |
| Delete room | DELETE | `/_synapse/admin/v1/rooms/<roomId>` | `{ purge: true }` (optional) |

Create room: use `getMatrixClient().createRoom()` (Matrix SDK) + `client.sendStateEvent()` for room type. No Admin API endpoint for room creation.

---

## Confidence Assessment

| Area | Confidence | Source |
|------|------------|--------|
| Existing component structure | HIGH | Direct source inspection — all files read |
| Existing stores and their actions | HIGH | Direct source inspection of all store files |
| matrix-js-sdk v41 uploadContent return type | HIGH | Direct inspection of node_modules/matrix-js-sdk type definitions |
| matrix-js-sdk v41 mxcUrlToHttp signature | HIGH | Direct inspection of SDK .d.ts files |
| matrix-js-sdk v41 redactEvent overloads | HIGH | Direct inspection of SDK .d.ts files |
| matrix-js-sdk v41 setAccountData typing constraint | HIGH | Direct inspection of SDK .d.ts files (AccountDataEvents interface) |
| matrix-js-sdk v41 getProfileInfo return fields | HIGH | Direct inspection of SDK .d.ts files (displayname, avatar_url — snake_case) |
| Matrix m.replace edit relation | HIGH | Matrix spec MSC2676 (standard, implemented in SDK via RelationType.Replace) |
| Matrix redactEvent behavior | HIGH | SDK docs + direct type inspection |
| Matrix profile / account data API | HIGH | SDK .d.ts + Matrix client-server spec |
| Synapse Admin API v2 user endpoints | HIGH | Official Synapse docs |
| Synapse Admin API v1 room endpoints | HIGH | Official Synapse docs |
| Admin auth via logged-in token | HIGH | Official Synapse docs — same access_token used |
| react-router-dom v6 NOT currently installed | HIGH | Confirmed from package.json |
| react-router-dom v6 integration pattern | HIGH | Standard React pattern, official docs |
| RunnerDossier visibility to other users | LOW | Design decision deferred — account data is private by spec; cross-user sharing needs a different mechanism not implemented in v1.1 |

---

## Sources

- matrix-js-sdk type definitions: `/node_modules/matrix-js-sdk/lib/client.d.ts` (v41.0.0-rc.0)
- matrix-js-sdk AccountDataEvents type: `/node_modules/matrix-js-sdk/lib/@types/event.d.ts`
- matrix-js-sdk RelationType enum: `/node_modules/matrix-js-sdk/lib/@types/event.d.ts`
- Synapse Admin User API: https://matrix-org.github.io/synapse/latest/admin_api/user_admin_api.html
- Synapse Admin Rooms API: https://matrix-org.github.io/synapse/latest/admin_api/rooms.html
- Matrix spec message editing (MSC2676): https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/2676-message-editing.md
- react-router-dom v6: https://reactrouter.com/
- Codebase direct inspection: all files in `src/` (February 2026)

---
*Architecture research for: ShadowrunMatrixClient v1.1 integration*
*Researched: 2026-02-23*
