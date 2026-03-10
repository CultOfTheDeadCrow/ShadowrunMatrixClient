# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

---

## Milestone: v1.3 — Production Ready

**Shipped:** 2026-03-10
**Phases:** 5 | **Plans:** 8 | **Timeline:** 1 day

### What Was Built
- Compose secrets migration — file-based secrets replacing broken `external: true`; custom CouchDB entrypoint bridging `/run/secrets/` to env vars
- Synapse + PostgreSQL in compose — `matrixdotorg/synapse:v1.146.0` + `postgres:16-alpine`; health-gated startup; `homeserver.yaml.template` with all production settings
- nginx full reverse proxy — `location ~ ^(/_matrix|/_synapse)` with no trailing slash; sheet-service proxy; `.well-known` endpoints; 50M upload; WebSocket upgrade headers
- Let's Encrypt TLS — certbot service with 12h renewal loop; two-server-block nginx (port 80 ACME+redirect, port 443 TLS); `99-autoreload.sh` for cert pickup without container restart
- `provision-users.sh` + `DEPLOY.md` — 450-line numbered deploy guide from blank Hetzner CX22 to production; two-phase TLS bootstrap; 8 WARNING callouts; verification checklist

### What Worked
- **Audit → quick-fix workflow** — Audit found 2 critical gaps (provision-users.sh used `docker compose` on podman-only host; DEPLOY.md had wrong `nginx/nginx.conf` path); `/gsd:quick` fixed both in one pass. The pattern worked well for targeted post-phase fixes
- **Phase ordering enforced by dependencies** — The strict ordering (16→17→18→19→20) with explicit `depends_on` constraints made execution clean; no backtracking required
- **Static template + placeholder approach** — `homeserver.yaml.template` with `YOUR_*` placeholders rather than runtime substitution kept the infrastructure simple and auditable

### What Was Inefficient
- **Docker vs podman mismatch** — provision-users.sh was written with `docker compose` despite the entire project running on podman; caught by integration checker during audit but not by the executor. DEPLOY.md docker→podman migration (quick-2) set the context but the script was written independently
- **MILESTONES.md CLI still doesn't extract accomplishments** — Same recurring gap; required manual entry again
- **nginx.conf path error in DEPLOY.md** — `nginx/nginx.conf` vs `nginx.conf` at repo root; a simple path reference error that slipped through phase verification (the verifier checked file existence, not DEPLOY.md's sed commands against the repo structure)

### Patterns Established
- Two-phase TLS bootstrap is the correct sequence for nginx + certbot on the same host — HTTP-only first, issue cert, then add TLS config
- `location ~ ^(/_matrix|/_synapse)` with no trailing slash on `proxy_pass` is the canonical Matrix proxy pattern for this codebase
- `99-autoreload.sh` in `/docker-entrypoint.d/` with trailing `&` — required pattern for nginx:alpine cert-pickup hooks; without `&` nginx never starts

### Key Lessons
- Milestone audit integration checker catches cross-file consistency issues (script calls `docker compose`, deploy guide installs `podman`) that per-phase verifiers miss
- DEPLOY.md accuracy needs runtime-path verification, not just content verification — the file referenced a path that doesn't exist and the static verifier couldn't catch it

---

## Milestone: v1.2 — Runner Sheets & Dice

**Shipped:** 2026-03-09
**Phases:** 5 | **Plans:** 12 | **Timeline:** 2 days (2026-03-07 → 2026-03-09)
**LOC:** ~11,786 (up from ~10,079 at v1.1)

### What Was Built
- Sheet backend service — CouchDB + Node/Express (port 8080); Matrix Bearer token auth with 60s in-memory cache; SR5 shape validation; three-container Podman stack with named network for inter-container DNS
- Character sheet panel — Zustand `useSheetStore` with undefined/null/loaded cache; `SheetPanel` with view + edit modes for SR attributes, skills, derived values, gear; [SHEET] buttons in MemberPanel and StatusBar
- Cross-user viewing & GM access — read-only for all party members; GM derived from Matrix power level ≥50; `isGmChecked` flag prevents flash on reload; backend `isRequesterGm()` with 30s TTL cache, fail-closed
- Dice roll system — pure SR5 math library (`sr5.ts`, zero React deps); DiceRollDialog portal at z-index 10003; skill row click → pool builder → result posted via `client.sendMessage()`
- v1.2 cleanup phase — structured audit + gap closure as milestone-end discipline

### What Worked
- **Containerized backend pattern** — The Podman three-container stack (Synapse + CouchDB + sheet-service) via named network for DNS was clean; `dev-server.sh` extension was straightforward; no external infrastructure required
- **isAdmin pattern mirroring** — Deriving `isGm` from power level ≥50 following the same pattern as `isAdmin` (not persisted, re-derived on sync, `isGmChecked` flag) meant no new concepts; code structure was immediately familiar
- **Pure math library isolation** — `sr5.ts` with zero React imports enabled clean phase separation (Phase 14-01 purely defines math, Phases 14-02/03 build UI); will also enable unit testing without jsdom in future
- **Audit → cleanup phase workflow** — Running `/gsd:audit-milestone` then `/gsd:plan-milestone-gaps` (which produced Phase 15 cleanup) worked well; the cleanup phase was small but addressed real issues (isGm flash was a genuine UX bug)
- **sub-component pattern** — MemberRow sub-component in MemberPanel (same file) for per-instance glitch hooks followed the Phase 8/10 DeactivateButton lesson without needing a new file

### What Was Inefficient
- **Continue-here file lingered** — The `.continue-here.md` from Phase 15 decision point wasn't cleaned up before archival (same pattern as v1.1 RETROSPECTIVE note); still a recurring issue
- **MILESTONES.md CLI still doesn't extract accomplishments** — Same gap as v1.1; required manual population from SUMMARY.md files; low-friction workaround but worth noting
- **SR6 edition toggle scoped out** — Was in original v1.2 requirements ("edition configurable SR5/SR6") but `sr5.ts` was built SR5-only; the pure-TS library design supports future extension but the feature was quietly not delivered; should have been explicitly de-scoped in REQUIREMENTS.md

### Patterns Established
- `sheetFetch()` follows `synapseAdminFetch` pattern — raw `fetch()` + Bearer from Zustand `useAuthStore.getState()` + env var base URL; consistent credential access without Matrix client dependency
- Zustand cache: `undefined` = not fetched, `null` = 404/not found, `T` = loaded; `open()` auto-fetches on `undefined` only; `close()` preserves cache to avoid redundant re-fetches
- `isGmChecked` flag pattern — complements `isAdmin`; ensures edit gates wait for the server check to complete before rendering; prevents flash of incorrect UI on page reload
- Backend GM auth: `isRequesterGm()` reads Synapse joined_rooms + power_levels; 30s TTL cache keyed by userId; own-sheet writes bypass check entirely; fail-closed (403) on Synapse errors
- `sendMessage()` not `sendEvent()` for dice results — `useRoomTimeline` sender filter drops own `m.text` from `sendEvent`; `sendMessage` bypasses dedup check correctly

### Key Lessons
1. **Explicit de-scope is required** — If a feature shrinks or gets cut during execution, update REQUIREMENTS.md explicitly. "SR6 edition" was in scope on day 1 but not delivered; the audit caught it as a coverage gap that had to be rationalized. Write the de-scope decision when you make it, not at audit time.
2. **Podman named networks are the right pattern for multi-service local dev** — Container hostname DNS (not localhost port mapping) for inter-service communication avoids hardcoded ports and matches how containers talk in production. Adopt this as the default for any future containerized service.
3. **Backend auth should mirror frontend auth patterns** — `isRequesterGm()` using the same Synapse power level approach as `checkGm()` on the frontend meant both sides were consistent and easy to reason about; divergence here would have created confusion.
4. **Cleanup phases close audit debt effectively** — Phase 15 as a structured gap-closure phase (4 tasks, 1 plan) was cleaner than ad-hoc fixups during prior phases. Continue this pattern: audit → plan-milestone-gaps → execute cleanup → complete-milestone.

### Cost Observations
- Sessions: ~6-8 (estimated)
- Notable: All 5 phases executed in a single concentrated session (2026-03-07); cleanup + audit + archival in a second session (2026-03-09)

---

## Milestone: v1.1 — Content, Profiles & Admin

**Shipped:** 2026-02-24
**Phases:** 4 | **Plans:** 15 | **Timeline:** 2 days (2026-02-23 → 2026-02-24)
**LOC:** ~10,079 (up from 6,819 at v1.0)

### What Was Built
- Image & file sharing — clipboard paste, drag-drop, file picker; authenticated MXC blob URL pattern for Synapse 1.146+; inline lightbox portal
- Message editing & deletion — Matrix `m.replace` edit events; tombstone redaction preserving grouping; admin moderation
- Runner Dossier — avatar upload + display name + custom `net.shadowrun.runner_dossier` account data fields; portal modal
- Admin Dashboard — react-router v7 SPA routing; Synapse Admin API facade; room CRUD with async delete polling; user deactivation

### What Worked
- **Phase ordering paid off** — Media Foundation (Phase 7) as a prerequisite established `mxcToHttp()` and `uploadMedia()` before they were needed in Phases 8–9; no backtracking
- **Tombstone `.map()` pattern** — Preserving array length for redacted messages solved message grouping continuity without special-casing; cleaner than filtering
- **Per-component `useGlitchHover` instances** — Learned in Phase 8 (MessageActions) and applied immediately in Phase 10 (DeactivateButton); catching the combined-textContent artifact early prevented repeat bugs
- **Auth-store as API credential source** — Using `useAuthStore.getState()` instead of `getMatrixClient()` for admin API calls was the right call; Matrix client isn't mounted on the `/admin` route
- **Stale audit file** — Milestone audit ran before Phase 10 was executed; gaps were all Phase 10 items that were subsequently completed. Audit status `gaps_found` was technically correct at time of writing but misleading at archive time

### What Was Inefficient
- **Phase 10 runtime debugging** — Several bugs discovered during human verification (wrong room list endpoint, getMatrixClient() null on /admin, power level escalation needed, orphaned room filtering). All fixable but required multiple fix commits after the "done" commit. Consider adding an admin-route smoke test in future verification plans
- **Continue-here file not cleaned up** — A `.continue-here.md` in phase 09 from before Phase 9 started was never deleted after Phase 9 completed; left as stale artifact into archival session
- **MILESTONES.md CLI gap** — GSD tools `milestone complete` didn't extract accomplishments from SUMMARY.md files (returned empty); required manual population

### Patterns Established
- `mxcToHttp(url, ..., true)` — `useAuthentication: true` is mandatory for all MXC resolution on Synapse 1.146+; now documented in media.ts
- `m.replace` must be checked before the sender filter in `useRoomTimeline` — own edit confirmations match the dedup filter criteria and would be silently dropped
- `RoomEvent.Redaction` is a separate listener from `RoomEvent.Timeline` — always wire separately with its own cleanup
- Raw `fetch()` for Synapse Admin API (`/_synapse/admin/*`) — SDK `authedRequest` is scoped to `/_matrix/*`; wrong path prefix causes all admin calls to fail
- `synapseAdminFetch()` reads from Zustand auth-store, not Matrix client — client not available on SPA sub-routes where AppRoot isn't mounted
- ReactDOM portal z-index stack: Lightbox (10000) < DossierModal (10001) < Admin modals (10002)
- Per-row sub-components for glitch effects — when `useGlitchHover` is shared across multiple action buttons, textContent combines and produces artifact; each button needs its own hook instance

### Key Lessons
1. **Verify Synapse Admin API endpoints by version** — v1 vs v2 room endpoints have different semantics (v2 is delete-only for rooms); always check API version in Synapse docs before assuming
2. **Admin route needs its own auth primitives** — Any SPA sub-route that doesn't mount the main app component needs credential access via Zustand store, not SDK singletons
3. **Matrix account_data custom namespaces** — TypeScript SDK generics block custom namespaces for `setAccountData`; raw fetch is the established workaround; document at point of use
4. **Async room deletion needs polling** — Synapse room deletion is not synchronous; DELETE returns a `delete_id`; poll `delete_status` endpoint until `complete` or `failed`
5. **Stale `.continue-here` files** — Delete these when the phase is verified complete, not just when planning begins; they become misleading artifacts

### Cost Observations
- Sessions: ~8-10 (estimated)
- Notable: Phase 10 required the most post-verification fix commits (~6) due to admin API runtime surprises not catchable in planning

---

## Milestone: v1.0 — MVP

**Shipped:** 2026-02-22
**Phases:** 6 | **Plans:** 23 | **Timeline:** 2 days (2026-02-21 → 2026-02-22)
**LOC:** 6,819 across 76 source files

### What Was Built
- Matrix SDK integration with Synapse, session persistence, theatrical boot-sequence login
- Real-time text chat with markdown, message grouping, optimistic UI, typing indicators, pagination, unread tracking
- Member panel with presence glow effects; presence selector in status bar
- Forum threading via timeline filtering (bypassed SDK Thread API limitation)
- WebRTC P2P voice mesh via Matrix signaling; AnalyserNode speaking detection; voice bar + peer panel
- Cyberpunk terminal aesthetic: CRT scanlines, vignette, flicker, hover glitch, ambient glitch, SHADOWRUN boot

### What Worked
- **Timeline-based forum threading** — Bypassing `room.getThreads()` (which silently drops zero-reply threads) via raw timeline filtering was the correct call; established as project pattern
- **Shared AudioContext** — Creating AudioContext during user gesture (mic click) and reusing for all peer speaking detectors solved Chrome autoplay suspension correctly
- **Module-level WebRTC singletons** — RTCPeerConnection objects are non-serializable; Map in webrtc.ts is cleaner than trying to store in Zustand
- **CRT as CSS class toggle** — `body.crt-enabled` + localStorage is simple, zero-JS animation overhead, user-preference-respecting

### Patterns Established
- `net.shadowrun.room_type` custom state event for room typing — survives renames, explicitly queryable
- Perfect Negotiation polite role: `localUserId < remoteUserId` for deterministic WebRTC tie-breaking
- `useGlitchHover` sets `data-text` from `textContent` before adding `.glitch-active` — compatible with `attr(data-text)` CSS pseudo-elements
- Zustand store-per-subsystem pattern: separate stores for auth, rooms, messages, voice, presence, forum

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Phases | Plans | Key Change |
|-----------|--------|-------|------------|
| v1.0 | 6 | 23 | Initial build — established all core patterns |
| v1.1 | 4 | 15 | Added media/profile/admin; Synapse API surface expanded significantly |
| v1.2 | 5 | 12 | External service (CouchDB + Node) + SR5 game logic; first containerized backend |

### Top Lessons (Verified Across Milestones)

1. **Verify Matrix SDK edge cases against Synapse version** — SDK docs lag behind Synapse; test authenticated media, API endpoint versions, and admin API paths in dev before planning
2. **Per-component hook instances over shared instances** — `useGlitchHover` shared across sibling elements produces combined-textContent artifact; issue recurred in Phase 8, 10, 12, 13
3. **Phase ordering as dependency management** — Establishing shared primitives (media.ts, auth patterns, sheet API) in early phases prevents rework in dependent phases
4. **Explicit de-scope during execution** — Update REQUIREMENTS.md at the moment a feature shrinks or is cut; catching it at audit time requires rationalization instead of clear documentation
5. **Audit → cleanup phase → complete-milestone** — This three-step closure workflow is the right pattern; the cleanup phase is always small but addresses real issues (reload flashes, orphaned endpoints, doc gaps)
