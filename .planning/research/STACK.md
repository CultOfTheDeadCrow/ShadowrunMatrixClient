# Stack Research

**Domain:** Matrix chat client — v1.1 additions (media, profiles, admin)
**Researched:** 2026-02-23
**Confidence:** HIGH — all SDK methods verified against installed `matrix-js-sdk@41.0.0-rc.0` type definitions; Synapse Admin API endpoints verified via official documentation; react-router version verified via npm

---

## Scope

This document covers ONLY new stack additions for v1.1. The existing stack (React 19, TypeScript 5.9, Vite 7, Zustand 5, matrix-js-sdk 41, react-markdown 10, CSS Modules) is validated and unchanged.

---

## Recommended Stack

### Core Technologies (Existing — No Changes)

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| matrix-js-sdk | `^41.0.0-rc.0` | Matrix protocol client | All required APIs present — uploadContent, sendImageMessage, redactEvent, setDisplayName, setAvatarUrl, setAccountData, mxcUrlToHttp. No upgrade needed. |
| react | `^19.2.4` | UI framework | Existing, unchanged |
| typescript | `^5.9.3` | Type safety | Existing, unchanged |
| vite | `^7.3.1` | Build tooling | Existing, unchanged |
| zustand | `^5.0.11` | State management | Existing, unchanged |
| date-fns | `^4.1.0` | Date formatting | Existing, unchanged |

### New NPM Package Required

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| react-router | `^7.0.0` | Client-side routing | Admin dashboard requires a `/admin` route separate from the main app. The current `App.tsx` has no router — it uses inline conditionals. One new package adds `<BrowserRouter>`, `<Routes>`, `<Route>`, and `useNavigate` for the admin guard redirect. |

**Install command:**

```bash
npm install react-router@^7
```

React Router v7 ships as a single package (`react-router`). The separate `react-router-dom` package still exists for backwards compatibility but is now a thin re-export. Install `react-router` directly.

**Version rationale:** v7.x (current: 7.13.0) is stable, requires React 18+ (project uses React 19 — compatible), and the simple declarative `<Routes>/<Route>` API is unchanged from v6. The only new v7 behavior worth knowing: import from `react-router` not `react-router-dom`. No file-based routing or Remix-style data APIs are used — this project only needs `BrowserRouter`, `Routes`, `Route`, and `useNavigate`.

---

## No Other New NPM Packages Required

The remaining v1.1 feature areas — media upload, runner profiles, and admin API calls — are implemented entirely through:

1. **matrix-js-sdk** (already installed at `^41.0.0-rc.0`) — provides all Matrix operations
2. **Native browser APIs** — `File`, `FileReader`, `Image` for client-side media handling
3. **Direct HTTPS fetch** — for Synapse Admin API calls (uses existing `accessToken` from auth store)

**Do not add** any file upload library, form library, or admin UI framework. They would fight the custom cyberpunk aesthetic and add unnecessary surface area.

---

## Feature Area 1: Media Upload (Images + File Attachments)

### How It Works

Matrix uses a two-step process: upload the binary to the content repository, then send an event referencing the MXC URI. The SDK handles both steps.

### SDK Method: Upload

```typescript
// Verified in node_modules/matrix-js-sdk/lib/http-api/index.d.ts
const response: UploadResponse = await client.uploadContent(file, opts)
// response.content_uri is the mxc:// URI (e.g., "mxc://example.com/abc123")
```

**Type:** `client.uploadContent(file: FileType, opts?: UploadOpts): Promise<UploadResponse>`

- `FileType` = `XMLHttpRequestBodyInit` — browser `File` objects satisfy this (HIGH confidence, verified in interface.d.ts)
- `UploadOpts.progressHandler` — optional `(progress: { loaded: number, total: number }) => void` for upload progress UI
- `UploadOpts.abortController` — optional `AbortController` for cancellation
- `UploadOpts.type` — content-type override; set explicitly from `file.type` to avoid empty Content-Type bug (files without extensions return empty `file.type`, which some servers reject)
- `UploadResponse.content_uri` — the MXC URI to use in event content

### SDK Method: Send Image Event

```typescript
// Verified in node_modules/matrix-js-sdk/lib/client.d.ts line 1494-1495
await client.sendImageMessage(roomId, url, info?, text?)
// or in a thread:
await client.sendImageMessage(roomId, threadId, url, info?, text?)
```

**`ImageInfo` shape** (verified in `@types/media.d.ts`):
```typescript
interface ImageInfo {
  mimetype?: string   // e.g., "image/jpeg"
  w?: number          // display width in pixels
  h?: number          // display height in pixels
  size?: number       // file size in bytes
  thumbnail_url?: string
  thumbnail_info?: ThumbnailInfo
}
```

Get `w`/`h` by loading an `Image` object client-side before uploading.

### SDK Method: Send File Event

For non-image files, use `client.sendEvent` directly with `msgtype: 'm.file'`:

```typescript
// Verified: sendEvent signature in client.d.ts line 1403-1404
// RoomMessageEventContent + FileContent types in @types/events.d.ts and @types/media.d.ts
await client.sendEvent(roomId, 'm.room.message', {
  msgtype: 'm.file',
  body: file.name,
  url: mxcUri,
  info: {
    mimetype: file.type || 'application/octet-stream',
    size: file.size,
  },
} satisfies RoomMessageEventContent)
```

### SDK Method: Convert MXC to HTTP for Display

```typescript
// Verified in client.d.ts line 1852
const httpUrl = client.mxcUrlToHttp(
  mxcUri,
  width?,          // optional thumbnail width
  height?,         // optional thumbnail height
  resizeMethod?,   // 'crop' | 'scale'
  allowDirectLinks?,
  allowRedirects?,
  useAuthentication?  // true = include access token in URL for authenticated media
)
// Returns: string | null
```

**Important:** Synapse's authenticated media endpoint (Matrix spec v1.11+) may require `useAuthentication: true` for media served from `/_matrix/media/v3/download`. For a private self-hosted server this is the expected pattern.

### Reading Message Type in Timeline

Extend the existing `DisplayMessage` type and `loadInitialTimeline` function to handle media events:

```typescript
// event.getContent().msgtype will be:
// 'm.text'  → existing text message (unchanged)
// 'm.image' → image, use event.getContent().url + mxcUrlToHttp()
// 'm.file'  → file attachment, use event.getContent().url
```

The timeline listener in `useRoomTimeline` already captures all `m.room.message` events — no new listener needed.

---

## Feature Area 2: Message Editing and Deletion

### Message Editing

Matrix edits use `rel_type: 'm.replace'`. Send a new event with the replacement content:

```typescript
// ReplacementEvent<T> type verified in @types/events.d.ts lines 27-34
// RelationType.Replace = "m.replace" verified in @types/relatesToField.d.ts line 94
await client.sendEvent(roomId, 'm.room.message', {
  msgtype: 'm.text',
  body: `* ${newBody}`,           // fallback for clients that don't support edits
  'm.new_content': {
    msgtype: 'm.text',
    body: newBody,
  },
  'm.relates_to': {
    rel_type: 'm.replace',        // RelationType.Replace
    event_id: originalEventId,
  },
} as RoomMessageEventContent)
```

Detecting edits in the timeline: check `event.getContent()['m.relates_to']?.rel_type === 'm.replace'` on incoming events and update the displayed message in the store.

**Constraint:** Only the original message author can edit. Check `event.getSender() === client.getUserId()` before showing edit UI.

### Message Deletion (Redaction)

```typescript
// Verified in client.d.ts line 1456-1457
await client.redactEvent(roomId, eventId)
// or in a thread:
await client.redactEvent(roomId, threadId, eventId)
```

Admins (Matrix power level >= 50, or Synapse admin) can redact any message. Regular users can only redact their own.

**Constraint:** The existing `DisplayMessage` type needs a `msgtype` field added and an `isRedacted` flag to handle redacted events arriving via `RoomEvent.Redaction`.

---

## Feature Area 3: Runner Profiles (Matrix Profile + Account Data)

### Matrix Profile API (displayname + avatar)

```typescript
// Verified in client.d.ts lines 1823, 1830
await client.setDisplayName(name)
await client.setAvatarUrl(mxcUri)   // mxcUri from uploadContent()

// Read another user's profile:
const profile = await client.getProfileInfo(userId)
// profile.displayname?: string
// profile.avatar_url?: string  (MXC URI, convert with mxcUrlToHttp)
```

Matrix profile is the canonical source for `displayName` and `avatarUrl`. These are stored server-side and sync'd to all rooms. Already used in the codebase (`client.getUser(userId)?.displayName`).

### Custom Profile Fields via Account Data (handle, role, bio)

Custom fields that don't exist in the Matrix profile spec (handle, role, bio) must use account data. Account data is per-user, stored server-side, synced to client.

**Type constraint:** `setAccountData<K extends keyof WritableAccountDataEvents>` is strongly typed to known Matrix event types. Custom namespace strings require a type cast:

```typescript
// Workaround: cast the eventType to bypass strict typing
// The underlying HTTP call is: PUT /user/{userId}/account_data/{type}
// which accepts any string key — the TypeScript typing is overly restrictive

await (client.setAccountData as (eventType: string, content: Record<string, unknown>) => Promise<void>)(
  'net.shadowrun.runner_dossier',
  { handle: 'NightCrawler', role: 'Decker', bio: 'I jack in so you dont have to.' }
)

// Reading back (also needs cast):
const event = (client.getAccountData as (eventType: string) => MatrixEvent | undefined)(
  'net.shadowrun.runner_dossier'
)
const content = event?.getContent() as { handle?: string; role?: string; bio?: string }
```

**Namespace:** Use `net.shadowrun.runner_dossier` (Java package convention, per Matrix spec). This avoids collision with any official Matrix event types.

**Account data visibility:** Account data is private to the owning user. For v1.1, dossier fields (handle, role, bio) are self-visible only. Display name and avatar (from Matrix profile) are publicly readable for all users.

**Sync behavior:** Account data arrives on the sync loop. The `client.getAccountData()` reads from the in-memory store after sync. No separate listener needed beyond initial load + re-read after write.

**Note on MSC4133 extended profiles:** The SDK at v41 includes `getExtendedProfile`, `setExtendedProfileProperty`, and related methods. Synapse began experimental implementation of MSC4133 in v1.123 (early 2025). However, MSC4133 requires `experimental_features` opt-in in `homeserver.yaml`, is not yet a stable Matrix spec feature, and the dev server uses `matrixdotorg/synapse:latest` which would need explicit configuration. Do not use MSC4133 for v1.1. The account data approach is stable, simpler, and works without any server configuration.

---

## Feature Area 4: Synapse Admin API

### Authentication Strategy

The Synapse Admin API authenticates via the same `accessToken` from `useAuthStore`. An admin user's access token automatically has admin privileges. No separate admin token needed.

**Do not** use `client.http.authedRequest` for Admin API calls — it prepends `/_matrix/client/v3` prefix. Use native `fetch` with the full URL instead. This is cleaner and avoids coupling admin operations to the Matrix sync client.

### Admin Check

Before rendering the admin dashboard, verify the current user is a Synapse server admin:

```typescript
// GET /_synapse/admin/v2/users/{userId}
// Response includes: { "admin": 1 } for server admins, { "admin": 0 } for regular users
// (MEDIUM confidence — confirmed via Synapse docs search; field is integer 0 or 1)
const response = await fetch(
  `${homeserverUrl}/_synapse/admin/v2/users/${encodeURIComponent(userId)}`,
  { headers: { Authorization: `Bearer ${accessToken}` } }
)
const data = await response.json()
const isServerAdmin = data.admin === 1
```

### User Management Endpoints

All confirmed via official Synapse documentation (MEDIUM confidence — verified via WebSearch to official Synapse docs):

| Operation | Method | Endpoint |
|-----------|--------|----------|
| List all users | GET | `/_synapse/admin/v2/users?from=0&limit=100&guests=false` |
| Get user detail | GET | `/_synapse/admin/v2/users/{userId}` |
| Deactivate user | POST | `/_synapse/admin/v1/deactivate/{userId}` |
| Reset password | POST | `/_synapse/admin/v1/reset_password/{userId}` |
| Promote to admin | PUT | `/_synapse/admin/v2/users/{userId}` with `{ "admin": true }` |

**Reset password body:** `{ "new_password": "...", "logout_devices": true }`
**Deactivate body:** `{ "erase": false }` (set `erase: true` for GDPR erasure)

### Room Management Endpoints

All confirmed via official Synapse documentation (MEDIUM confidence):

| Operation | Method | Endpoint |
|-----------|--------|----------|
| List rooms | GET | `/_synapse/admin/v1/rooms?from=0&limit=100` |
| Get room detail | GET | `/_synapse/admin/v1/rooms/{roomId}` |
| Delete room | DELETE | `/_synapse/admin/v1/rooms/{roomId}` |
| Make user room admin | POST | `/_synapse/admin/v1/rooms/{roomId}/make_room_admin` |

**List rooms query params:** `order_by=name`, `dir=f|b`, `search_term=...`
**Delete room body:** `{ "block": false, "purge": true }` — purge removes from database, block prevents rejoining

**Room creation is not a Synapse Admin API operation.** Use the standard Matrix SDK: `client.createRoom(opts: ICreateRoomOpts)`. After creating, set the custom room type state event:

```typescript
// Existing pattern from codebase — net.shadowrun.room_type state event
await client.sendStateEvent(roomId, 'net.shadowrun.room_type', { type: 'text' }, '')
```

### Admin API Helper Pattern

Create a single `src/lib/synapse/admin.ts` module that encapsulates all Synapse Admin API calls with consistent error handling:

```typescript
// All admin calls use this pattern:
async function adminRequest<T>(
  homeserverUrl: string,
  accessToken: string,
  method: string,
  path: string,     // e.g., "/v2/users"
  body?: unknown
): Promise<T> {
  const response = await fetch(
    `${homeserverUrl}/_synapse/admin${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    }
  )
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || `Admin API error: ${response.status}`)
  }
  return response.json()
}
```

---

## Core Technologies: Verified Versions

Current installed versions (from package.json):

| Technology | Installed Version | v1.1 Adequate? |
|------------|------------------|----------------|
| matrix-js-sdk | `^41.0.0-rc.0` | YES — all required APIs present |
| react | `^19.2.4` | YES |
| typescript | `^5.9.3` | YES |
| vite | `^7.3.1` | YES |
| zustand | `^5.0.11` | YES |
| date-fns | `^4.1.0` | YES |
| react-router | NOT INSTALLED | Must add `^7.0.0` — required for `/admin` route |

---

## Type Additions Required

### Extend `DisplayMessage` in `src/types/matrix.d.ts`

```typescript
export type MessageType = 'm.text' | 'm.image' | 'm.file' | 'm.notice'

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
  // NEW for v1.1:
  msgtype?: MessageType          // defaults to 'm.text' when absent
  mediaUrl?: string              // HTTP URL (converted from MXC) for images/files
  mediaMxcUrl?: string           // raw MXC URI for reference
  mediaInfo?: {                  // dimensions/size for images
    w?: number
    h?: number
    size?: number
    mimetype?: string
  }
  fileName?: string              // original filename for file attachments
  isEdited?: boolean             // true if a later m.replace event exists
  isRedacted?: boolean           // true if event was redacted
  editedBody?: string            // the replacement body text
}
```

### Runner Profile Type (new file: `src/types/profile.d.ts`)

```typescript
export interface RunnerProfile {
  userId: string
  displayName: string
  avatarUrl: string | null        // HTTP URL (converted from MXC)
  avatarMxc: string | null        // raw MXC URI
  // Custom fields from net.shadowrun.runner_dossier account data:
  handle: string | null           // in-world handle, e.g., "NightCrawler"
  role: string | null             // e.g., "Decker", "Street Samurai"
  bio: string | null              // free-text in-world bio
}
```

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `react-router-dom` (separate package) | In v7, `react-router-dom` is just a re-export shim. Install `react-router` directly. | `react-router` |
| `react-dropzone` | Adds 50KB for file input; native `<input type="file">` + paste handler is sufficient for 8 users | Native file input + `onPaste` on chat input |
| `formik` / `react-hook-form` | Profile form is simple (3-4 fields); overkill, adds bundle weight | Controlled inputs with local `useState` |
| `react-admin` | Full admin UI framework; defeats custom aesthetic entirely | Custom components with CSS Modules |
| `matrix-widget-api` | For embedded Matrix widgets, not clients | Not applicable here |
| Any image compression library | Not needed at ~8 users; server storage not a concern | Let browser native handling suffice |
| `@matrix-org/matrix-sdk-crypto-wasm` | E2EE — explicitly out of scope for v1.1 | Defer to future milestone |
| `tus-js-client` | Resumable uploads — unnecessary for files small enough for chat (< 50MB typical) | `client.uploadContent()` with AbortController |
| `synapse-admin` npm package | No npm package exists; synapse-admin is a standalone web app, not a library | Direct fetch to `/_synapse/admin` endpoints |

---

## Vite Configuration: No Changes Needed

The existing `vite.config.ts` (no `optimizeDeps.include` for matrix-js-sdk) is working in production. The RC version appears to resolve the CommonJS compatibility issue that earlier versions had. Do not change it unless a build error appears.

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| `react-router` v7 | `react-router-dom` v6 | Never for a greenfield install — v7 is the current stable release and `react-router` is the unified package |
| Native `fetch` for Admin API | `client.http.authedRequest` | Never for Admin API — authedRequest prepends Matrix client prefix, wrong path |
| `client.uploadContent()` | Direct `fetch` to `/_matrix/media/v3/upload` | Never — SDK handles auth headers, content negotiation, and progress |
| `client.sendImageMessage()` | Manual `sendEvent` with `m.image` | Only if sending in a thread (SDK overload handles this) |
| Type cast for custom account data | MSC4133 extended profiles | Only if MSC4133 becomes stable spec AND Synapse experimental flag is enabled AND it's worth the added complexity |
| CSS Modules for admin UI | Any admin UI framework | Only if group size scales dramatically (never for this project) |

---

## Integration Points with Existing Code

| Existing File | How v1.1 Touches It |
|---------------|---------------------|
| `src/lib/matrix/messaging.ts` | Add `sendImageMessage()`, `sendFileMessage()`, `editMessage()`, `deleteMessage()` functions |
| `src/lib/matrix/client.ts` | No changes needed |
| `src/stores/message-store.ts` | Add `sendMedia()` action, handle edit/redact in `addMessage()` |
| `src/types/matrix.d.ts` | Extend `DisplayMessage` with media and edit fields |
| `src/hooks/useRoomTimeline.ts` | Handle `m.image`, `m.file` msgtypes; detect `m.replace` relations; detect redactions |
| `src/stores/auth-store.ts` | `homeserverUrl` and `accessToken` already available — used directly for Admin API fetch calls |
| `src/App.tsx` | Wrap in `<BrowserRouter>` + `<Routes>`; add `/admin` route |

**New files needed:**
- `src/lib/synapse/admin.ts` — Synapse Admin API wrapper functions
- `src/lib/matrix/profile.ts` — Matrix profile + account data read/write
- `src/lib/matrix/media.ts` — `uploadContent` wrapper with progress and type safety
- `src/types/profile.d.ts` — RunnerProfile type
- `src/stores/profile-store.ts` — Zustand store for profile data (cache by userId)
- `src/components/admin/AdminLayout.tsx` — admin route shell with auth guard
- `src/components/admin/RoomsPanel.tsx` — room management
- `src/components/admin/UsersPanel.tsx` — user management
- `src/components/profile/RunnerDossierPanel.tsx` — profile view/edit modal
- `src/components/profile/AvatarDisplay.tsx` — reusable avatar with MXC resolution

---

## Sources

- `node_modules/matrix-js-sdk/lib/client.d.ts` — PRIMARY. All SDK method signatures verified directly. HIGH confidence.
- `node_modules/matrix-js-sdk/lib/http-api/interface.d.ts` — `UploadOpts`, `UploadResponse`, `FileType` types. HIGH confidence.
- `node_modules/matrix-js-sdk/lib/@types/events.d.ts` — `ReplacementEvent`, `RoomMessageEventContent`, `RelationType`. HIGH confidence.
- `node_modules/matrix-js-sdk/lib/@types/media.d.ts` — `ImageInfo`, `FileInfo`, `FileContent`, `ImageContent`. HIGH confidence.
- `node_modules/matrix-js-sdk/lib/http-api/fetch.d.ts` — `FetchHttpApi.authedRequest` signature. HIGH confidence.
- `node_modules/matrix-js-sdk/lib/http-api/prefix.d.ts` — `ClientPrefix`, `MediaPrefix` constants. HIGH confidence.
- Synapse User Admin API docs (matrix-org.github.io/synapse/latest/admin_api/user_admin_api.html) — endpoint paths and auth pattern. MEDIUM confidence (WebSearch verified).
- Synapse Room Admin API docs (matrix-org.github.io/synapse/latest/admin_api/rooms.html) — room endpoints. MEDIUM confidence (WebSearch verified).
- react-router npm registry (npmjs.com/package/react-router) — v7.13.0 is current, React 18+ compatible, package name is `react-router`. MEDIUM confidence (WebSearch verified).
- MSC4133 extended profiles — Synapse v1.123+ experimental, not stable spec — not used in v1.1.

---

*Stack research for: ShadowrunMatrixClient v1.1 (media, profiles, admin)*
*Researched: 2026-02-23*
