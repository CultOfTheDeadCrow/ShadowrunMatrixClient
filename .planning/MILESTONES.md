# Milestones

## v1.3 Production Ready (Shipped: 2026-03-10)

**Phases completed:** 5 phases, 8 plans
**Timeline:** 1 day (2026-03-10)
**Codebase:** ~773 LOC added across infra files (docker-compose.yml, nginx.conf, DEPLOY.md, scripts/)

**Key accomplishments:**
- Compose foundation fix — migrated `external: true` secrets to file-based; custom CouchDB entrypoint bridges /run/secrets/ to env vars; pg_password secret pre-provisioned for Synapse
- Synapse + PostgreSQL in compose — `matrixdotorg/synapse:v1.146.0` + `postgres:16-alpine` with health-gated startup ordering; `homeserver.yaml.template` with all production settings (rate limits, x_forwarded, registration disabled)
- nginx full reverse proxy — `location ~ ^(/_matrix|/_synapse)` with no trailing-slash `proxy_pass`; sheet-service proxy; .well-known/matrix endpoints; 50M upload limit; WebSocket upgrade headers
- Let's Encrypt TLS — certbot service with 12-hour renewal loop; two-server-block nginx (port 80 ACME+redirect, port 443 TLS+proxy); `99-autoreload.sh` for cert pickup without container restart
- `provision-users.sh` bulk account provisioning + `DEPLOY.md` 450-line numbered guide from blank Hetzner CX22 to running production instance; two-phase TLS bootstrap, 8 WARNING callouts, verification checklist, backup docs

---

## v1.2 Runner Sheets & Dice (Shipped: 2026-03-09)

**Phases completed:** 5 phases, 12 plans
**Timeline:** 2 days (2026-03-07 → 2026-03-09)
**Codebase:** ~11,786 LOC (TypeScript + CSS)

**Key accomplishments:**
- Sheet backend service — CouchDB + Node/Express containerized via Podman; Matrix Bearer token auth with 60s in-memory cache; full SR5 sheet shape validation; three-container stack (Synapse + CouchDB + sheet service) wired via named Podman network for DNS resolution
- Character sheet panel — Zustand sheet-store with undefined/null/loaded cache states; SheetPanel with view + edit modes for SR attributes, skills, derived values, gear; [SHEET] buttons in MemberPanel and StatusBar; slide-in at z-index 10002
- Cross-user viewing & GM access — any party member can view any sheet read-only; GM derived from Matrix power level ≥50 in any joined room; backend `isRequesterGm()` with 30s TTL cache, fail-closed on Synapse error; `isGmChecked` flag prevents edit button flash on reload
- Dice roll system — pure SR5 math library (`sr5.ts`, zero React deps); DiceRollDialog portal at z-index 10003; clickable skill rows → pool builder with limit preview → hits/glitch/critical-glitch result posted to active chat room via `client.sendMessage`
- v1.2 cleanup — isGm reload flash fixed; orphaned GET /sheets/ endpoint removed; stale backend comment cleaned; missing SUMMARY frontmatter patched

---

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
