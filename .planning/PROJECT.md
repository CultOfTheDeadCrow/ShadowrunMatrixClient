# ShadowrunMatrixClient

## What This Is

A cyberpunk-themed Matrix chat client for a small private tabletop RPG group (~8 people). It connects to a self-hosted Conduit instance and provides text chat, forum-style threaded discussions, and peer-to-peer voice chat — all wrapped in a retro-futuristic terminal aesthetic inspired by Shadowrun-era corporate intrusion software.

## Core Value

Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface that makes the RPG group's out-of-game coordination feel in-world.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

(None yet — ship to validate)

### Active

<!-- Current scope. Building toward these. -->

- [ ] Authentication with session persistence (login, auto-restore, logout)
- [ ] Room list sidebar grouped by type (text, announcement, forum)
- [ ] Real-time text messaging with markdown rendering
- [ ] Message editing and deletion (own messages)
- [ ] Typing indicators
- [ ] Unread indicators on room list
- [ ] Pagination (scroll-to-top loads older messages)
- [ ] Announcement rooms (read-only for non-admins via power levels)
- [ ] Forum channels with threaded posts (Matrix `m.thread` relations)
- [ ] Thread list view with reply counts and last activity
- [ ] WebRTC voice chat — peer-to-peer mesh over single voice room
- [ ] Voice UI: mute toggle, peer list with speaking indicators, disconnect
- [ ] User presence (online/offline/unavailable) in member list
- [ ] Toggleable member list panel
- [ ] CRT/cyberpunk aesthetic: scanlines, text glow, phosphor green on black
- [ ] Theatrical boot-sequence login screen with ASCII art and typing animation
- [ ] Sound effect hooks stubbed for future implementation

### Out of Scope

- End-to-end encryption (libolm) — significant complexity, add later
- Push notifications — not needed for desktop browser target
- File/image uploads — defer to post-MVP
- TURN server configuration — MVP assumes same-network peers
- Mobile layout — desktop browser only
- Registration / account creation UI — accounts pre-created on server
- Emoji reactions — nice to have, skip for MVP
- Space/community hierarchy — not needed for small group
- Electron wrapper — defer to post-MVP
- Video chat — audio only for MVP
- Real-time chat sound effects — hooks only, implementation deferred

## Context

**Group:** ~8 people in a tabletop RPG group. All accounts pre-provisioned on the Conduit homeserver. The client only needs to handle this scale — no multi-tenant concerns.

**Server:** Self-hosted Conduit instance (lightweight Matrix homeserver). Accessed via configurable URL in `.env`.

**Room type system:** Rooms are typed via a custom Matrix state event `net.shadownet.room_type` with values: `text`, `announcement`, `forum`. This state event determines how the sidebar groups rooms and which UI view renders.

**Voice architecture:** Single dedicated voice room (ID from env config). WebRTC mesh topology with Matrix room messages as the signaling channel. Custom event type `net.shadownet.webrtc` for offer/answer/ICE candidates. Mesh works well at this group size (~8 peers) but doesn't scale beyond ~12.

**Aesthetic:** Retro-futuristic cyberpunk terminal. Phosphor green (`#00ff41`) primary on near-black (`#0a0a0a`). Monospace typography (JetBrains Mono / Share Tech Mono / VT323). CRT effects via CSS — scanline overlay, text glow, optional screen flicker. Hard edges, no border-radius, ASCII art decorative elements. Text "renders in" character-by-character for system messages. Glitch effects on hover for interactive elements.

## Constraints

- **Tech stack**: React + TypeScript, Vite, matrix-js-sdk, CSS Modules — no Tailwind, no external voice SDK
- **Styling**: Full custom CSS — the aesthetic demands pixel-level control
- **Matrix SDK**: `matrix-js-sdk` (npm) — may need Vite `optimizeDeps.include` config for CommonJS compatibility
- **Voice**: WebRTC native browser API only — no TURN server, same-network assumption
- **Target**: Desktop browsers only (Chrome/Firefox)
- **Scale**: ~8 concurrent users max
- **State management**: Zustand for cross-component state
- **Markdown**: react-markdown + rehype for message rendering

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Custom state event for room types (`net.shadownet.room_type`) | More robust than naming conventions, survives room renames, explicitly queryable | — Pending |
| Single voice room (not per-room voice) | Simpler signaling, matches group's use case — one voice channel is enough | — Pending |
| WebRTC mesh with Matrix signaling | Avoids external dependencies, works for ≤8 peers, uses existing Matrix connection | — Pending |
| Phosphor green palette (not amber) | Classic hacker terminal aesthetic, aligns with Shadowrun/Matrix theming | — Pending |
| Zustand over React Context | Lightweight, less boilerplate, better for cross-component state patterns | — Pending |
| react-markdown for message rendering | Reliable, handles edge cases, less surface area for rendering bugs | — Pending |
| Theatrical boot-sequence login | Sets the tone immediately — immersion starts at the login screen | — Pending |

---
*Last updated: 2026-02-21 after initialization*
