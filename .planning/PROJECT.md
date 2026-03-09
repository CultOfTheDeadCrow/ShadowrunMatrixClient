# ShadowrunMatrixClient

## What This Is

A cyberpunk-themed Matrix chat client for a small private tabletop RPG group (~8 people). Connects to a self-hosted Synapse homeserver and provides real-time text chat with inline media (images + files), forum-style threaded discussions, peer-to-peer voice chat, presence awareness, runner dossier profiles, and a server admin dashboard — all wrapped in an immersive retro-futuristic terminal aesthetic with CRT effects, glitch animations, and a theatrical boot sequence.

**v1.0 shipped 2026-02-22. v1.1 shipped 2026-02-24. v1.2 in progress.**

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

### Active

<!-- Current scope — v1.2 milestone -->

- [ ] Character sheet backend service — CouchDB + Node middleware, Matrix token auth, containerized alongside Synapse
- [ ] Character sheet panel — in-app panel with SR attributes, skills, derived values, gear/augmentations; own sheet editable
- [ ] Cross-user sheet viewing — any party member can view any other's sheet read-only; GM can edit any sheet
- [ ] GM designation per room — stored in backend, GM has full edit access to all sheets in that room
- [ ] Dice roll dialog — click skill → pool preview + boni/mali modifiers → post full SR result to chat
- [ ] SR dice math — hits (5+), glitch (>half 1s), critical glitch flag, limit applied; edition configurable (SR5/SR6)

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

**Z-index hierarchy:** glitch-flash (9999) > CRT scanlines (9998) > vignette/flicker (9997) > Lightbox portal (10000) > DossierModal portal (10001) > Admin/deactivate modals (10002).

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

## Current Milestone: v1.2 Runner Sheets & Dice

**Goal:** Give runners a living character sheet inside the terminal — full SR attributes and skills, clickable dice rolls with SR5/SR6 math posted to chat, and a shared CouchDB backend so all party members can view each other's sheets.

**Target features:**
- Character sheet service: CouchDB + Node middleware (Matrix token auth), containerized
- Sheet panel: core attributes, skills, derived values, gear — editable for own, read-only for others
- GM designation per room with edit access to all sheets
- Dice roll dialog: build pool, add modifiers, post SR result (hits, glitch, crit glitch, limit) to chat
- Edition config: SR5 (limits) vs SR6 (edge) rules toggleable per group

---
*Last updated: 2026-03-06 after v1.2 milestone start*
