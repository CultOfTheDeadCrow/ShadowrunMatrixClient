# Milestones

## v1.1 Content, Profiles & Admin (Shipped: 2026-02-24)

**Phases completed:** 4 phases, 15 plans
**Timeline:** 2 days (2026-02-23 → 2026-02-24)
**Codebase:** 10,079 LOC across 86 source files (TypeScript + CSS)
**Commits:** ~78

**Key accomplishments:**
- Image & file sharing — clipboard paste, drag-drop, file picker; authenticated MXC URL resolution for Synapse 1.146+ (`useAuthentication: true` required); inline lightbox portal above CRT z-index
- Message editing & deletion — inline edit with `· edited` indicator; tombstone pattern (`.map()` not `.filter()` preserves grouping); admin moderation delete; `m.replace` routed before sender filter
- Runner Dossier — avatar upload via `uploadMedia()`, display name, custom handle/faction/bio persisted via Matrix `net.shadowrun.runner_dossier` account data; ReactDOM portal modal at z-index 10001
- Admin Dashboard — `/admin` route with react-router v7; Synapse Admin API auth guard; room create/delete (async poll)/type-change; user list + deactivate; `[SYSOP]` StatusBar link for admins

---

## v1.0 MVP (Shipped: 2026-02-22)

**Phases completed:** 6 phases, 23 plans, ~46 tasks
**Timeline:** 2 days (2026-02-21 → 2026-02-22)
**Codebase:** 6,819 LOC across 76 source files (TypeScript + CSS)
**Commits:** 105

**Key accomplishments:**
- Matrix SDK integration with Synapse homeserver, session persistence, theatrical boot-sequence login with ASCII art, room type detection via custom state events
- Real-time text chat with markdown, message grouping, optimistic UI, typing indicators, scroll pagination, and cross-room unread tracking
- Member panel with presence (online/busy/unavailable/offline) shown via phosphor glow on names, presence selector in status bar
- Forum threading via room timeline filtering (bypassed Matrix SDK Thread API limitation — `getThreads()` only returns threads with ≥1 reply)
- WebRTC peer-to-peer voice mesh with Matrix signaling, speaking detection via AnalyserNode RMS, mute toggle, peer panel with avatar/speaking ring, persistent voice bar
- Cyberpunk terminal aesthetic: CRT scanlines + vignette + occasional flicker, hover glitch (chromatic aberration + scan displacement) on all interactive elements, ambient glitch scheduler, SHADOWRUN boot sequence, system message typing animation

---
