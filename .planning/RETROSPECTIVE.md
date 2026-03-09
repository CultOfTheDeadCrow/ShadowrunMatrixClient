# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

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

### Top Lessons (Verified Across Milestones)

1. **Verify Matrix SDK edge cases against Synapse version** — SDK docs lag behind Synapse; test authenticated media, API endpoint versions, and admin API paths in dev before planning
2. **Per-component hook instances over shared instances** — `useGlitchHover` shared across sibling elements produces combined-textContent artifact; issue recurred in Phase 8 and Phase 10
3. **Phase ordering as dependency management** — Establishing shared primitives (media.ts, auth patterns) in early phases prevents rework in dependent phases
