---
phase: all
reviewed: 2026-05-08T00:00:00Z
depth: deep
files_reviewed: 101
files_reviewed_list:
  - Containerfile
  - dev-server.sh
  - docker-compose.yml
  - index.html
  - nginx.conf
  - scripts/99-autoreload.sh
  - scripts/couchdb-entrypoint.sh
  - scripts/provision-users.sh
  - scripts/server-update.logrotate
  - scripts/update-server.sh
  - sheet-service/Containerfile
  - sheet-service/package.json
  - sheet-service/src/auth.js
  - sheet-service/src/db.js
  - sheet-service/src/index.js
  - sheet-service/src/routes/sheets.js
  - sheet-service/src/validate.js
  - sheet-service/test.sh
  - src/admin/adminApi.ts
  - src/admin/AdminLayout.tsx
  - src/admin/RoomsPanel.tsx
  - src/admin/UsersPanel.tsx
  - src/App.tsx
  - src/components/auth/LoginPrompt.tsx
  - src/components/auth/LoginScreen.tsx
  - src/components/auth/SessionExpiredScreen.tsx
  - src/components/auth/SyncScreen.tsx
  - src/components/auth/TabBlockedScreen.tsx
  - src/components/chat/ChatView.tsx
  - src/components/chat/DateSeparator.test.tsx
  - src/components/chat/DateSeparator.tsx
  - src/components/chat/MediaAttachment.tsx
  - src/components/chat/MemberPanel.tsx
  - src/components/chat/MessageActions.test.tsx
  - src/components/chat/MessageActions.tsx
  - src/components/chat/MessageComposer.test.tsx
  - src/components/chat/MessageComposer.tsx
  - src/components/chat/MessageGroup.tsx
  - src/components/chat/MessageItem.test.tsx
  - src/components/chat/MessageItem.tsx
  - src/components/chat/MessageList.test.tsx
  - src/components/chat/MessageList.tsx
  - src/components/chat/NewMessagesIndicator.tsx
  - src/components/chat/TypingIndicator.test.tsx
  - src/components/chat/TypingIndicator.tsx
  - src/components/dice/DiceRollDialog.tsx
  - src/components/dossier/AvatarEditor.tsx
  - src/components/dossier/DossierModal.tsx
  - src/components/forum/ForumView.tsx
  - src/components/forum/ThreadListItem.tsx
  - src/components/forum/ThreadList.tsx
  - src/components/forum/ThreadPost.tsx
  - src/components/forum/ThreadReply.tsx
  - src/components/forum/ThreadView.tsx
  - src/components/layout/AppLayout.tsx
  - src/components/layout/StatusBar.tsx
  - src/components/presence/PresenceGlow.tsx
  - src/components/presence/PresenceSelector.tsx
  - src/components/presence/SystemMessage.tsx
  - src/components/rooms/RoomGroup.tsx
  - src/components/rooms/RoomListItem.test.tsx
  - src/components/rooms/RoomListItem.tsx
  - src/components/rooms/RoomList.tsx
  - src/components/shared/ConnectionOverlay.tsx
  - src/components/shared/GlitchEffect.test.tsx
  - src/components/shared/GlitchEffect.tsx
  - src/components/shared/TypingText.test.tsx
  - src/components/shared/TypingText.tsx
  - src/components/sheet/SheetPanel.tsx
  - src/components/voice/VoiceBar.tsx
  - src/components/voice/VoicePeerPanel.tsx
  - src/hooks/useAmbientGlitch.ts
  - src/hooks/useAutoScroll.ts
  - src/hooks/useCRTToggle.ts
  - src/hooks/useGlitchHover.ts
  - src/hooks/useMatrixClient.ts
  - src/hooks/useMultiTabDetection.ts
  - src/hooks/useRoomTimeline.ts
  - src/hooks/useScrollPagination.ts
  - src/hooks/useSyncState.ts
  - src/hooks/useVoiceSession.ts
  - src/lib/audio/sounds.ts
  - src/lib/dice/sr5.test.ts
  - src/lib/dice/sr5.ts
  - src/lib/matrix/auth.ts
  - src/lib/matrix/client.ts
  - src/lib/matrix/media.ts
  - src/lib/matrix/messaging.ts
  - src/lib/matrix/presence.ts
  - src/lib/matrix/profile.ts
  - src/lib/matrix/sync.ts
  - src/lib/matrix/threading.ts
  - src/lib/sheets/api.ts
  - src/lib/utils/colors.test.ts
  - src/lib/utils/colors.ts
  - src/lib/utils/env.ts
  - src/lib/voice/signaling.ts
  - src/lib/voice/speaking.ts
  - src/lib/voice/webrtc.ts
  - src/main.tsx
  - src/stores/auth-store.ts
  - src/stores/connection-store.ts
  - src/stores/dossier-store.ts
  - src/stores/forum-store.ts
  - src/stores/message-store.test.ts
  - src/stores/message-store.ts
  - src/stores/presence-store.ts
  - src/stores/room-store.test.ts
  - src/stores/room-store.ts
  - src/stores/sheet-store.ts
  - src/stores/voice-store.ts
  - src/test/setup.ts
  - src/types/presence.ts
  - synapse/homeserver.yaml.template
findings:
  critical: 9
  warning: 14
  info: 4
  total: 27
status: issues_found
---

# Full Project Code Review

**Reviewed:** 2026-05-08
**Depth:** deep
**Files Reviewed:** 101
**Status:** issues_found

## Summary

Full project review of the Shadowrun Matrix Client: a React/TypeScript SPA, a Node.js/Express sheet-service backend, and a Docker Compose production deployment. The codebase is generally well-structured with thoughtful handling of Matrix protocol edge cases. However, several significant security issues were found across the backend API, shell scripts, and client-side auth handling — including a privilege escalation path in the sheet-service authorization model and access-token exposure via localStorage persistence. Infrastructure configuration also has missing security headers and a broken healthcheck. Cross-file analysis revealed two race conditions and an unbounded memory leak in the auth token cache.

---

## Critical Issues

### CR-01: Hardcoded CouchDB password in dev-server.sh and test.sh

**File:** `dev-server.sh:17` and `sheet-service/test.sh:5`
**Issue:** The CouchDB admin password `"shadowrun-dev-couch"` is hardcoded as a default value in both files. The dev script uses it in curl URL credentials (`http://admin:${COUCHDB_PASSWORD}@...`) which places the password in shell history, process lists (`ps aux`), and container environment variables. The test script embeds the full credential URL including password in the default `COUCHDB_URL` variable visible in `ps` output when the process runs.
**Fix:** Remove the hardcoded default from both files. Require the variable to be set explicitly (`COUCHDB_PASSWORD:?must be set`). For dev workflow, document that callers must `export COUCHDB_PASSWORD=...` before running the script or use a secrets file that is gitignored.

```sh
# dev-server.sh line 17 — change:
COUCHDB_PASSWORD="${COUCHDB_PASSWORD:-shadowrun-dev-couch}"
# to:
COUCHDB_PASSWORD="${COUCHDB_PASSWORD:?COUCHDB_PASSWORD must be set}"

# test.sh line 5 — change:
COUCH_URL="${COUCHDB_URL:-http://admin:shadowrun-dev-couch@localhost:5984}"
# to:
COUCH_URL="${COUCHDB_URL:?COUCHDB_URL must be set (include credentials)}"
```

---

### CR-02: Auth token cache in sheet-service has no maximum size — unbounded memory growth

**File:** `sheet-service/src/auth.js:6-9`
**Issue:** The in-memory `cache` Map that stores validated Matrix tokens has no size limit and no eviction beyond TTL expiry. A malicious or misbehaving client can create millions of unique invalid tokens, each of which calls Synapse (fails), then is never cached — but each failed call path still hits the Synapse network. More practically: each cached valid entry persists for 60 seconds but is never evicted if that entry is never re-requested before expiry. Over a long-running process with token rotation (e.g., after a Matrix session expires and a new token is issued), the map grows without bound. With high user volume this becomes a memory exhaustion DoS vector.

The same issue affects `gmCache` in `routes/sheets.js:11`.

**Fix:** Use an LRU cache (e.g., `lru-cache` npm package) with a hard maximum entry count:

```js
const { LRUCache } = require('lru-cache')
const cache = new LRUCache({ max: 10_000, ttl: CACHE_TTL_MS })
```

---

### CR-03: GM authorization check uses user-controlled power levels — privilege escalation

**File:** `sheet-service/src/routes/sheets.js:13-54`
**Issue:** The `isRequesterGm` function grants GM-level write access to any sheet if the requesting user has power level ≥ 50 **in any room they are joined to**. This means a user who creates their own private Matrix room and sets their own power level to ≥ 50 within that room passes the GM check. The check uses the requester's own bearer token to query their joined rooms (`/_matrix/client/v3/joined_rooms`) and their power levels in those rooms. Any user can create a room, elevate themselves to PL 50 in that room, and then write arbitrary character sheets for any other user.

**Fix:** GM authorization must be checked against a specific known admin room or a server-admin-controlled list, not any arbitrary room. Either:
1. Designate a specific room ID (config env var `GM_ROOM_ID`) and only check power levels in that room.
2. Use Synapse's server admin API to check whether the user is a server admin (power level ≥ 100 in the homeserver's admin room), called server-side from the sheet service using a service token.

```js
// Instead of checking all joined_rooms, check one designated room:
const GM_ROOM_ID = process.env.GM_ROOM_ID
if (!GM_ROOM_ID) { return false }  // fail-closed if not configured
const plRes = await fetch(
  `${SYNAPSE_INTERNAL_URL}/_matrix/client/v3/rooms/${encodeURIComponent(GM_ROOM_ID)}/state/m.room.power_levels/`,
  { headers: { Authorization: `Bearer ${token}` } }
)
```

---

### CR-04: Access token persisted to localStorage — credential exposure

**File:** `src/stores/auth-store.ts:65-72`
**Issue:** The Zustand `persist` middleware stores `accessToken`, `userId`, `deviceId`, and `homeserverUrl` to `localStorage` under the key `shadowrun-auth-storage`. localStorage is readable by any JavaScript on the page, including injected scripts from XSS and browser extensions. A Matrix access token is a long-lived credential — once stolen, an attacker has full access to the user's Matrix account until the token is explicitly invalidated. The token is never rotated here; the same token survives indefinitely across browser restarts.

**Fix:** At minimum, use `sessionStorage` instead of `localStorage` so the credential is cleared on tab close. For production, consider not persisting the token at all and requiring re-authentication on page reload (standard for security-sensitive apps). If cross-session persistence is a product requirement, the token should be stored in an HttpOnly cookie managed by the server, not in JS-accessible storage.

```ts
// Change:
storage: createJSONStorage(() => localStorage),
// To:
storage: createJSONStorage(() => sessionStorage),
```

---

### CR-05: nginx config missing security headers — XSS and clickjacking exposure

**File:** `nginx.conf:29-106`
**Issue:** The HTTPS server block has no `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, or `Referrer-Policy` headers. The absence of `X-Frame-Options: DENY` and a CSP `frame-ancestors` directive means the app can be embedded in an iframe for clickjacking attacks. The absence of `X-Content-Type-Options: nosniff` allows MIME sniffing. For a chat app that renders user-provided content (messages, room names, avatar URLs), these headers are a required baseline defense.

**Fix:** Add the following to the HTTPS `server` block:

```nginx
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Content-Security-Policy "default-src 'self'; connect-src 'self' https:; img-src 'self' blob: data:; media-src 'self' blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';" always;
```

---

### CR-06: WebRTC signaling accepts signals from any Matrix room member without origin validation

**File:** `src/hooks/useVoiceSession.ts:197-210`
**Issue:** The signaling listener filters on `r?.roomId !== roomId` and `e.getSender() === localUserId` (skip own), but any member of the voice room can send arbitrary signaling messages (`offer`, `answer`, `ice-candidate`, `join`, `disconnect`, `mute`) to any other member. This allows a malicious room member to:
1. Send a `disconnect` signal targeting another user's session, forcibly removing all peers from their voice session.
2. Forge `mute` signals to make the UI display incorrect mute state for another peer.
3. Send crafted `offer`/`answer` signals attempting to renegotiate connections through the perfect negotiation path.

The `to` field is set by the sender and trusted by the receiver. A malicious sender can spoof `signal.to = '*'` or `signal.to = victimUserId` to reach any participant.

**Fix:** In `handleSignal`, validate that `signal.from` matches `e.getSender()` — the Matrix event sender cannot be forged by room members:

```ts
const signal = e.getContent() as VoiceSignal
// Validate from field matches actual Matrix event sender
if (signal.from !== e.getSender()) return
```

Additionally, `disconnect` handling should be treated as advisory only and not immediately tear down connections; instead it should trigger a connection state check.

---

### CR-07: `isThreadRoot` false-positive — m.replace edit events treated as thread roots

**File:** `src/lib/matrix/threading.ts:18-31`
**Issue:** `isThreadRoot` returns `true` for any `m.room.message` event whose `m.relates_to.rel_type` is NOT `'m.thread'` or `'m.in_reply_to'`. Edit events use `rel_type: 'm.replace'` — these are not excluded by the current check and will be treated as new thread roots in forum rooms. A user editing any message in a forum room will cause a ghost thread to appear in the thread list, with the edit event as the root. Clicking the ghost thread shows no body (edit events use `m.new_content`, not `body` at the top level), producing a confusing empty thread.

**Fix:** Explicitly exclude `m.replace` relation type:

```ts
// Exclude thread replies, in-reply-to, AND edit (replace) events
if (relType === 'm.thread' || relType === 'm.in_reply_to' || relType === 'm.replace') return false
```

---

### CR-08: db.js — `getDb()` can return `null` and callers do not guard it

**File:** `sheet-service/src/db.js:23-25` and `sheet-service/src/routes/sheets.js:73,89`
**Issue:** `getDb()` returns `db` which is initialized as `null` and only set after `ensureDb()` completes. In `routes/sheets.js`, both the GET and PUT handlers call `const db = getDb()` and then immediately use it (`db.get(...)`, `db.insert(...)`) without checking for null. If `ensureDb()` races (e.g., the route handler is called before the promise resolves due to an import order issue) or if `ensureDb()` fails and the error is not caught before `app.listen`, `db` will be null and calling `db.get()` will throw `TypeError: Cannot read properties of null`. This crash would return a 500 with no useful message but also silently eat the error.

More critically: `index.js` calls `ensureDb().then(() => app.listen(...))` so if `ensureDb` throws, `app.listen` never runs. However if the process is started and `ensureDb` is called a second time (e.g., after a CouchDB restart), `db` could be temporarily null between the throw and any recovery path.

**Fix:** Add a null guard in both route handlers:

```js
const db = getDb()
if (!db) return res.status(503).json({ error: 'Database not ready' })
```

---

### CR-09: `useVoiceSession` auto-joins voice room without user gesture — microphone access denied silently

**File:** `src/hooks/useVoiceSession.ts:317-326`
**Issue:** The `useEffect` at line 317 calls `joinVoice(activeRoomId)` automatically whenever `activeRoomId` changes to a voice room. `joinVoice` calls `navigator.mediaDevices.getUserMedia(...)`, which requires a user gesture in modern browsers. Switching rooms by clicking a room-list item does constitute a user gesture, but the `useEffect` fires **asynchronously** after the render — the microtask runs after the event handler has returned. Depending on browser and browser version, this breaks the user-gesture requirement for `getUserMedia`, causing a `NotAllowedError` silently swallowed by the generic error handler. The user sees nothing happen; the voice session state is cleaned up but no explanation is shown.

Additionally, auto-joining a voice session without explicit user intent ("I clicked this room, not a join button") is a UX violation that could lead to unintentional microphone activation.

**Fix:** Remove the auto-join `useEffect` entirely. Require an explicit user action (a "Join Voice" button in the ChatView for voice rooms) that calls `joinVoice` directly inside the click handler, preserving the user-gesture context.

---

## Warnings

### WR-01: `provision-users.sh` passes passwords as command-line arguments — visible in process list

**File:** `scripts/provision-users.sh:16-21`
**Issue:** Passwords read from `users.txt` are passed to `register_new_matrix_user --password "$password"` as a CLI argument. Any process on the system running `ps aux` at that moment will see the password in cleartext in the argument list.
**Fix:** Use the `--password-stdin` flag if available, or pass the password via a pipe/stdin:

```sh
echo "$password" | podman compose exec -T synapse register_new_matrix_user \
  --config /data/homeserver.yaml \
  --user "$username" \
  --no-admin \
  -p -  # read password from stdin
```

---

### WR-02: `update-server.sh` runs `apt-get upgrade -y` unattended without pinned versions

**File:** `scripts/update-server.sh:39`
**Issue:** `DEBIAN_FRONTEND=noninteractive apt-get upgrade -y` upgrades all packages without reviewing changelogs or pinning versions. In an automated server update script, this can break service dependencies, unexpectedly change kernel versions, or apply security patches that change configuration file formats. If this script is run via cron, a broken upgrade can take down the entire server silently.
**Fix:** At minimum, add `apt-get upgrade --dry-run` output to a log file before applying. Consider using `apt-get --only-upgrade install <explicit-package-list>` or Ansible for controlled upgrades.

---

### WR-03: `useMatrixClient` hook registers sync listener but does not clean it up on credential change

**File:** `src/hooks/useMatrixClient.ts:31-38`
**Issue:** `startSync` (in `src/lib/matrix/sync.ts`) calls `client.on(ClientEvent.Sync, ...)` to register a sync state listener, but the cleanup path in the `useEffect` return function calls `stopSync(matrixClient)` and `destroyMatrixClient()`. `destroyMatrixClient` calls `matrixClient.removeAllListeners()` — which removes ALL listeners on the client, including ones registered by other hooks (e.g., `useRoomTimeline`, `useVoiceSession`). If credentials change (e.g., token refresh), the old client is destroyed and a new one is created, but any hook that captured a reference to the old client object (not the new one) and registered listeners on it will have those listeners wiped.

Separately, `setSyncState` is used inside the `startSync` callback but is not listed in the `useEffect` dependency array (line 49). This means if `setSyncState` identity changes (unlikely with Zustand but not guaranteed), the stale closure will call the old version.
**Fix:** Add `setSyncState` to the dependency array. Replace `removeAllListeners()` in `destroyMatrixClient` with targeted listener removal.

---

### WR-04: `loginWithPassword` does not destroy the temporary client — potential event listener leak

**File:** `src/lib/matrix/auth.ts:12-30`
**Issue:** `loginWithPassword` creates a `tempClient` via `sdk.createClient(...)` for the sole purpose of calling `loginRequest`. This temporary client is never stopped or destroyed. The Matrix SDK attaches internal timers and may start network requests (retry logic, connection timeouts). After the login completes, `tempClient` remains in memory with active timers until garbage collected, which may never happen if the SDK holds internal self-references.
**Fix:** Call `tempClient.stopClient()` after extracting the session data:

```ts
const loginResponse = await tempClient.loginRequest(...)
tempClient.stopClient()  // clean up internal timers
```

---

### WR-05: `useScrollPagination` imports `MatrixEvent` and `Room` from `matrix-js-sdk` but these are also on `DisplayMessage` — type naming collision masked by `any`

**File:** `src/hooks/useScrollPagination.ts:4`
**Issue:** The import `import type { DisplayMessage, MatrixEvent, Room } from 'matrix-js-sdk'` imports `DisplayMessage` from `matrix-js-sdk` — but `DisplayMessage` is a local application type defined in `@/types/matrix`, not a type exported by the SDK. This import will silently succeed at compile time only if `matrix-js-sdk` coincidentally exports a `DisplayMessage` type, or fail with a type error. The local `DisplayMessage` used in the pagination logic (line 72) is being typed against the SDK's version. If the two types have different shapes, data mapped through this hook could be silently mistyped.
**Fix:** Change the import to explicitly use the local type:

```ts
import type { MatrixEvent, Room } from 'matrix-js-sdk'
import type { DisplayMessage } from '@/types/matrix'
```

---

### WR-06: Token cache in `auth.js` uses token as cache key — tokens are not rotated out on Synapse invalidation

**File:** `sheet-service/src/auth.js:13-16`
**Issue:** Once a token is cached as valid, it remains valid in the cache for `CACHE_TTL_MS` (60 seconds) even if the token is invalidated on the Synapse side (e.g., user logs out, admin revokes session). During the TTL window, revoked tokens continue to authenticate. This is particularly dangerous if an admin deactivates a user via the admin panel — the user's token will still authorize sheet reads/writes for up to 60 seconds.
**Fix:** 60 seconds is acceptable for most cases, but document this known window explicitly. For the deactivation flow, consider adding a server-side token invalidation endpoint that the sheet service can call (or shrinking the TTL to 10–15 seconds).

---

### WR-07: `retryMessage` in message-store reads stale `currentMessages` snapshot

**File:** `src/stores/message-store.ts:177-183`
**Issue:** In `retryMessage`, `currentMessages` is captured at line 178 via `get()`. The subsequent `set()` call at line 186 then references `currentMessages` (the stale closure snapshot) to build `updatedMessages`. If another message arrives between the `get()` and the `set()`, the stale `currentMessages` array will overwrite the new message because the update callback uses the captured array, not the current state. All three `set()` calls in `retryMessage` (lines 186, 211, 240) use the stale `currentMessages` rather than the functional form `set((state) => ...)` with `state.messagesByRoom[roomId]`.
**Fix:** Use the functional updater form consistently, as done correctly in `sendMessage`:

```ts
set((state) => {
  const currentMessages = state.messagesByRoom[roomId] || []
  const updatedMessages = currentMessages.map((msg) =>
    msg.id === tempId ? { ...msg, status: 'sending' as const, error: undefined } : msg
  )
  return { messagesByRoom: { ...state.messagesByRoom, [roomId]: updatedMessages } }
})
```

---

### WR-08: `useMultiTabDetection` does not handle race: two tabs can both believe they are the primary

**File:** `src/hooks/useMultiTabDetection.ts:52-58`
**Issue:** On mount, each tab broadcasts `TAB_ACTIVE`. If two tabs open simultaneously (e.g., middle-click), both see the other's `TAB_ACTIVE` message and both set `isDuplicate = true`, blocking both tabs. There is no primary-election protocol. Additionally, `TAB_CLOSED` only clears `isDuplicate` when the OTHER tab's `TAB_CLOSED` is received — but if the tab that sent `TAB_ACTIVE` is the one that later closes, the remaining tab (which set `isDuplicate = true` based on the first message) will clear its duplicate state, which is correct. However if three tabs are open, closing the middle one does not unblock the third tab, since the third tab only listens for the specific `tabId` that set it duplicate.

The fundamental issue is that `TAB_CLOSED` from tab B will unblock tab A even if tab C (not closed) also posted `TAB_ACTIVE`. The guard only tracks the last duplicate signal, not all active duplicates.
**Fix:** Track all known active tab IDs in a Set, and only clear `isDuplicate` when the Set is empty:

```ts
const [activeDuplicateIds, setActiveDuplicateIds] = useState<Set<string>>(new Set())
// ...on TAB_ACTIVE: add tabId to set
// ...on TAB_CLOSED: remove tabId from set
// isDuplicate = activeDuplicateIds.size > 0
```

---

### WR-09: `closeAllPeers` modifies `peerConnections` Map during iteration

**File:** `src/lib/voice/webrtc.ts:158-163`
**Issue:** `closeAllPeers` iterates over `peerConnections` with `for...of` and calls `peerConnections.delete(userId)` inside the loop body. Modifying a Map during `for...of` iteration is safe in JavaScript (the iterator captures the insertion order), but `pc.close()` may trigger `onconnectionstatechange` synchronously in some browser implementations, which calls `onConnectionFailed(userId)` → `closePeer(userId)` → `peerConnections.delete(userId)` again — this double-delete is safe but the `onConnectionFailed` callback also calls `useVoiceStore.getState().removePeer(userId)`, creating redundant store mutations during the teardown path.
**Fix:** Snapshot the entries before iterating to prevent any re-entrant store updates:

```ts
export function closeAllPeers(): void {
  const entries = Array.from(peerConnections.entries())
  peerConnections.clear()  // clear first to prevent re-entrant closePeer calls
  for (const [, pc] of entries) {
    pc.close()
  }
}
```

---

### WR-10: nginx Synapse proxy uses regex location that matches `/_synapse/admin` — exposes admin API

**File:** `nginx.conf:62-73`
**Issue:** The regex `location ~ ^(/_matrix|/_synapse)` proxies all `/_synapse/*` paths to Synapse including `/_synapse/admin/v1/*`. This is intentional (the admin panel uses these routes), but it means the Synapse admin API is accessible to anyone on the internet who knows or guesses the domain. Authentication is enforced by Synapse (admin token required), but Synapse admin endpoints have historically had vulnerabilities. The admin API surface should be restricted to authenticated admin users only at the nginx layer — e.g., by checking for a specific path prefix with rate limiting.
**Fix:** Add rate limiting to admin endpoints. As an additional layer, restrict `/_synapse/admin` to only forward if the request carries an `Authorization: Bearer` header:

```nginx
location ~ ^/_synapse/admin {
    limit_req zone=admin burst=10 nodelay;
    proxy_pass http://synapse:8008;
    # ... same proxy headers ...
}
```

---

### WR-11: `handlePostThread` in ForumView does not disable the submit button during async send

**File:** `src/components/forum/ForumView.tsx:24-41`
**Issue:** `handlePostThread` is an `async` function called from a button with `onClick={handlePostThread}`. There is no `sending` state guard, so the user can click `[POST THREAD]` multiple times while the first `sendNewThread` is in flight, resulting in duplicate thread posts. The same pattern applies to the thread reply sender in `ThreadView.tsx:100-109` — that one does have a `sending` guard, but the `ForumView` new-thread form does not.
**Fix:** Add a `sending` state flag to `ForumView`:

```tsx
const [posting, setPosting] = useState(false)
// ...
const handlePostThread = async () => {
  if (posting) return
  setPosting(true)
  try { /* ... */ } finally { setPosting(false) }
}
// On button: disabled={posting}
```

---

### WR-12: `docker-compose.yml` synapse service has no `secrets` defined for postgres password — relies on env var in template only

**File:** `docker-compose.yml:77-92` and `synapse/homeserver.yaml.template:32-33`
**Issue:** The Synapse service reads its Postgres password from `homeserver.yaml` (a volume-mounted file), and that file is a manually edited template. The `pg_password` secret is correctly wired to the `postgres` service, but Synapse reads the password from the YAML file, not from `/run/secrets/pg_password`. This means the Postgres password is stored in plaintext inside the `synapse_data` volume (`homeserver.yaml`), which is a named Docker volume accessible to anyone with Docker socket access. There is no Docker secret used for this password.
**Fix:** Document this explicitly in the template and ensure the `synapse_data` volume is stored on encrypted storage. Alternatively, use Synapse's support for `POSTGRES_PASSWORD` environment variable by adding it as a secret and a startup entrypoint that writes it to the YAML.

---

### WR-13: `src/lib/matrix/auth.ts` — `loginWithPassword` trusts `well_known` response for homeserver URL without validation

**File:** `src/lib/matrix/auth.ts:29`
**Issue:** The login response's `well_known['m.homeserver'].base_url` is used as the `homeserverUrl` stored in auth state (and subsequently in localStorage). A malicious homeserver can return any URL in `well_known`, redirecting all subsequent client requests to an attacker-controlled server that logs tokens. The user entered one homeserver URL but all API calls after login go to the attacker's URL.
**Fix:** Ignore the `well_known` response from the login endpoint and always use the user-entered homeserver URL:

```ts
return {
  accessToken: loginResponse.access_token,
  userId: loginResponse.user_id,
  deviceId: loginResponse.device_id,
  homeserverUrl: homeserverUrl,  // always use the user-provided URL
}
```

---

### WR-14: `connection-store` `isInitialSync` flag never resets to `true` after logout

**File:** `src/stores/connection-store.ts:23-27`
**Issue:** `setSyncState` computes `isInitialSync` as `current.isInitialSync && !(state === 'PREPARED' || state === 'SYNCING')`. Once set to `false` (on first successful sync), `isInitialSync` is only reset to `true` by the `reset()` action. `reset()` is called in `AppLayout.handleLogout()`. However, if the Matrix sync drops to ERROR state and reconnects, `isInitialSync` remains `false` — which is correct. But if a user logs out and the `reset()` in `AppLayout` runs after `clearAuth()` is already reflected in the component tree, there is a frame where `isAuthenticated === false` but `isInitialSync === false`, causing `AppRoot` to briefly render `<AppLayout />` (condition 4, line 61 of App.tsx) instead of `<LoginScreen />`. The auth check at condition 2 (`if (!isAuthenticated)`) fires first, so this is mostly harmless — but relies on render ordering.

More concretely: `useConnectionStore.reset()` is called at the end of `handleLogout` (AppLayout.tsx line 56), after `clearAuth()`. Between `clearAuth()` and `resetConnection()`, any component subscribed to both stores sees `isAuthenticated=false` + `isInitialSync=false`, which hits condition 4 (AppLayout render) for one render cycle before the connection reset propagates.
**Fix:** Call store resets in the correct order, or batch them atomically.

---

## Info

### IN-01: `err: any` type assertion in LoginScreen.tsx suppresses type safety

**File:** `src/components/auth/LoginScreen.tsx:71`
**Issue:** `catch (err: any)` bypasses TypeScript's error type system. Accessing `err.message`, `err.errcode`, `err.name` without type checking can cause runtime errors if `err` is not an object (e.g., a string or number throw).
**Fix:** Use `err instanceof Error` guards or type the catch variable properly:

```ts
catch (err: unknown) {
  const message = err instanceof Error ? err.message : String(err)
  const errcode = (err as { errcode?: string }).errcode
```

---

### IN-02: `markdownComponents` uses `any` type in MessageItem.tsx

**File:** `src/components/chat/MessageItem.tsx:65-83`
**Issue:** Both `code` and `a` component renderers use `(props: any)` parameter types, disabling type checking for the entire render function bodies. The `a` renderer is security-relevant (it filters `javascript:` and `data:` hrefs) — a typo or logic error here would not be caught by the compiler.
**Fix:** Import and use the proper types from `react-markdown`:

```ts
import type { Components } from 'react-markdown'
const markdownComponents: Components = {
  code({ node, inline, className, children, ...props }) { ... },
  a({ href, children, ...props }) { ... },
}
```

---

### IN-03: `SheetPanel` renders `ESS` attribute twice

**File:** `src/components/sheet/SheetPanel.tsx:229-260`
**Issue:** `ATTR_ROWS` at line 167 contains `['BOD', 'AGI', 'REA'], ['STR', 'WIL', 'LOG'], ['INT', 'CHA', 'EDG']` — which does NOT include ESS. Then at line 247, ESS is rendered separately as "ESS alone". However, `ATTR_ROWS.flat().map(...)` at line 229 iterates over the 9 keys, and then the separate ESS block at line 247 renders ESS again unconditionally. This means ESS appears twice in the attribute grid in both view and edit modes.
**Fix:** Remove the separate ESS block (lines 247-262) since ESS should be included in `ATTR_ROWS` instead if it needs to appear in the grid, or confirm the duplicate rendering is a layout bug and fix accordingly.

---

### IN-04: `useVoiceSession` calls `client.mxcUrlToHttp` directly (bypassing `mxcToHttp` wrapper)

**File:** `src/hooks/useVoiceSession.ts:56`
**Issue:** `getPeerInfo` calls `client.mxcUrlToHttp(rawAvatarUrl, 40, 40, 'crop')` directly. The `media.ts` module exports a `mxcToHttp` wrapper that adds `useAuthentication: true`, which is required for Synapse 1.146+ (as noted in the wrapper's comments). Calling the SDK method directly omits the `useAuthentication` parameter, generating unauthenticated media URLs that will return 401 for all peer avatars in voice sessions.
**Fix:** Replace the direct SDK call with the authenticated wrapper:

```ts
import { mxcToHttp } from '@/lib/matrix/media'
// ...
const avatarUrl = rawAvatarUrl ? mxcToHttp(rawAvatarUrl, 40, 40) : null
```

---

_Reviewed: 2026-05-08_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
