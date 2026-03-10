# ShadowrunMatrixClient

## What This Is

A cyberpunk-themed Matrix chat client for a small private tabletop RPG group (~8 people). Connects to a self-hosted Synapse homeserver and provides real-time text chat with inline media (images + files), forum-style threaded discussions, peer-to-peer voice chat, presence awareness, runner dossier profiles, character sheets with SR5 dice rolls, and a server admin dashboard — all wrapped in an immersive retro-futuristic terminal aesthetic with CRT effects, glitch animations, and a theatrical boot sequence.

**v1.0 shipped 2026-02-22. v1.1 shipped 2026-02-24. v1.2 shipped 2026-03-09. v1.3 shipped 2026-03-10.**

## Core Value

Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface that makes the RPG group's out-of-game coordination feel in-world.

## Requirements

### Validated

<!-- Shipped and confirmed valuable — v1.0 -->

- ✓ Authentication with session persistence (login, auto-restore, logout) — v1.0
- ✓ Room list sidebar grouped by type (text, forum, voice) — v1.0
- ✓ Real-time text messaging with markdown rendering — v1.0
- ✓ Typing indicators — v1.0
- ✓ Unread indicators on room list — v1.0
- ✓ Pagination (scroll-to-top loads older messages) — v1.0
- ✓ Forum channels with threaded posts (Matrix timeline-based threading) — v1.0
- ✓ Thread list view with reply counts and last activity — v1.0
- ✓ WebRTC voice chat — peer-to-peer mesh over single voice room — v1.0
- ✓ Voice UI: mute toggle, peer list with speaking indicators, disconnect — v1.0
- ✓ User presence (online/offline/unavailable) in member panel — v1.0
- ✓ Toggleable member panel — v1.0
- ✓ CRT/cyberpunk aesthetic: scanlines, text glow, phosphor green on black — v1.0
- ✓ Theatrical boot-sequence login screen with ASCII art and typing animation — v1.0
- ✓ Sound effect hooks stubbed for future implementation — v1.0
- ✓ Image sharing in chat — clipboard paste, drag-drop, file picker; inline display with lightbox — v1.1
- ✓ File attachments — send any file with download link showing filename and size — v1.1
- ✓ Message editing — inline edit with `· edited` indicator; own messages only — v1.1
- ✓ Message deletion — tombstone pattern; own messages + admin delete any — v1.1
- ✓ Runner dossier — avatar, display name, handle, faction/role, bio; persists via Matrix profile + account data — v1.1
- ✓ Dossier panel — accessible from member panel and status bar; view/edit own; view-only others — v1.1
- ✓ Admin dashboard — `/admin` route with server-admin auth guard — v1.1
- ✓ Admin room management — create/delete/type-change rooms via Synapse Admin API — v1.1
- ✓ Admin user management — list registered users, deactivate accounts — v1.1
- ✓ Character sheet backend service — CouchDB + Node middleware, Matrix token auth, containerized alongside Synapse — v1.2
- ✓ Character sheet panel — in-app panel with SR attributes, skills, derived values, gear; own sheet editable, others read-only — v1.2
- ✓ Cross-user sheet viewing — any party member can view any sheet read-only; GM can edit any sheet — v1.2
- ✓ GM designation — derived from Matrix power level ≥50; full edit access to all sheets in session — v1.2
- ✓ Dice roll dialog — click skill → pool builder + modifiers → SR5 result (hits, glitch, crit glitch, limit) posted to chat — v1.2
- ✓ SR5 dice math — hits (5+), glitch (>half 1s), critical glitch flag, limit applied; pure TypeScript library — v1.2

- ✓ Compose secrets migrated from `external: true` to file-based (`file: ./secrets/name.txt`); CouchDB entrypoint bridges secrets to env vars — v1.3
- ✓ Synapse + PostgreSQL in docker-compose.yml with health-gated startup, `homeserver.yaml.template` with production settings — v1.3
- ✓ nginx full reverse proxy — Matrix API, sheet service, .well-known endpoints, 50M upload limit, WebSocket upgrade headers — v1.3
- ✓ Let's Encrypt TLS — certbot service with 12h renewal loop, two-phase bootstrap sequence, nginx autoreload script — v1.3
- ✓ `provision-users.sh` bulk Matrix account provisioning + `DEPLOY.md` zero-to-production deploy guide for Hetzner CX22 — v1.3

### Active

<!-- Next milestone requirements will be defined with /gsd:new-milestone -->

### Out of Scope

- End-to-end encryption (libolm) — significant complexity, deferred
- Push notifications — not needed for desktop browser target
- TURN server configuration — assumes same-network peers for now
- Mobile layout — desktop browser only
- Registration / account creation UI — accounts pre-provisioned on server
- Emoji reactions — nice to have, skip for now
- Space/community hierarchy — not needed for small group
- Electron wrapper — defer
- Video chat — audio only
- Real-time chat sound effects — hooks only, implementation deferred (stubbed in v1.0)
- Cross-user runner dossier custom fields (PROF-05) — `account_data` is private per Matrix spec; requires room state event or MSC4133 extended profiles — deferred to v1.2+

## Context

**Group:** ~8 people in a tabletop RPG group. All accounts pre-provisioned on the Synapse homeserver. Desktop browsers only.

**Server:** Self-hosted Synapse instance (switched from Conduit — Conduit had thread API limitations). Accessed via configurable URL in `.env`. Local dev server runs via `dev-server.sh` using Podman.

**Room type system:** Rooms are typed via custom Matrix state event `net.shadowrun.room_type` with values: `text`, `forum`, `voice`, `unknown`. This determines sidebar grouping and which view renders.

**Voice architecture:** Single dedicated voice room. WebRTC mesh topology with Matrix room timeline as signaling channel. Custom event type `net.shadownet.webrtc` for offer/answer/ICE candidates. AnalyserNode RMS for speaking detection. AudioContext created during user gesture (mic click) and shared across all peer detectors to avoid autoplay suspension. Mesh works well at ~8 peers.

**Forum threading:** Implemented via room timeline filtering, NOT the Matrix SDK Thread API. `room.getThreads()` only returns threads with ≥1 reply — zero-reply roots are invisible. Solution: `room.getLiveTimeline().getEvents()` filtered for top-level `m.room.message` without `m.relates_to`. Thread replies filtered by `m.thread` relation. This is the established pattern for this codebase.

**Media:** All MXC URI resolution uses `mxcToHttp()` from `src/lib/matrix/media.ts` with `useAuthentication: true` — required for Synapse 1.146+. Authenticated media served via blob URLs (fetch with Bearer token + `URL.createObjectURL()`). Upload returns `{ content_uri }` validated as `mxc://`. Media events need full `info` object (mimetype, size, w, h).

**Message management:** Edit events use `m.replace` relationship; routed to `applyEdit()` BEFORE the sender filter in `useRoomTimeline` (own edit confirmations would be silently dropped otherwise). Redactions use `RoomEvent.Redaction` (separate from `RoomEvent.Timeline`). Tombstone uses `.map()` not `.filter()` to preserve array length for message grouping.

**Runner dossier:** Custom fields stored at `net.shadowrun.runner_dossier` in Matrix `account_data`. Writes use raw `fetch()` (SDK generic blocks custom namespaces). DossierModal rendered via `ReactDOM.createPortal` at z-index 10001.

**Admin dashboard:** `/admin` route using react-router v7 unified package. Auth guard probes `/_synapse/admin/v1/server_version` — 200 = admin, 403/error = redirect to `/`. All Synapse Admin API calls use `synapseAdminFetch()` with raw `fetch()` and Bearer token (not SDK authedRequest — wrong prefix). Room type read from `/_synapse/admin/v1/rooms/{roomId}/state` on /admin route since getMatrixClient() returns null there. Room deletion is async — poll `delete_status` until complete/failed.

**Aesthetic:** Retro-futuristic cyberpunk terminal. Phosphor green (`#00ff41`) on near-black (`#0a0a0a`). Monospace typography (JetBrains Mono body, VT323 display headers). CRT effects: 2px scanline overlay (`body.crt-enabled::before`), always-on vignette (`::after`), occasional `step-end` flicker on 12s cycle. Glitch on hover: chromatic aberration + horizontal scan displacement, 350ms, applied via `useGlitchHover` (requires `data-text` attribute). Ambient glitch: `useAmbientGlitch` fires on random elements every 15–30s. System messages type character-by-character via `TypingText`. CRT toggle persisted to localStorage (`shadowrun-crt-enabled`), default ON.

**Presence:** Glow effects on names via `text-shadow` CSS. `--subtle` variant (0.25 opacity) in chat timeline, full glow in member panel. Own presence reads from Zustand store (optimistic); others read from Matrix SDK. Single `client.on(UserEvent.Presence)` listener to avoid `removeAllListeners` clobbering.

**Z-index hierarchy:** glitch-flash (9999) > CRT scanlines (9998) > vignette/flicker (9997) > Lightbox portal (10000) > DossierModal portal (10001) > SheetPanel (10002) > DiceRollDialog portal (10003).

**Character sheets:** CouchDB backend at `sheet-service/` (Node/Express, port 8080). Matrix Bearer token auth with 60s in-memory cache. SR5 shape validation (attributes, skills, gear). Three-container Podman stack (Synapse + CouchDB + sheet-service) with named network `shadowrun-net` for DNS resolution. React client via `src/lib/sheets/api.ts` (`fetchSheet(userId)` / `saveSheet(userId, sheet)`). Zustand `useSheetStore` with undefined/null/loaded cache states. Own sheet editable; others read-only unless GM.

**GM access:** `isGm` derived from Matrix power level ≥50 in any joined room — not persisted (follows `isAdmin` pattern); set via `checkGm(client)` after sync. `isGmChecked` flag in auth-store prevents edit button flash on reload. Backend enforces GM access via `isRequesterGm()` with 30s TTL Synapse power level lookup; own-sheet writes bypass check. Fail-closed on Synapse errors (403 safer than 500 for auth failures).

**Dice system:** Pure SR5 math in `src/lib/dice/sr5.ts` (zero React deps). `rollPool(n)` → `countHits()`, `isGlitch()`, `isCritGlitch()`, `applyLimit()`. Limit derived from `limitTypeForAttr()` — null for EDG/ESS/MAG/RES. `DiceRollDialog` rendered via `ReactDOM.createPortal` at z-index 10003; skill row click in SheetPanel opens dialog. Results posted via `client.sendMessage()` (not `sendEvent` — own m.text events from sendEvent dropped by sender filter).

## Constraints

- **Tech stack**: React + TypeScript, Vite, matrix-js-sdk, react-router v7, CSS Modules — no Tailwind, no external voice SDK
- **Styling**: Full custom CSS — the aesthetic demands pixel-level control
- **Matrix SDK**: `matrix-js-sdk` (npm) — requires `threadSupport: true` in `createMatrixClient()` and Vite `optimizeDeps.include` for CommonJS compatibility
- **Voice**: WebRTC native browser API only — no TURN server, same-network assumption for v1.x
- **Target**: Desktop browsers only (Chrome/Firefox)
- **Scale**: ~8 concurrent users max
- **State management**: Zustand for cross-component state
- **Markdown**: react-markdown + rehype for message rendering
- **Synapse rate limits**: Default `rc_message` rate limits block rapid ICE candidate signaling — raised to 100/s burst 500 in local dev `homeserver.yaml`

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Custom state event for room types (`net.shadowrun.room_type`) | More robust than naming conventions, survives room renames, explicitly queryable | ✓ Good — clean type detection across all phases |
| Single voice room (not per-room voice) | Simpler signaling, matches group's use case | ✓ Good — works well, voice bar persists across room navigation |
| WebRTC mesh with Matrix signaling | Avoids external dependencies, works for ≤8 peers | ✓ Good — established and working; STUN only needed for cross-network |
| Phosphor green palette (not amber) | Classic hacker aesthetic, aligns with Shadowrun/Matrix theming | ✓ Good — consistent throughout, selective glow preserves readability |
| Zustand over React Context | Lightweight, less boilerplate, better for cross-component state | ✓ Good — voice, presence, rooms, forum, dossier, admin all using Zustand cleanly |
| react-markdown for message rendering | Reliable, handles edge cases | ✓ Good — no issues |
| Theatrical boot-sequence login | Sets tone immediately | ✓ Good — runner terminal tone, SHADOWRUN ASCII art, skippable |
| Forum threading via timeline, not SDK Thread API | `room.getThreads()` only returns threads with ≥1 reply; zero-reply roots invisible | ✓ Good — necessary workaround, now established pattern |
| Shared AudioContext for speaking detection | Remote ontrack callbacks have no user gesture; new AudioContext starts suspended | ✓ Good — create in joinVoice (user gesture), reuse for all detectors |
| Module-level singletons for WebRTC peer connections | RTCPeerConnection objects non-serializable for Zustand | ✓ Good — Map<userId, RTCPeerConnection> in webrtc.ts |
| Perfect Negotiation polite role: localUserId < remoteUserId | Deterministic tie-breaking without coordination | ✓ Good — no observed collisions |
| CRT toggle via `body.crt-enabled` class + localStorage | Simple CSS toggle, persists user preference | ✓ Good — works across refresh |
| Glitch requires `data-text` attribute | Existing `glitch.css` uses `content: attr(data-text)` for pseudo-elements | ✓ Good — hook sets attribute automatically before adding class |
| `mxcToHttp()` always passes `useAuthentication: true` | Synapse 1.146+ enforces authenticated media endpoints | ✓ Good — required; omitting silently breaks images |
| Authenticated blob URL for media rendering | Synapse 1.146+ requires auth on media endpoints; direct img src forbidden | ✓ Good — fetch with Bearer + createObjectURL works across all browsers |
| `.map()` not `.filter()` for tombstone redactions | Preserves array length so message sender-continuity grouping is not broken | ✓ Good — no grouping regressions on delete |
| `m.replace` routing before sender filter in useRoomTimeline | Own edit confirmations have msgtype m.text + sender===userId and would be silently dropped | ✓ Good — edits appear immediately without dedup conflict |
| `RoomEvent.Redaction` separate listener from `RoomEvent.Timeline` | Different event type; requires explicit listener + cleanup | ✓ Good — redactions are real-time without polling |
| Raw `fetch()` for `setRunnerDossier` writes | SDK TypeScript generic blocks custom `account_data` namespaces | ✓ Good — workaround; reads use type cast |
| ReactDOM portal for DossierModal at z-index 10001 | Must render above Lightbox (10000) and CRT scanlines (9998) | ✓ Good — correct stacking; no occlusion issues |
| react-router v7 unified package (NOT react-router-dom v6) | New unified API; DOM bindings included | ✓ Good — BrowserRouter + Routes work cleanly |
| synapseAdminFetch reads from useAuthStore, not getMatrixClient() | Matrix client not initialized on /admin route (AppRoot not mounted) | ✓ Good — auth-store Zustand state available on fresh page load |
| Raw fetch() for all Synapse Admin API calls | authedRequest uses wrong path prefix for /_synapse/admin/* | ✓ Good — correct; SDK authedRequest is /_matrix/* only |
| Separate DeactivateButton sub-component per user row | Each row needs independent useGlitchHover instance; combined textContent produces glitch artifact | ✓ Good — same pattern as Phase 8 MessageActions fix |
| Raw fetch() for sheet service API | `sheetFetch()` follows `synapseAdminFetch` pattern — Bearer from Zustand auth-store + VITE_SHEET_SERVICE_URL base | ✓ Good — consistent with admin API pattern |
| useSheetStore cache: undefined/null/loaded states | undefined=not fetched, null=404, CharacterSheet=loaded; open() auto-loads on undefined; close() preserves cache | ✓ Good — avoids redundant fetches on panel reopen |
| isGm derives from Matrix power level ≥50 | No new roles system; same pattern as isAdmin; re-derived each login | ✓ Good — clean, no new infrastructure |
| isGmChecked flag in auth-store | Prevents GM edit button flash on reload — stays false until checkGm() completes post-sync | ✓ Good — eliminates visible flicker |
| Backend GM check: isRequesterGm() fail-closed | 403 is safer than 500 for Synapse auth failures; own-sheet writes bypass check entirely | ✓ Good — correct security posture |
| sr5.ts zero React dependency | Pure TypeScript exports; enables future unit testing without jsdom | ✓ Good — clean separation |
| DiceRollDialog at z-index 10003 | Above SheetPanel (10002), DossierModal (10001), Lightbox (10000), CRT effects | ✓ Good — correct stacking |
| sendMessage() not sendEvent() for dice results | useRoomTimeline sender filter drops own m.text sent via sendEvent; sendMessage bypasses this | ✓ Good — dice results appear immediately |
| MemberRow sub-component in MemberPanel file | Per-instance useGlitchHover(350) without separate file; same DeactivateButton pattern | ✓ Good — avoids file proliferation |
| File-based compose secrets (`file: ./secrets/name.txt`) | `external: true` is Swarm-only; plain podman host has no secret store pre-registration | ✓ Good — compose runs without Swarm |
| Custom CouchDB entrypoint for secret bridging | CouchDB 3.x lacks native `_FILE` env var convention; entrypoint reads `/run/secrets/` and exports | ✓ Good — only viable pattern for CouchDB |
| No host port bindings on Synapse/PostgreSQL | Internal-only; nginx proxies externally; reduces attack surface | ✓ Good — correct security posture |
| `x_forwarded: true` in homeserver.yaml | Without it, all clients appear as nginx container IP — collapses per-user rate limiting | ✓ Good — required for rate limit correctness |
| Two-phase TLS bootstrap (HTTP-only first, then TLS) | nginx won't start without certs; certbot can't issue certs without nginx on port 80 | ✓ Good — the only working sequence |
| `location ~ ^(/_matrix\|/_synapse)` no trailing slash | Trailing slash on proxy_pass rewrites URI, breaking Matrix federation signature verification | ✓ Good — critical; established pattern |
| 99-autoreload.sh backgrounded loop (trailing &) | nginx:alpine entrypoint.d hooks must exit; backgrounding lets nginx start immediately | ✓ Good — required; without & nginx never starts |
| No ssl_stapling | Let's Encrypt discontinued OCSP in 2025; directive produces warnings with no benefit | ✓ Good — correct for LE certs |
| `server_name` permanence warning in DEPLOY.md | Must be set before first `podman compose up`; changing requires full data wipe | ✓ Good — critical deployer warning |

---
*Last updated: 2026-03-10 after v1.3 milestone complete*
