# Project Research Summary

**Project:** ShadowrunMatrixClient v1.1 — Content, Profiles & Admin
**Domain:** Matrix chat client — media upload/display, runner profiles, Synapse Admin dashboard
**Researched:** 2026-02-23
**Confidence:** HIGH (SDK types verified from installed package; codebase directly inspected; Synapse Admin API from official docs)

## Executive Summary

ShadowrunMatrixClient v1.1 extends an existing, fully-shipped Matrix client (React 19 + TypeScript + Zustand + matrix-js-sdk 41) with three feature clusters: media (image/file upload, message editing and deletion), runner dossier profiles (display name, avatar, custom in-world fields), and an admin dashboard backed by the Synapse Admin API. The project already has a solid architectural foundation — CSS Modules, Zustand stores as the single source of truth, a lib layer abstracting all SDK calls, and a real-time event bridge in `useRoomTimeline`. V1.1 is additive; no existing patterns are replaced, only extended.

The recommended approach is to build the shared media upload primitive (`lib/matrix/media.ts`) first, since it is required by both inline image display in chat and avatar upload in profiles. Message editing and deletion follow as the next logical cluster because they share the same timeline event handling surface already modified in the media phase. Runner profiles come third — they depend on the media upload primitive for avatars. The admin dashboard is fully independent and can be built in parallel, but requires `react-router@^7` (one new package) and a verified CORS configuration on the `/_synapse/admin/` path before any UI work begins.

The critical risk area is the Matrix authenticated media requirement (Synapse 1.146+ enforces it as of January 2026). Every call to `client.mxcUrlToHttp()` must pass `useAuthentication: true` — omitting it produces broken image links with no obvious error. The second major risk is the `m.replace` (edit) relation event handling: the existing `useRoomTimeline` sender filter will silently block own edits, and `loadInitialTimeline` will render orphan `"* edited text"` messages unless both are extended to detect and route relation events correctly before any editing feature ships.

---

## Key Findings

### Recommended Stack

The existing stack requires exactly one new NPM package: `react-router@^7` for the `/admin` route. All other v1.1 features — media upload, message editing, profiles, and the Synapse Admin API — are implemented using matrix-js-sdk 41 (already installed), native browser `File`/`Image` APIs, and direct `fetch()` calls. No file upload library, form library, or admin UI framework should be added; they would conflict with the custom cyberpunk CSS Modules aesthetic and add unnecessary surface area for an 8-person private deployment.

Note on router version: STACK.md recommends `react-router@^7` (the unified package, v7.13.0 current); FEATURES.md references `react-router-dom@^6`. The correct choice is `react-router@^7`. In v7, `react-router-dom` is a thin re-export shim; the unified `react-router` package is what should be installed directly. The simple `BrowserRouter + Routes + Route` API used here is unchanged from v6.

**Core technologies:**

- `matrix-js-sdk@^41.0.0-rc.0`: All required APIs present — `uploadContent`, `sendImageMessage`, `redactEvent`, `setDisplayName`, `setAvatarUrl`, `setAccountData`, `mxcUrlToHttp`. No upgrade needed.
- `react-router@^7.0.0`: Client-side routing for `/admin` route with auth guard redirect. Only new dependency.
- Native `fetch()`: For Synapse Admin API calls (not `client.http.authedRequest` — that prepends the wrong path prefix) and for writing custom account data (bypasses SDK TypeScript generic constraints on `setAccountData`).

**New files required (no new packages beyond react-router):**

- `src/lib/matrix/media.ts` — `uploadMedia()` + `mxcToHttp()` shared primitive
- `src/lib/matrix/profile.ts` — Matrix profile + account data read/write
- `src/lib/synapse/admin.ts` — Synapse Admin API wrapper (raw fetch)
- `src/stores/profile-store.ts` — own profile + per-user avatar cache
- `src/types/profile.d.ts` — `RunnerProfile` type

---

### Expected Features

**Must have for v1.1 launch (P1):**

Media:
- Inline image display (`m.image` events rendered as `<img>`) — every active chat client expects this; raw URLs register as broken
- File attachments with download link (`m.file` events) — RPG groups share character sheets and maps
- Paste-to-upload (Ctrl+V image) — dominant workflow users expect; missing it feels archaic
- Upload progress indicator — prevents double-sends; terminal-style `[UPLOADING... 73%]` fits the aesthetic

Message actions:
- Edit own messages inline with `(edited)` label — universal expectation from every major chat app
- Delete own messages (tombstone `[message deleted]`) — unacceptable to have no recourse in a private group
- Admin delete any message — moderation without server CLI

Runner dossier:
- Display name editing — runner callsign control
- Avatar upload and display in `RunnerDossierPanel` modal
- Custom handle, role, bio in `net.shadowrun.runner_dossier` account data (self-visible only in v1.1)
- Clickable member names open dossier panel (view mode shows displayName + avatar of others)
- Own profile edit accessible from member panel

Admin dashboard:
- `react-router@^7` + `/admin` route with auth guard
- List users with basic details; reset user password (primary admin operation for this group)
- List all rooms; create room with type selection; delete room with strong confirmation
- Set `net.shadowrun.room_type` on existing rooms

**Should have — ship with v1.1 if time allows (P2):**
- Drag-and-drop file upload — paste covers 90% of use case; low risk to defer
- Image lightbox / full-size view — users will ask once thumbnails ship

**Defer to v1.x after validation:**
- Cross-user handle/role visibility — account data is private per Matrix spec; needs a separate sharing mechanism (room state event approach documented, deferred to v1.2)
- Avatar in message timeline — layout change; validate demand first
- Suspend / deactivate user — rare operation at 8 users

**Defer to v2+:**
- Edit history view per message — high complexity, low value in a trusted private group
- Media gallery view — chat timeline serves as gallery at this scale
- Per-room display name override — conflicts with global profile pattern; unnecessary at 8 users

---

### Architecture Approach

V1.1 plugs three independent feature clusters into the existing architecture without breaking its invariants: `getMatrixClient()` singleton for all SDK access, Zustand stores as UI state source of truth, CSS Modules only, lib layer abstracting all API calls, and `useRoomTimeline` as the real-time event bridge. The build order is determined by a single dependency: `lib/matrix/media.ts` must precede both chat media features and profile avatar upload. The admin cluster is fully independent and can proceed in parallel once `react-router@^7` is installed.

**New components and their responsibilities:**

| Component | File | Responsibility |
|-----------|------|---------------|
| `lib/matrix/media.ts` | Lib | `uploadMedia()`, `mxcToHttp()` — shared primitive for chat and profiles |
| `lib/matrix/profile.ts` | Lib | Display name, avatar, runner dossier account data read/write |
| `lib/synapse/admin.ts` | Lib | Synapse Admin API — raw fetch wrapper, all admin operations |
| `profile-store.ts` | Store | Own profile data, per-user avatar cache, isSaving flag |
| `RunnerDossierPanel` | Component | Edit own profile / view another runner's public info (modal overlay) |
| `AvatarDisplay` | Component | MXC-to-HTTP resolution + initials fallback, reusable |
| `MediaMessage` | Component | Inline image or file download link rendering in chat |
| `MessageActions` | Component | Hover-revealed edit/delete buttons (shared by both actions) |
| `AdminLayout` | Component | Admin route shell with auth guard (redirects to `/` if not admin) |
| `RoomsPanel` | Component | Room table + create/delete/type UI |
| `UsersPanel` | Component | User table + deactivate/reset password UI |

**Key patterns to follow:**
- Store MXC URIs in state; resolve to HTTP via `mxcToHttp()` at render time (null-guard the `string | null` return)
- Optimistic updates in stores for edit/delete/profile save; revert on failure
- Separate `lib/matrix/` (SDK-based) from `lib/synapse/` (raw fetch) — clear replacement target if homeserver changes
- All admin API calls live exclusively inside `components/admin/` behind the auth guard

---

### Critical Pitfalls

1. **Authenticated media: `mxcUrlToHttp()` without `useAuthentication: true`** — Synapse 1.146+ (January 2026) enforces authenticated media and returns 404 for old unauthenticated endpoints. Every `mxcUrlToHttp()` call must pass `true` as the final argument. Create a single `getMxcUrl()` utility in `lib/matrix/media.ts` that always passes the flag — prevent this from being a per-callsite decision. This is the highest-impact pitfall: broken images produce no obvious error.

2. **`m.replace` edit events appended as new messages** — The existing `useRoomTimeline` handler does not check `m.relates_to.rel_type`. Edit events pass through and get appended with their backward-compat `"* edited text"` body as phantom messages. Must check `rel_type === 'm.replace'` and route to `applyEdit()` instead of `addMessage()`. The same filter must be added to `loadInitialTimeline` to prevent orphan messages on room load.

3. **Sender filter in `useRoomTimeline` blocks own edits** — The existing `if (event.getSender() === userId) return` guard correctly suppresses new message echo but also silently drops `m.replace` and redaction events sent by the local user. Fix: check `m.relates_to.rel_type` before applying the sender filter — allow relation events through even if they are from the local user.

4. **`RoomEvent.Redaction` not subscribed — deleted messages stay visible** — `RoomEvent.Redaction` is a separate event from `RoomEvent.Timeline`. The existing hook only subscribes to `RoomEvent.Timeline`. Add a `RoomEvent.Redaction` listener in the same hook effect with cleanup. The store action should set `isRedacted: true` and replace body with `[message deleted]` (tombstone, not removal — preserves message grouping).

5. **Admin API CORS blocked for browser fetch on `/_synapse/admin/` path** — Synapse's built-in CORS covers `/_matrix/*` but not `/_synapse/*`. Verify browser access to `/_synapse/admin/v1/server_version` before any admin UI work begins. If blocked, add CORS headers for `/_synapse/` in the proxy config.

Additional pitfalls to watch:
- `setAccountData` TypeScript generic blocks custom namespaces — use raw fetch for `setRunnerDossier` writes; documented type cast pattern for reads
- `uploadContent()` returns `{ content_uri }` — validate it starts with `mxc://` before constructing event content
- `m.image` events need full `info` object — populate `mimetype`, `size`, `w`, `h` or some clients won't render inline
- Admin room deletion is asynchronous — returns `delete_id` immediately; poll `delete_status` before refreshing list
- Profile changes (`setDisplayName`) not reflected in existing `senderName` snapshots — resolve own display name live from SDK at render time

---

## Implications for Roadmap

Based on the dependency graph in ARCHITECTURE.md and pitfall phase mappings in PITFALLS.md, four build phases are recommended:

### Phase 1: Media Foundation

**Rationale:** `lib/matrix/media.ts` is a dependency of both chat media features and avatar upload in profiles. Building it first and establishing the authenticated MXC URL pattern prevents Pitfall 1 (the most critical) from appearing in any downstream work. This phase also extends `DisplayMessage` type and `loadInitialTimeline` — foundational changes all subsequent media work depends on.

**Delivers:** Upload and display of images and files in chat; paste-to-upload; upload progress indicator; `mxcToHttp()` utility with `useAuthentication: true` baked in.

**Features from FEATURES.md:** Inline image display (P1), file attachments (P1), paste-to-upload (P1), upload progress (P1/P2).

**Pitfalls to address:**
- Pitfall 1 (unauthenticated MXC URLs) — established at foundation before any MXC URI is rendered
- Pitfall 2 (wrong `uploadContent` return property) — validated in `uploadMedia()` with `mxc://` guard
- Pitfall 3 (missing `info` fields on `m.image`) — enforced as part of `sendImageMessage()` flow

**Research flag:** Standard pattern — SDK APIs verified against installed type definitions. No additional research needed.

---

### Phase 2: Message Editing and Deletion

**Rationale:** Editing and deletion both modify the same timeline event handling surface touched in Phase 1. They share the `MessageActions` hover component. The `m.replace` pitfalls (Pitfalls 4, 5, 6 in PITFALLS.md) must all be resolved together — `loadInitialTimeline`, the `useRoomTimeline` sender filter, the global unread listener, and the store's `applyEdit`/`applyRedaction` actions are tightly coupled. Doing them in a single phase prevents a broken intermediate state where edits are partially handled.

**Delivers:** Inline edit mode with `(edited)` label; message tombstone (`[message deleted]`); admin delete on any message; corrected `loadInitialTimeline` that filters `m.replace` events; corrected sender filter that allows own relation events through; `RoomEvent.Redaction` listener added to `useRoomTimeline`.

**Features from FEATURES.md:** Edit own messages (P1), delete own messages (P1), admin delete any message (P1), `(edited)` label (table stakes).

**Pitfalls to address:**
- Pitfall 4 (edited messages not updating store) — `applyEdit` action and `m.replace` routing in `useRoomTimeline`
- Pitfall 5 (own edits blocked by sender filter) — `m.relates_to` check before sender guard
- Pitfall 6 (orphan `"* "` messages on load) — `m.replace` filter in `loadInitialTimeline`
- Pitfall 7 (redacted messages not removed from store) — `RoomEvent.Redaction` listener added
- Pitfall 8 (MessageList grouping breaks on tombstones) — tombstone handling in group logic
- Pitfall 9 (phantom unread from edit events) — `m.replace` filter in global unread listener in `ChatView`

**Research flag:** Well-documented Matrix spec (MSC2676). SDK type definitions verified. No additional research needed.

---

### Phase 3: Runner Dossier (Profiles)

**Rationale:** Profiles depend on `uploadMedia()` from Phase 1 for avatar upload. This cluster is independent of Phase 2 — it can overlap with editing if two tracks are open. The account data TypeScript typing workaround (Pitfall 15) and namespace conventions (Pitfall 13) must be established at the start of this phase to avoid SDK internal state corruption.

**Delivers:** `RunnerDossierPanel` modal with own-profile edit (display name, avatar, handle, role, bio); clickable member names showing other runners' public profiles (display name + avatar only in v1.1 per account data privacy constraint); `AvatarDisplay` reusable component; `profile-store` Zustand store.

**Features from FEATURES.md:** Display name editing (table stakes), avatar upload/display (table stakes), custom handle/role/bio in account data (differentiator), profile view for any member (table stakes), own profile edit form (table stakes).

**Pitfalls to address:**
- Pitfall 12 (profile changes not reflected in store) — `RoomMemberEvent.Name` listener + live display name resolution for own messages
- Pitfall 13 (account data namespace collision) — `net.shadowrun.runner_dossier` namespace established upfront
- Pitfall 15 (setAccountData TypeScript typing) — raw fetch for writes, documented type cast pattern for reads

**Research flag:** Well-documented Matrix profile API and account data patterns. The cross-user visibility limitation (account data is private per spec) is a known, accepted constraint for v1.1. No further research needed on this.

---

### Phase 4: Admin Dashboard

**Rationale:** Fully independent of Phases 1-3 (no shared dependencies). Can be built in parallel after Phase 1 if bandwidth allows, but sequencing it last is safe. Must begin with two pre-flight checks before any UI work: (a) install `react-router@^7` and wire up the `/admin` route with auth guard, and (b) verify browser CORS access to `/_synapse/admin/v1/server_version`. Both blockers must be resolved before any admin component is built.

**Delivers:** `/admin` route with auth guard; `AdminLayout` tab shell (Rooms | Users); `RoomsPanel` (list, create, delete, type assignment); `UsersPanel` (list, password reset).

**Features from FEATURES.md:** Separate `/admin` route (table stakes), admin auth guard (table stakes), list/reset users (table stakes), list/create/delete/type rooms (table stakes).

**Pitfalls to address:**
- Pitfall 10 (Admin API 403 on regular token) — admin status check at `AdminLayout` mount; redirect to `/` if not admin
- Pitfall 11 (async room deletion) — poll `delete_status` before refreshing room list and showing success
- Pitfall 14 (Admin API CORS blocked) — verify browser CORS access to `/_synapse/admin/` before any UI work

**Research flag:** Confirm which room delete endpoint to use (v1 synchronous vs v2 async) against the actual running Synapse version on the dev Podman container. Also validate that `/_synapse/admin/` is accessible from the browser before building any admin UI.

---

### Phase Ordering Rationale

- **Media first** because it is the only cross-cluster dependency (`uploadMedia` is required by avatar upload in profiles)
- **Editing + deletion together** because the pitfalls are tightly coupled across `loadInitialTimeline`, `useRoomTimeline`, the sender filter, and the store — fixing them piecemeal creates temporary broken states
- **Profiles third** because they depend on Phase 1 media but are otherwise independent; can overlap with Phase 2 if two tracks are open
- **Admin fourth (or parallel)** because it is fully independent; parallel execution is possible after Phase 1

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 4 (Admin):** Confirm the room delete endpoint (v1 synchronous vs v2 async) against the actual installed Synapse version. Validate browser CORS for `/_synapse/admin/` before implementation begins.

Phases with standard patterns (skip research-phase):
- **Phase 1 (Media):** SDK methods verified against installed type definitions. Authenticated media pattern is a known, documented requirement with a clear fix.
- **Phase 2 (Editing/Deletion):** MSC2676 is a stable, implemented spec. All pitfalls are identified with concrete fixes.
- **Phase 3 (Profiles):** Matrix profile API and account data are stable, well-documented patterns. TypeScript typing workaround is identified and documented.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All SDK method signatures verified against installed `matrix-js-sdk@41.0.0-rc.0` type definitions; react-router v7 version confirmed via npm; no speculation |
| Features | HIGH | Matrix spec stable; Synapse Admin API well-documented; codebase fully inspected to identify all extension points; feature categorization based on known user workflows |
| Architecture | HIGH | Existing codebase directly inspected (February 2026); all stores, hooks, components, and lib files read; integration points are concrete, not speculative |
| Pitfalls | MEDIUM-HIGH | Authenticated media enforcement verified via official Matrix blog + Synapse changelog; SDK `m.replace` handling from direct codebase analysis; Synapse CORS from community docs (MEDIUM); room delete async behavior from official Synapse docs (HIGH) |

**Overall confidence: HIGH**

### Gaps to Address

- **React-router version inconsistency between research files:** STACK.md recommends `react-router@^7`; FEATURES.md references `react-router-dom@^6`. Resolution: use `react-router@^7`. The FEATURES.md note about breaking API changes in v7 applies to file-based routing and data APIs — neither of which this project uses. The simple routing pattern required here is unchanged.

- **Cross-user profile field visibility (v1.2):** Runner handle, role, and bio are stored in account data which is private per Matrix spec. Other users can only see `displayName` and `avatarUrl` in v1.1. The v1.2 sharing mechanism (room state event `net.shadowrun.runner_dossier.<userId>`) is documented but the canonical room selection and UX design are unresolved. Flag this for a dedicated research task when v1.2 is planned.

- **Synapse version on dev server:** Admin API CORS behavior and the specific room delete endpoint to use depend on the installed Synapse version. The dev environment uses `matrixdotorg/synapse:latest` in a Podman container. Confirm the running version before beginning Phase 4.

- **Authenticated media and blob URLs:** For strict Synapse authenticated media implementations, `<img src>` with an HTTP URL generated by `mxcUrlToHttp(..., true)` may still fail if the media endpoint requires an Authorization header that the browser `<img>` tag cannot send. For a LAN-hosted Synapse with same-origin or permissive CORS config this is unlikely to be an issue. Validate that images load correctly in the actual dev environment before adding blob URL proxy complexity.

---

## Sources

### Primary (HIGH confidence)
- `node_modules/matrix-js-sdk/lib/client.d.ts` (v41.0.0-rc.0) — all SDK method signatures verified
- `node_modules/matrix-js-sdk/lib/http-api/interface.d.ts` — `UploadOpts`, `UploadResponse`, `FileType`
- `node_modules/matrix-js-sdk/lib/@types/events.d.ts` — `ReplacementEvent`, `RoomMessageEventContent`, `RelationType`
- `node_modules/matrix-js-sdk/lib/@types/media.d.ts` — `ImageInfo`, `FileContent`, `ImageContent`
- Matrix spec MSC2676 (message editing): https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/2676-message-editing.md
- MSC3916 (authenticated media): https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/3916-authentication-for-media.md
- Synapse User Admin API: https://matrix-org.github.io/synapse/latest/admin_api/user_admin_api.html
- Synapse Room Admin API: https://matrix-org.github.io/synapse/latest/admin_api/rooms.html
- Codebase direct inspection — all files in `src/` (February 2026)

### Secondary (MEDIUM confidence)
- Synapse Admin API overview: https://matrix-org.github.io/synapse/latest/usage/administration/admin_api/
- react-router npm registry: npmjs.com/package/react-router — v7.13.0 current, React 19 compatible
- Matrix v1.11 authenticated media announcement: https://matrix.org/blog/2024/06/20/matrix-v1.11-release/
- Synapse admin-status-change-requires-restart issue #18783: https://github.com/element-hq/synapse/issues/18783
- Synapse Admin CORS (synapse-admin project docs): https://github.com/etkecc/synapse-admin/blob/main/docs/cors-credentials.md
- `uploadContent` regression in matrix-js-sdk v21: https://github.com/matrix-org/matrix-react-sdk/pull/9549
- MSC2676 message editing spec: https://github.com/matrix-org/matrix-spec-proposals/blob/main/proposals/2676-message-editing.md

### Tertiary (LOW confidence)
- Synapse 1.146 enforces authenticated media (third-party issue report) — monitor official Synapse changelog for explicit confirmation

---
*Research completed: 2026-02-23*
*Ready for roadmap: yes*
