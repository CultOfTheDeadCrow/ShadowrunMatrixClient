# ShadowrunMatrixClient

## What This Is

A cyberpunk-themed Matrix chat client for a small private tabletop RPG group (~8 people). Connects to a self-hosted Synapse homeserver and provides real-time text chat, forum-style threaded discussions, peer-to-peer voice chat, and presence awareness — all wrapped in an immersive retro-futuristic terminal aesthetic with CRT effects, glitch animations, and a theatrical boot sequence.

**v1.0 shipped 2026-02-22. v1.1 in progress.**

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

### Active

<!-- Current scope — v1.1 milestone -->

- [ ] Image sharing in chat — paste/upload images displayed inline in message thread
- [ ] File attachments — send any file with a download link
- [ ] Message editing — users can edit their own sent messages
- [ ] Message deletion — users can delete their own messages; admins can delete anyone's
- [ ] Runner dossier (user profile) — avatar, display name, handle, role, bio stored via Matrix profile + account data
- [ ] Profile view — accessible from member panel, shows runner dossier
- [ ] Admin dashboard — separate route, accessible to server owner only
- [ ] Admin room management — create/delete/configure rooms, set room types (text/forum/voice)
- [ ] Admin user management — view registered users, reset passwords, manage access via Synapse Admin API

## Current Milestone: v1.1 Content, Profiles & Admin

**Goal:** Extend the runner terminal with media sharing, in-world runner profiles, and server administration tools.

**Target features:**
- Content & Media: inline image display, file attachments, message editing/deletion
- Runner Dossier: avatar + displayName + custom handle/role/bio (Matrix profile + account data)
- Admin Dashboard: room management + user management via Synapse Admin API

### Out of Scope

- End-to-end encryption (libolm) — significant complexity, add later
- Push notifications — not needed for desktop browser target
- TURN server configuration — assumes same-network peers for now
- Mobile layout — desktop browser only
- Registration / account creation UI — accounts pre-provisioned on server
- Emoji reactions — nice to have, skip for now
- Space/community hierarchy — not needed for small group
- Electron wrapper — defer
- Video chat — audio only
- Real-time chat sound effects — hooks only, implementation deferred (stubbed in v1.0)

## Context

**Group:** ~8 people in a tabletop RPG group. All accounts pre-provisioned on the Synapse homeserver. Desktop browsers only.

**Server:** Self-hosted Synapse instance (switched from Conduit — Conduit had thread API limitations). Accessed via configurable URL in `.env`. Local dev server runs via `dev-server.sh` using Podman.

**Room type system:** Rooms are typed via custom Matrix state event `net.shadowrun.room_type` with values: `text`, `forum`, `voice`, `unknown`. This determines sidebar grouping and which view renders.

**Voice architecture:** Single dedicated voice room. WebRTC mesh topology with Matrix room timeline as signaling channel. Custom event type `net.shadownet.webrtc` for offer/answer/ICE candidates. AnalyserNode RMS for speaking detection. AudioContext created during user gesture (mic click) and shared across all peer detectors to avoid autoplay suspension. Mesh works well at ~8 peers.

**Forum threading:** Implemented via room timeline filtering, NOT the Matrix SDK Thread API. `room.getThreads()` only returns threads with ≥1 reply — zero-reply roots are invisible. Solution: `room.getLiveTimeline().getEvents()` filtered for top-level `m.room.message` without `m.relates_to`. Thread replies filtered by `m.thread` relation. This is the established pattern for this codebase.

**Aesthetic:** Retro-futuristic cyberpunk terminal. Phosphor green (`#00ff41`) on near-black (`#0a0a0a`). Monospace typography (JetBrains Mono body, VT323 display headers). CRT effects: 2px scanline overlay (`body.crt-enabled::before`), always-on vignette (`::after`), occasional `step-end` flicker on 12s cycle. Glitch on hover: chromatic aberration + horizontal scan displacement, 350ms, applied via `useGlitchHover` (requires `data-text` attribute). Ambient glitch: `useAmbientGlitch` fires on random elements every 15–30s. System messages type character-by-character via `TypingText`. CRT toggle persisted to localStorage (`shadowrun-crt-enabled`), default ON.

**Presence:** Glow effects on names via `text-shadow` CSS. `--subtle` variant (0.25 opacity) in chat timeline, full glow in member panel. Own presence reads from Zustand store (optimistic); others read from Matrix SDK. Single `client.on(UserEvent.Presence)` listener to avoid `removeAllListeners` clobbering.

## Constraints

- **Tech stack**: React + TypeScript, Vite, matrix-js-sdk, CSS Modules — no Tailwind, no external voice SDK
- **Styling**: Full custom CSS — the aesthetic demands pixel-level control
- **Matrix SDK**: `matrix-js-sdk` (npm) — requires `threadSupport: true` in `createMatrixClient()` and Vite `optimizeDeps.include` for CommonJS compatibility
- **Voice**: WebRTC native browser API only — no TURN server, same-network assumption for v1.0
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
| Zustand over React Context | Lightweight, less boilerplate, better for cross-component state | ✓ Good — voice, presence, rooms, forum all using Zustand cleanly |
| react-markdown for message rendering | Reliable, handles edge cases | ✓ Good — no issues |
| Theatrical boot-sequence login | Sets tone immediately | ✓ Good — runner terminal tone, SHADOWRUN ASCII art, skippable |
| Forum threading via timeline, not SDK Thread API | `room.getThreads()` only returns threads with ≥1 reply; zero-reply roots invisible | ✓ Good — necessary workaround, now established pattern |
| Shared AudioContext for speaking detection | Remote ontrack callbacks have no user gesture; new AudioContext starts suspended | ✓ Good — create in joinVoice (user gesture), reuse for all detectors |
| Module-level singletons for WebRTC peer connections | RTCPeerConnection objects non-serializable for Zustand | ✓ Good — Map<userId, RTCPeerConnection> in webrtc.ts |
| Perfect Negotiation polite role: localUserId < remoteUserId | Deterministic tie-breaking without coordination | ✓ Good — no observed collisions |
| CRT toggle via `body.crt-enabled` class + localStorage | Simple CSS toggle, persists user preference | ✓ Good — works across refresh |
| Glitch requires `data-text` attribute | Existing `glitch.css` uses `content: attr(data-text)` for pseudo-elements | ✓ Good — hook sets attribute automatically before adding class |

---
*Last updated: 2026-02-23 after v1.1 milestone start*
