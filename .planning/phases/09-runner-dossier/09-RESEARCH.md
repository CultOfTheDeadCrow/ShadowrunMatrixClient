# Phase 9: Runner Dossier - Research

**Researched:** 2026-02-24
**Domain:** Matrix profile API, account_data custom namespaces, React modal overlay, avatar upload flow
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Dossier panel access**
- Two entry points: clicking your own entry in the member list AND clicking your avatar/name in the topbar
- Clicking any other user's member card also opens their dossier in read-only mode

**Panel style**
- Centered modal dialog overlay (not a side panel or route)
- Lands in view mode by default; an Edit button toggles into edit mode
- Edit mode is exclusive to your own dossier — other users' dossiers are always read-only

**Custom fields visibility**
- All custom fields (handle, faction/role, bio) are visible in both self and other-user read-only views
- Fields are hidden entirely when empty (no placeholder text shown for unset fields)
- Custom fields only surface inside the dossier modal — not in the member list or chat

**Field storage**
- Custom runner fields stored via Matrix custom namespace (account_data or profile extensions)
- Fields are tied to Matrix identity, not browser storage — persist across devices and sessions

**Editing model**
- Single Save button commits all field changes at once (display name, custom fields)
- Closing the modal with unsaved edits discards silently — no confirmation dialog
- During save: all fields disabled, spinner appears on the Save button
- On success: modal closes automatically
- On failure: modal stays open, inline error shown below the form

**Avatar upload flow**
- Trigger: clicking the avatar image in edit mode opens a file picker
- After file selection: preview the chosen image in the avatar slot with Confirm/Cancel buttons before uploading
- During upload: avatar area shows upload progress indicator (spinner/percentage)
- On upload failure: inline error shown in avatar area, previous avatar restored, form remains open for retry
- Avatar upload is independent of the Save button — uploads resolve to an MXC URL which is then included when Save is pressed

### Claude's Discretion
- Exact modal dimensions and responsive breakpoints
- Animation for modal open/close
- Visual hover/click affordance on the avatar (camera icon overlay, etc.)
- Whether to show faction and handle as separate fields or combined
- Error message copy for upload failures

### Deferred Ideas (OUT OF SCOPE)
- **Character sheets with dice throws** — Future milestone: dossier expands to include character stats, abilities, and interactive dice-roll buttons
- **CRT flicker reduction** — User noted a desire to reduce the flickering effect when the CRT filter is active; this is a separate visual/performance fix unrelated to runner dossier
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| PROF-01 | User can update their Matrix display name from within the app | `client.setDisplayName(name)` — straightforward SDK call; synthesizes `UserEvent.DisplayName` locally; MemberPanel re-renders on that event |
| PROF-02 | User can upload and change their profile avatar image | `uploadMedia()` from Phase 7 media.ts returns MXC URI; then `client.setAvatarUrl(mxcUri)`; render via `mxcToHttp()` + `useAuthenticatedBlobUrl()` pattern already in codebase |
| PROF-03 | User can set custom runner dossier fields: in-world handle, faction/role, and bio | Must use raw fetch to `/_matrix/client/v3/user/{userId}/account_data/net.shadowrun.runner_dossier` — SDK's `setAccountData` generics block custom namespaces; reads via `client.getAccountData()` with type cast |
| PROF-04 | User can view and edit their complete runner dossier in a dedicated panel | Centered modal overlay via `ReactDOM.createPortal` (established pattern from Phase 7 Lightbox); view/edit mode toggle; two entry points (member list click + topbar click) |
</phase_requirements>

## Summary

Phase 9 builds a centered modal dossier panel that lets users view and edit their Matrix identity (display name, avatar, custom fields). The tech falls into three distinct domains: (1) Matrix profile API for display name and avatar URL, (2) custom `account_data` for runner-specific fields, and (3) a React modal overlay rendered via `ReactDOM.createPortal`.

The Matrix SDK's `setDisplayName()` and `setAvatarUrl()` are clean and well-documented. The major trap is the custom `account_data` namespace: `setAccountData()` in matrix-js-sdk v41 uses `K extends keyof WritableAccountDataEvents` which is a closed TypeScript interface — `net.shadowrun.runner_dossier` is not in it. The workaround confirmed in STATE.md is to use raw `fetch()` for writes and `client.getAccountData()` with an explicit type cast for reads after sync delivers the event. This pattern exactly mirrors the Synapse Admin API pattern used in Phase 10.

The modal overlay pattern is already established via Phase 7's `Lightbox` component (`ReactDOM.createPortal` to `document.body`, z-index 10000). The avatar upload path is also already implemented in `src/lib/matrix/media.ts` (`uploadMedia()`, `mxcToHttp()`, `useAuthenticatedBlobUrl()`). This phase is mostly integration and UI work on an already-proven stack.

**Primary recommendation:** Build `lib/matrix/profile.ts` as the single module owning all profile operations (setDisplayName, setAvatarUrl, setRunnerDossier, getRunnerDossier), then build the DossierModal component using the portal/lightbox pattern from Phase 7, wired into MemberPanel click handlers and the StatusBar identity area.

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | ^41.0.0-rc.0 | Profile API (`setDisplayName`, `setAvatarUrl`, `getProfileInfo`) | Already in project; all profile mutations are SDK calls |
| React 19 | ^19.2.4 | Modal component, view/edit state | Already in project |
| ReactDOM.createPortal | built-in | Modal rendered at document.body above all overlays | Phase 7 Lightbox uses this; z-index 10001 for dossier |
| Zustand 5 | ^5.0.11 | Dossier open/closed state, active userId | Already in project; established pattern |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `uploadMedia()` from `src/lib/matrix/media.ts` | Phase 7 | Avatar file upload → MXC URI | Avatar upload in edit mode |
| `mxcToHttp()` + `useAuthenticatedBlobUrl()` | Phase 7 | Render avatar in modal | Any avatar `<img>` render |
| `useGlitchHover()` | Phase 6 | Glitch effect on interactive elements | Edit/Save/Cancel buttons |
| raw `fetch()` with Bearer token | native | Write custom account_data namespace | Only for `net.shadowrun.runner_dossier` writes |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| raw fetch for account_data writes | `client.http.authedRequest(Method.Put, ...)` | `authedRequest` also works but requires importing `Method` from sdk internals; raw fetch is cleaner and consistent with project |
| ReactDOM.createPortal | CSS `position: fixed` in AppLayout | Portal avoids z-index stacking context issues and keeps modal DOM separate from app tree |
| Zustand for modal open state | local useState in AppLayout | Zustand allows MemberPanel and StatusBar to open the modal without prop drilling |

**Installation:**
```bash
# No new packages required — all dependencies already installed
```

## Architecture Patterns

### Recommended Project Structure
```
src/
├── lib/matrix/
│   └── profile.ts           # NEW: setDisplayName, setAvatarUrl, setRunnerDossier, getRunnerDossier
├── stores/
│   └── dossier-store.ts     # NEW: { isOpen, targetUserId, open(userId), close() }
├── components/dossier/
│   ├── DossierModal.tsx     # NEW: centered modal portal, view/edit mode
│   └── AvatarEditor.tsx     # NEW: avatar preview, file picker, upload progress
└── styles/
    └── dossier.css          # NEW: modal overlay, dossier layout, avatar styles
```

CSS import added to `App.tsx` alongside existing style imports.

### Pattern 1: Modal Portal (Established — Phase 7 Lightbox)
**What:** `ReactDOM.createPortal` renders modal at `document.body` above all overlays.
**When to use:** Any centered overlay that must sit above CRT scanlines (z-index 9998) and ConnectionOverlay (z-index 1000).
**Example:**
```typescript
// Source: src/components/chat/MediaAttachment.tsx (Phase 7 Lightbox pattern)
import ReactDOM from 'react-dom'

function DossierModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return ReactDOM.createPortal(
    <div className="dossier-overlay" onClick={onClose}>
      <div className="dossier-panel" onClick={(e) => e.stopPropagation()}>
        {/* modal content */}
      </div>
    </div>,
    document.body
  )
}
```

### Pattern 2: setAccountData with Custom Namespace (Raw Fetch)
**What:** SDK's `setAccountData` uses `K extends keyof WritableAccountDataEvents` — custom namespaces like `net.shadowrun.runner_dossier` are not in that closed interface and cause TypeScript errors. Use raw fetch instead.
**When to use:** Writing any custom account_data namespace not in SDK's AccountDataEvents.
**Example:**
```typescript
// Source: Verified against matrix-js-sdk v41 src/client.ts lines 2226-2287
// The WritableAccountDataEvents interface at src/@types/event.ts:436 is closed.
// Custom namespaces MUST bypass the generic constraint via raw fetch.

export interface RunnerDossierData {
  handle?: string
  role?: string
  bio?: string
}

const DOSSIER_EVENT_TYPE = 'net.shadowrun.runner_dossier'

export async function setRunnerDossier(data: RunnerDossierData): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const userId = client.getUserId()
  if (!userId) throw new Error('No user ID')

  const homeserverUrl = client.getHomeserverUrl()
  const token = client.getAccessToken()

  const url = `${homeserverUrl}/_matrix/client/v3/user/${encodeURIComponent(userId)}/account_data/${DOSSIER_EVENT_TYPE}`

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error ?? `Failed to save dossier: ${res.status}`)
  }
}
```

### Pattern 3: Reading Custom account_data After Sync
**What:** After sync delivers the event, `client.getAccountData()` returns a `MatrixEvent | undefined`. Use `event.getContent<T>()` with a type cast to extract typed data.
**When to use:** Reading custom namespace account_data during component mount.
**Example:**
```typescript
// Source: Verified against matrix-js-sdk v41 src/client.ts lines 2295-2302
export function getRunnerDossier(): RunnerDossierData {
  const client = getMatrixClient()
  if (!client) return {}

  const event = client.getAccountData(
    DOSSIER_EVENT_TYPE as keyof AccountDataEvents  // type cast required
  )
  if (!event) return {}

  return event.getContent<RunnerDossierData>()
}
```

Note: The type cast `as keyof AccountDataEvents` is the documented workaround. The SDK reads fine from the local store — the data is there after sync, TypeScript just can't verify the type. Alternatively, use `client.getAccountDataFromServer()` for a network-based read before sync completes.

### Pattern 4: Display Name Update (SDK — no raw fetch needed)
**What:** `client.setDisplayName()` in the SDK synthesizes a `UserEvent.DisplayName` event locally because Synapse doesn't emit one. This means MemberPanel can listen to `UserEvent.DisplayName` and re-render immediately.
**When to use:** Saving the display name field in the dossier form.
**Example:**
```typescript
// Source: Verified against matrix-js-sdk v41 src/client.ts lines 4340-4355
// setDisplayName already synthesizes UserEvent.DisplayName — no manual emit needed
await client.setDisplayName(newName)
// MemberPanel UserEvent.Presence listener will NOT catch this;
// need a dedicated UserEvent.DisplayName listener or force presenceTick increment
```

### Pattern 5: Avatar Upload Flow (Phase 7 uploadMedia Pattern)
**What:** File picker → local preview → confirm → `uploadMedia()` → MXC URI stored in component state → included in Save payload via `client.setAvatarUrl(mxcUri)`.
**When to use:** Avatar change in edit mode.
**Example:**
```typescript
// Source: src/lib/matrix/media.ts (Phase 7 established pattern)
// Avatar upload is INDEPENDENT of the Save button.
// The MXC URI is resolved before Save; Save calls setAvatarUrl(pendingMxcUri).
const mxcUri = await uploadMedia(file, (progress) => {
  setUploadProgress(progress.loaded / progress.total)
})
setPendingAvatarMxcUri(mxcUri)
// On Save: await client.setAvatarUrl(pendingAvatarMxcUri)
```

### Pattern 6: Avatar Render in Modal (Authenticated Blob URL)
**What:** Avatars are served from Synapse 1.146+ authenticated media endpoints. Must use `useAuthenticatedBlobUrl(httpUrl)` — cannot use `<img src={mxcToHttp(url)}>` directly.
**When to use:** Anywhere an avatar image is displayed.
**Example:**
```typescript
// Source: src/components/chat/MediaAttachment.tsx + src/lib/matrix/media.ts (Phase 7)
const httpUrl = mxcToHttp(avatarMxcUri, 128, 128)  // thumbnail dimensions
const [blobUrl, loading] = useAuthenticatedBlobUrl(httpUrl)

// In JSX:
{blobUrl ? <img src={blobUrl} /> : <div className="avatar-initials">{initial}</div>}
```

### Pattern 7: Zustand Store for Modal Open State
**What:** A small Zustand store holds `{ isOpen, targetUserId }`. MemberPanel and StatusBar call `open(userId)` on click. AppLayout renders `{isOpen && <DossierModal />}`.
**When to use:** Any time two disconnected components need to trigger the same modal.
**Example:**
```typescript
// Source: Pattern established in presence-store.ts and room-store.ts
interface DossierState {
  isOpen: boolean
  targetUserId: string | null
  open: (userId: string) => void
  close: () => void
}

export const useDossierStore = create<DossierState>((set) => ({
  isOpen: false,
  targetUserId: null,
  open: (userId) => set({ isOpen: true, targetUserId: userId }),
  close: () => set({ isOpen: false, targetUserId: null }),
}))
```

### Pattern 8: View/Edit Mode Distinction
**What:** Modal starts in view mode. Edit button only appears when `targetUserId === client.getUserId()`. Clicking Edit switches to edit mode within the same modal.
**When to use:** Dossier modal mode management.

### Anti-Patterns to Avoid
- **Calling `client.setAccountData()` with custom namespace:** TypeScript error — `net.shadowrun.runner_dossier` is not in `WritableAccountDataEvents`. Use raw fetch.
- **Direct `<img src={mxcToHttp(url)}>` for avatars:** Breaks on Synapse 1.146+ authenticated media. Must use `useAuthenticatedBlobUrl()`.
- **Storing pending avatar MXC in account_data:** Avatar URL goes to `client.setAvatarUrl()` (Matrix profile), not account_data.
- **Listening for `UserEvent.Presence` to detect display name changes:** Wrong event. Listen to `UserEvent.DisplayName` specifically.
- **Using react-router for the dossier panel:** The CONTEXT.md explicitly says "centered modal dialog overlay (not a side panel or route)." The project doesn't use react-router yet (planned for Phase 10).
- **Blocking Save on avatar upload:** Avatar upload resolves independently to an MXC URI. Save just calls `setAvatarUrl(pendingMxcUri)` if one is set.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| File upload to Matrix | Custom upload logic | `uploadMedia()` from `src/lib/matrix/media.ts` | Already handles abort, progress, MXC validation |
| Authenticated image display | Custom fetch in component | `useAuthenticatedBlobUrl()` from `src/lib/matrix/media.ts` | Handles revocation, loading state, Authorization header |
| MXC URI resolution | Direct `mxcUrlToHttp()` | `mxcToHttp()` from `src/lib/matrix/media.ts` | Wrapper enforces `useAuthentication: true` — critical for Synapse 1.146+ |
| Modal overlay | `position: fixed` in-place | `ReactDOM.createPortal(…, document.body)` | Escapes stacking context; Phase 7 established this pattern |
| User color fallback | Random color | `getUserColor(userId)` from `src/lib/utils/colors.ts` | Deterministic HSL — consistent with presence panel and voice panel |

**Key insight:** Phase 7 media.ts already contains all the primitives needed for avatar upload and display. Phase 9 just calls them with different data (profile avatar vs. chat image).

## Common Pitfalls

### Pitfall 1: setAccountData TypeScript Generic Blockage
**What goes wrong:** Calling `client.setAccountData('net.shadowrun.runner_dossier', data)` produces a TypeScript compile error because `'net.shadowrun.runner_dossier'` is not assignable to `keyof WritableAccountDataEvents`.
**Why it happens:** The SDK interface `WritableAccountDataEvents` is closed — it only contains known Matrix spec event types. Custom namespaces are not in it.
**How to avoid:** Use raw `fetch()` for the PUT to `/_matrix/client/v3/user/{userId}/account_data/{type}`. For reads, use `client.getAccountData(type as keyof AccountDataEvents)` with a type cast.
**Warning signs:** TypeScript error "Argument of type 'string' is not assignable to parameter of type 'keyof WritableAccountDataEvents'."

### Pitfall 2: Display Name Not Reflected in Member List After Save
**What goes wrong:** After `client.setDisplayName()` succeeds, the member list still shows the old name.
**Why it happens:** MemberPanel listens to `UserEvent.Presence` but not `UserEvent.DisplayName`. The SDK does synthesize the DisplayName event (confirmed in client.ts:4348), but MemberPanel doesn't respond to it.
**How to avoid:** Add a `UserEvent.DisplayName` listener in MemberPanel that increments `presenceTick` (same mechanism already used for presence updates). OR force a member list reload from the dossier store's `close()` action.
**Warning signs:** Display name saves without error but MemberPanel still shows old name.

### Pitfall 3: Own Display Name in StatusBar Shows stale userId
**What goes wrong:** StatusBar renders `{userId}` (the raw Matrix ID like `@runner:server`). After setDisplayName, StatusBar still shows the Matrix ID.
**Why it happens:** StatusBar uses `useAuthStore.userId` which is the immutable Matrix user ID. The user's display name is separate from their user ID.
**How to avoid:** The CONTEXT.md entry points include "clicking your avatar/name in the topbar." The topbar should show the display name (or at minimum a clickable target), resolved live from `client.getUser(userId)?.displayName`. Subscribe to `UserEvent.DisplayName` to re-render when it changes.
**Warning signs:** StatusBar shows `@user:server` even after display name is set.

### Pitfall 4: Account Data Not Available Before Sync Completes
**What goes wrong:** `client.getAccountData('net.shadowrun.runner_dossier' as ...)` returns `undefined` on first open if called before the initial sync delivers the account_data event.
**Why it happens:** `getAccountData()` reads from the local client store, which is only populated after sync delivers the event.
**How to avoid:** The modal is only accessible after the app is fully synced (user is in AppLayout). In practice this is safe — by the time the user can open the dossier, sync has completed. If needed, `getAccountDataFromServer()` forces a network read.
**Warning signs:** Custom fields show empty on first session but populate after page refresh.

### Pitfall 5: Avatar File Preview Shows Browser Object URL, Not Authenticated Blob URL
**What goes wrong:** For the "pre-upload preview" (showing selected file before confirming), using `URL.createObjectURL(file)` is correct. But for the "current avatar from Matrix" display, `URL.createObjectURL` won't work — the avatar is at an authenticated MXC endpoint.
**Why it happens:** Pre-upload preview is a local file (no auth needed). Current avatar is served from Synapse (needs auth header).
**How to avoid:** Two distinct paths: (1) pre-upload preview uses `URL.createObjectURL(file)` directly, (2) current avatar uses `mxcToHttp()` + `useAuthenticatedBlobUrl()`. Revoke the object URL on cancel/unmount.
**Warning signs:** Pre-upload preview works but current avatar doesn't display, or vice versa.

### Pitfall 6: Modal z-index Below CRT or ConnectionOverlay
**What goes wrong:** Dossier modal is obscured by CRT scanlines (z-index 9998) or ConnectionOverlay (z-index 1000).
**Why it happens:** If the modal is not rendered via `ReactDOM.createPortal`, it inherits parent stacking context.
**How to avoid:** Use `ReactDOM.createPortal(…, document.body)` with `z-index: 10001` on the overlay. Phase 7 Lightbox uses z-index 10000 — dossier should be 10001 to sit above the lightbox if both somehow open.
**Warning signs:** Modal appears but CRT scanlines draw on top of it, or ConnectionOverlay covers it.

### Pitfall 7: getProfileInfo for Other Users Needs Network Call
**What goes wrong:** `client.getUser(userId)?.avatarUrl` may be `undefined` for users who haven't sent any events to the client's local store.
**Why it happens:** The SDK only populates User objects when it receives events from that user. In a room with many members, some may have no events yet.
**How to avoid:** For reading other users' avatars and display names, use `client.getProfileInfo(userId)` which hits the API. This is an async call — show a loading state while it resolves.
**Warning signs:** Other-user dossier shows empty avatar and userId as name.

## Code Examples

Verified patterns from official sources:

### Matrix SDK setDisplayName
```typescript
// Source: matrix-js-sdk v41 src/client.ts:4340-4355
// setDisplayName synthesizes UserEvent.DisplayName locally (Synapse workaround)
// The User object is updated synchronously; the event fires immediately after.
const client = getMatrixClient()
await client.setDisplayName('Shadowrunner_42')
// client.getUser(userId)?.displayName === 'Shadowrunner_42' immediately after await
```

### Matrix SDK setAvatarUrl
```typescript
// Source: matrix-js-sdk v41 src/client.ts:4357-4370
// setAvatarUrl synthesizes UserEvent.AvatarUrl locally (Synapse workaround)
// Takes an MXC URI — NOT an HTTP URL
await client.setAvatarUrl('mxc://matrix.example.com/abc123')
```

### Custom account_data Write (Raw Fetch)
```typescript
// Source: Derived from matrix-js-sdk v41 src/client.ts:2278-2289 (setAccountDataRaw pattern)
// WritableAccountDataEvents at src/@types/event.ts:436 is closed — custom namespaces require bypass
const res = await fetch(
  `${homeserverUrl}/_matrix/client/v3/user/${encodeURIComponent(userId)}/account_data/net.shadowrun.runner_dossier`,
  {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ handle: 'Neon', role: 'Decker', bio: 'For hire.' }),
  }
)
```

### Custom account_data Read (Type Cast)
```typescript
// Source: matrix-js-sdk v41 src/client.ts:2295 — getAccountData returns MatrixEvent | undefined
import type { AccountDataEvents } from 'matrix-js-sdk'

const event = client.getAccountData(
  'net.shadowrun.runner_dossier' as keyof AccountDataEvents
)
const dossier = event?.getContent<{ handle?: string; role?: string; bio?: string }>() ?? {}
```

### getProfileInfo for Other Users
```typescript
// Source: matrix-js-sdk v41 src/client.ts:7319-7329
// Returns { displayname?: string; avatar_url?: string }
const profile = await client.getProfileInfo('@other_user:matrix.example.com')
const displayName = profile.displayname ?? userId
const avatarMxc = profile.avatar_url  // mxc:// URI if set, undefined if not
```

### Avatar Render in Dossier Modal
```typescript
// Source: src/lib/matrix/media.ts (Phase 7 pattern — useAuthenticatedBlobUrl)
// avatarMxc is the mxc:// URI from Matrix profile or SDK User object
const httpUrl = mxcToHttp(avatarMxc, 128, 128)
const [blobUrl, loading] = useAuthenticatedBlobUrl(httpUrl)

return blobUrl
  ? <img src={blobUrl} className="dossier-avatar-img" alt="Runner avatar" />
  : <div className="dossier-avatar-initials">{initial}</div>
```

### DossierModal Mount in AppLayout
```typescript
// Source: Pattern from VoicePeerPanel (conditional sibling in AppLayout)
// AppLayout.tsx — add alongside existing conditionals:
const { isOpen, targetUserId, close } = useDossierStore()

// In JSX:
{isOpen && targetUserId && (
  <DossierModal userId={targetUserId} onClose={close} />
)}
```

### MemberPanel Click Handler for Dossier
```typescript
// Source: Pattern derived from member-item div in MemberPanel.tsx
const { open: openDossier } = useDossierStore()

<div
  key={member.userId}
  className="member-item member-item--clickable"
  onClick={() => openDossier(member.userId)}
>
  {/* existing content */}
</div>
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `client.setAccountData()` for all types | Raw fetch for custom namespaces | SDK v28+ (TS generics tightened) | Custom namespaces must bypass TypeScript |
| `mxcUrlToHttp()` direct | `mxcToHttp()` wrapper with `useAuthentication: true` | Synapse 1.146 (Jan 2026) | All media URLs need auth — established in Phase 7 |
| Display name from Member event only | `setDisplayName()` synthesizes `UserEvent.DisplayName` locally | SDK response to Synapse bug | Can react immediately to own display name changes |

**Deprecated/outdated:**
- Direct `client.mxcUrlToHttp()` calls: forbidden in this project (Phase 07-01 decision). Always use `mxcToHttp()` wrapper.
- `setAccountData()` for custom namespaces: not deprecated per se, but TypeScript generics block it — raw fetch is the practical solution.

## Open Questions

1. **Account data availability for other users' custom fields**
   - What we know: Matrix `account_data` is private — only the owner can read their own. `PROF-05` (cross-user custom field visibility) is explicitly deferred to v1.2+ in REQUIREMENTS.md.
   - What's unclear: The CONTEXT.md says "All custom fields are visible in both self and other-user read-only views." This contradicts the REQUIREMENTS.md note about account_data being private.
   - Recommendation: Re-read CONTEXT.md carefully — "visible in both self and other-user read-only views" means the OTHER user's dossier shows THEIR OWN fields (which only they can set). When YOU view someone else's dossier, you see their fields only if they have shared them. In v1.1, reading other users' custom fields from account_data is NOT possible. The planner should clarify: for Phase 9, the other-user read-only view may only show Matrix standard profile fields (display name, avatar) without the custom fields (handle, role, bio). PROF-05 is out of scope. This is the most significant ambiguity.

2. **StatusBar topbar click target**
   - What we know: One entry point is "clicking your avatar/name in the topbar." The StatusBar currently shows `{userId}` (raw Matrix ID) with a `PresenceGlow` wrapper. There is no avatar shown in the StatusBar.
   - What's unclear: Does the user want a proper avatar rendered in the StatusBar, or just a clickable username label?
   - Recommendation: Make the `{userId}` span (or a new display-name span) clickable and open the user's own dossier. Adding an avatar to the StatusBar is at Claude's discretion but likely good UX. If adding avatar: resolve display name live from SDK, render with `useAuthenticatedBlobUrl`.

## Sources

### Primary (HIGH confidence)
- matrix-js-sdk v41 installed source `/node_modules/matrix-js-sdk/src/client.ts` — verified `setDisplayName`, `setAvatarUrl`, `setAccountData`, `getAccountData`, `setAccountDataRaw`, `getProfileInfo` signatures and implementations
- matrix-js-sdk v41 installed source `/node_modules/matrix-js-sdk/src/@types/event.ts` — verified `AccountDataEvents` is a closed interface; `net.shadowrun.runner_dossier` is not in `WritableAccountDataEvents`
- matrix-js-sdk v41 installed source `/node_modules/matrix-js-sdk/src/models/user.ts` — verified `UserEvent.DisplayName` and `UserEvent.AvatarUrl` event constants and User model fields
- `src/lib/matrix/media.ts` — `uploadMedia()`, `mxcToHttp()`, `useAuthenticatedBlobUrl()` all confirmed present and working (Phase 7)
- `src/components/chat/MediaAttachment.tsx` — `ReactDOM.createPortal` lightbox pattern confirmed
- `.planning/STATE.md` Phase 9 pre-phase context — confirmed raw fetch workaround and custom namespace pattern

### Secondary (MEDIUM confidence)
- [MatrixClient official docs](https://matrix-org.github.io/matrix-js-sdk/classes/matrix.MatrixClient.html) — API signatures confirmed via WebFetch

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already in project; no new installs
- Architecture: HIGH — portal pattern, Zustand pattern, raw fetch pattern all verified against actual codebase
- Pitfalls: HIGH — custom account_data TypeScript blockage verified against installed SDK source; other pitfalls derived from project history in STATE.md

**Research date:** 2026-02-24
**Valid until:** 2026-03-24 (matrix-js-sdk stable for this version; account_data spec is stable)
