# Project Research Summary

**Project:** ShadowrunMatrixClient (Cyberpunk Matrix Chat Client)
**Domain:** Real-time chat application (Matrix protocol)
**Researched:** 2026-02-21
**Confidence:** MEDIUM

## Executive Summary

The ShadowrunMatrixClient is a specialized Matrix chat application designed for a small RPG group (~8 people) with cyberpunk theming. Based on research, experts build Matrix clients using React + TypeScript with the official matrix-js-sdk for protocol handling, Zustand for lightweight state management, and native WebRTC for peer-to-peer voice. The key architectural insight is that Matrix clients maintain two sources of state: the SDK's internal room/event store (authoritative) and application UI state (derived), requiring careful event listener bridging.

The recommended approach prioritizes core chat functionality first (authentication, rooms, messaging, history) before social features (editing, typing indicators, unread counts) and differentiators (forum threading, voice mesh, cyberpunk UI). This ordering mitigates the highest-risk pitfalls: event listener memory leaks, Vite bundling issues with matrix-js-sdk, and sync loop desynchronization. WebRTC mesh topology is appropriate at 8 users but becomes a scalability cliff beyond ~12 peers.

Critical risks center on SDK integration patterns (must establish event cleanup patterns immediately), WebRTC NAT traversal (requires STUN minimum, TURN for production), and thread relation complexity (m.thread spec is evolving). The cyberpunk aesthetic via CSS effects poses performance risks if implemented naively. All research is based on training data only (external tools unavailable) — specific package versions and Conduit homeserver compatibility require empirical validation.

## Key Findings

### Recommended Stack

The stack prioritizes modern React patterns with Matrix protocol integration. React 18 with concurrent features handles real-time state, TypeScript 5.6 provides type safety for complex Matrix event types, and Vite 5 offers fast development with critical configuration for matrix-js-sdk CommonJS compatibility.

**Core technologies:**
- **React 18 + TypeScript 5.6**: UI framework with strong typing for Matrix SDK integration — concurrent features optimize real-time rendering
- **matrix-js-sdk**: Official Matrix client library — handles sync loop, event handling, room state with complex Vite configuration required
- **Zustand**: Lightweight state management — 1KB library avoids Redux boilerplate, excellent for derived state like unread counts
- **Native WebRTC API**: Peer-to-peer voice — mesh topology works well at 8 peers with Matrix signaling, no dependencies needed
- **react-markdown + rehype-sanitize**: Secure markdown rendering — prevents XSS while supporting formatting
- **CSS Modules**: Scoped styling — enables precise control for CRT effects without Tailwind constraints

**Critical configuration notes:**
- Vite requires explicit `optimizeDeps` configuration for matrix-js-sdk CommonJS compatibility
- WebRTC mesh appropriate only for ≤8-12 peers (28-66 connections), beyond that requires SFU migration
- Font stack: JetBrains Mono (primary) → Share Tech Mono (fallback) for terminal aesthetic
- All versions provisional (training data Jan 2025) — verify against current npm before installation

### Expected Features

Matrix chat clients have well-defined table stakes, competitive differentiators, and anti-features for this use case.

**Must have (table stakes):**
- Authentication & session management — Matrix username/password flow with session persistence
- Real-time text messaging — send/receive via SDK sync loop with markdown rendering
- Message history & pagination — scroll-to-top triggers older message loading
- Message editing/deletion — users expect to fix typos and remove mistakes
- Typing indicators & read receipts — social presence cues critical for chat UX
- Room list & switching — display joined rooms with real-time updates
- User presence & member lists — know who's online and in rooms

**Should have (differentiators):**
- Cyberpunk terminal aesthetic — scanlines, CRT glow, phosphor green creates RPG immersion
- Forum-style threading (m.thread) — organized campaign planning discussions
- Custom room types — purpose-built rooms (text/announcement/forum) with state events
- Announcement rooms — one-way GM broadcast with power level enforcement
- WebRTC voice mesh — integrated voice for sessions without alt-tabbing
- Theatrical boot-sequence login — ASCII art, typing animation sets tone

**Defer (v2+):**
- End-to-end encryption — massive complexity, private server reduces threat model
- File/image uploads — requires media repository, not critical for MVP text chat
- Emoji reactions — nice-to-have polish, adds UI surface area
- Search — small message volume in small group, can manually browse
- Video chat — audio sufficient for RPG sessions
- Mobile responsiveness — desktop browser only per constraints
- Admin/moderation UI — small trusted group, use Element or server CLI

### Architecture Approach

The architecture uses an event listener bridge pattern connecting matrix-js-sdk (authoritative data source) to Zustand stores (UI state) with careful separation of concerns. Components never directly access SDK state during render — all data flows through event listeners updating stores.

**Major components:**
1. **MatrixClient Wrapper** — SDK lifecycle management, event subscription bridge, converts Matrix events to Zustand store updates
2. **Zustand Store** — Application state for rooms, timelines, auth, voice peers with immer middleware for immutable nested updates
3. **Timeline Component** — Renders messages with virtualization (react-virtuoso at 500+ messages), handles scrollback pagination preserving scroll position
4. **WebRTC Manager** — Mesh topology with RTCPeerConnection per peer, Matrix signaling via custom events, audio stream management
5. **Thread Handler** — Extracts m.thread relations from timeline, aggregates reply counts, manages thread list/detail views
6. **Room List** — Groups rooms by custom state events (net.shadownet.room_type), shows unread badges and typing indicators

**Critical patterns:**
- Always attach event listeners before calling `client.startClient()` or miss initial sync data
- Use SDK as source of truth for room/timeline data, Zustand only for UI state (selected room, sidebar state)
- Implement optimistic updates for sent messages (show immediately with temporary ID, update on server confirmation)
- Clean up event listeners in useEffect cleanup functions — memory leaks compound rapidly

### Critical Pitfalls

Research identified six critical pitfalls requiring immediate attention:

1. **matrix-js-sdk event listener memory leaks** — Forgetting cleanup in React useEffect causes progressive performance degradation, duplicate messages, eventual browser crashes. Prevention: Establish cleanup patterns in first components, monitor `listenerCount()`.

2. **Vite + matrix-js-sdk bundling incompatibility** — CommonJS/ESM conflicts cause "require is not defined" errors in production builds. Prevention: Configure `optimizeDeps` immediately in vite.config.ts, test production builds frequently.

3. **Sync loop desynchronization on network flaps** — Network interruptions corrupt sync tokens causing silent message loss. Prevention: Monitor sync state transitions, implement heartbeat check (warn if no events in 5+ minutes).

4. **WebRTC mesh NAT traversal failures** — Mesh works locally but fails for remote users behind symmetric NAT without TURN server. Prevention: Surface ICE connection state to users, document network requirements, plan TURN integration.

5. **Matrix thread relations (m.thread) API confusion** — Relation-based model creates bugs with thread roots, reply counts, edits. Prevention: Study MSC3440, test edge cases, use SDK helpers correctly.

6. **CSS animation performance with fullscreen effects** — CRT scanlines/glow cause constant repaints, main thread jank, battery drain. Prevention: Use `will-change`, GPU-accelerated transforms, test on low-end hardware, provide performance toggle.

## Implications for Roadmap

Based on research, suggested phase structure follows dependency order and risk mitigation:

### Phase 1: Core SDK Integration (Foundation)
**Rationale:** Everything depends on Matrix connection. Must establish solid SDK integration patterns before UI complexity. Event listener cleanup patterns set here prevent compounding technical debt.

**Delivers:** Working Matrix client with login, sync state management, event listener bridge to Zustand, basic room list display.

**Addresses:** Authentication & session management, room list, sync loop reliability (FEATURES.md)

**Avoids:** Event listener memory leaks (Pitfall #1), Vite bundling issues (Pitfall #2), sync desynchronization (Pitfall #3)

**Validation:** Can login, see sync state, room names in console.

### Phase 2: Text Chat Core (Minimal Viable Chat)
**Rationale:** Users need to send/receive messages for client to be useful. Room structure informs all future features. Core chat loop validates SDK integration patterns.

**Delivers:** Timeline component with message rendering, composer for sending, optimistic updates, typing indicators, room switching.

**Uses:** React 18 concurrent features (STACK.md), react-markdown with rehype-sanitize for XSS prevention

**Implements:** Timeline component, MatrixClient wrapper event handlers, message send/receive flow

**Addresses:** Real-time messaging, message history, markdown rendering, typing indicators (FEATURES.md)

**Avoids:** State management desync (Pitfall #8), XSS vectors (Pitfall #11)

**Validation:** Can send/receive messages, see typing indicators, messages appear immediately.

### Phase 3: Timeline Polish (Expected Features)
**Rationale:** Enhances core chat with features users expect from modern clients. Pagination requires understanding Timeline structure from Phase 2. Relatively low risk.

**Delivers:** Scrollback pagination, message edit/delete, unread indicators, presence, member list panel, basic cyberpunk styling (phosphor green, scanlines, monospace fonts).

**Addresses:** Message editing/deletion, unread indicators, user presence, member list (FEATURES.md)

**Implements:** Pagination with scroll preservation, power level checks for editing, read receipt tracking

**Avoids:** Pagination breaking thread integrity (Pitfall #9), unread count desync (Pitfall #15)

**Validation:** Can scroll to load older messages, edit/delete works, unread badges accurate, basic theme applied.

### Phase 4: Forum Threading (Specialized)
**Rationale:** Complex feature requiring understanding of both Timeline (Phase 2) and SDK event relations. m.thread spec implementation varies by SDK version — needs careful validation.

**Delivers:** Thread data extraction, ThreadList view, ThreadView timeline filtered to thread, thread creation from composer, custom room types with state events.

**Addresses:** Forum-style threading, custom room types, announcement rooms (FEATURES.md)

**Implements:** Thread handler component, m.thread relation parsing, announcement room power level enforcement

**Avoids:** Thread relations confusion (Pitfall #5), client-side power level security issues (Pitfall #14)

**Validation:** Can create threads, view thread list with reply counts, reply to threads, announcement rooms enforce send permissions.

**Research flag:** Needs phase-specific research for m.thread API details and Conduit compatibility.

### Phase 5: WebRTC Voice (Complex Integration)
**Rationale:** Highest complexity, independent from text chat. Can be developed in parallel with Phase 4 if needed. Requires only Phase 1 (Matrix event sending) as dependency.

**Delivers:** WebRTC Manager service, signaling via Matrix custom events (net.shadownet.webrtc), peer connection lifecycle, audio stream handling, voice UI (peer list, mute, speaking indicators).

**Uses:** Native WebRTC API with mesh topology (STACK.md), Matrix events for signaling

**Implements:** WebRTC Manager component, mesh topology with N*(N-1)/2 connections, ICE candidate exchange

**Addresses:** WebRTC voice chat (FEATURES.md)

**Avoids:** NAT traversal failures (Pitfall #4), signaling message storms (Pitfall #10)

**Validation:** Can connect to voice, hear peers, mute works, ICE state surfaced to UI, graceful degradation on connection failure.

**Research flag:** Needs phase-specific research for STUN/TURN configuration and ICE failure handling patterns.

### Phase 6: Aesthetic Layer (Final Polish)
**Rationale:** Visual polish doesn't affect functionality. Can be applied incrementally after all functional phases stable. CSS-only work, no SDK complexity.

**Delivers:** CRT effects (scanlines, glow, phosphor colors optimized for performance), theatrical boot-sequence login, glitch effects on hover, sound effect hooks (stubbed).

**Addresses:** Cyberpunk terminal aesthetic, theatrical boot-sequence login, sound effect hooks (FEATURES.md)

**Avoids:** CSS animation performance issues (Pitfall #6)

**Validation:** Aesthetic matches spec, login sequence plays, effects maintain 60 FPS, performance toggle available.

### Phase Ordering Rationale

**Dependency-driven order:**
- Phase 1 foundation required for all others (Matrix connection)
- Phase 2-3 linear (timeline polish needs core timeline)
- Phase 4-5 can parallelize (independent after Phase 1)
- Phase 6 pure CSS overlay (no functional dependencies)

**Risk-mitigation grouping:**
- Critical pitfalls (#1-3) addressed immediately in Phase 1
- WebRTC pitfall (#4) isolated to Phase 5 (won't block other features)
- Thread pitfall (#5) contained in Phase 4 (defer until needed)
- Performance pitfall (#6) handled last in Phase 6 (aesthetic)

**Architecture-aligned grouping:**
- Phase 1-3 build core MatrixClient integration patterns
- Phase 4 adds specialized event relation handling
- Phase 5 adds parallel WebRTC subsystem
- Phase 6 pure presentation layer

### Research Flags

**Phases likely needing deeper research during planning:**
- **Phase 4 (Forum Threading):** m.thread API details vary by matrix-js-sdk version, Conduit thread aggregation support unclear, complex relation model needs validation
- **Phase 5 (WebRTC Voice):** STUN/TURN server configuration patterns, ICE failure recovery strategies, mesh scaling limits need empirical testing at 8+ peers

**Phases with standard patterns (skip research-phase):**
- **Phase 1 (Core SDK):** Well-documented Matrix client initialization patterns, established React + SDK integration examples
- **Phase 2 (Text Chat):** Standard timeline rendering, message sending is core SDK functionality
- **Phase 3 (Timeline Polish):** Pagination, editing, presence are mature Matrix features with clear SDK APIs
- **Phase 6 (Aesthetic):** Pure CSS, no domain-specific complexity

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM | Technology choices well-justified but all versions based on Jan 2025 training data — require npm verification. Vite + matrix-js-sdk config pattern is proven but version-specific. |
| Features | HIGH | Feature categorization (table stakes vs differentiators vs anti-features) based on Matrix protocol understanding and client comparison. Phased rollout matches dependency graph. |
| Architecture | MEDIUM | Event listener bridge pattern and state management approach are standard for React + SDK integration. Specific SDK APIs (threading, presence) need current documentation verification. |
| Pitfalls | MEDIUM | Memory leak, bundling, sync desync, WebRTC NAT issues are well-documented. Thread relations and Conduit compatibility need empirical validation. |

**Overall confidence:** MEDIUM

Research provides solid architectural foundation and identifies critical risks, but lacks external verification due to tool unavailability. Patterns and technology choices are sound based on Matrix protocol knowledge and React best practices, but specific versions, SDK APIs, and Conduit compatibility require validation during implementation.

### Gaps to Address

**High-priority gaps (validate before implementation):**
- **matrix-js-sdk current version and API surface:** Verify thread support (`room.getThreads()`), timeline methods, event relation helpers against current SDK docs
- **Conduit homeserver compatibility:** Test custom state events (net.shadownet.room_type), thread aggregation, presence reliability against actual Conduit instance
- **Package versions:** All npm package versions are provisional (Jan 2025) — verify current stable versions, check for breaking changes
- **WebRTC STUN/TURN requirements:** Determine if STUN alone sufficient for target network topology, when TURN becomes necessary

**Medium-priority gaps (validate during phase planning):**
- **Thread implementation patterns:** Specific SDK helpers for aggregating thread replies, handling edits within threads, reply count accuracy
- **CSS performance on target hardware:** Validate CRT effect performance targets (60 FPS) on actual deployment hardware
- **Zustand patterns for Matrix events:** Verify immer middleware compatibility with Matrix event object structures

**Handling strategy:**
- Phase 1: Validate Vite config, SDK initialization patterns immediately during setup
- Phase 4: Trigger `/gsd:research-phase` for thread API details before implementation
- Phase 5: Trigger `/gsd:research-phase` for WebRTC configuration patterns before implementation
- All phases: Test against actual Conduit instance early and often (Pitfall #7)

## Sources

### Primary (MEDIUM confidence)
- Matrix Client-Server API specification (r0.6.1+) via training data
- matrix-js-sdk documentation patterns via training data
- WebRTC standards (RFC 8825, RFC 8826) via training data
- React 18 concurrent features documentation via training data

### Secondary (MEDIUM confidence)
- Element Web architectural patterns (reference Matrix client implementation)
- Hydrogen Web architectural patterns (lightweight Matrix client reference)
- Vite documentation for CommonJS/ESM bundling patterns
- MSC3440 (Matrix threading spec) via training data

### Tertiary (LOW confidence - requires validation)
- Conduit homeserver feature coverage (outside primary training focus)
- Specific matrix-js-sdk version capabilities for threading
- Current npm package versions (all based on Jan 2025 cutoff)

**Critical disclaimer:** All external research tools (WebSearch, WebFetch, Context7) were unavailable during research. All recommendations based solely on training data (knowledge cutoff January 2025) and **MUST be verified** against current official documentation before implementation.

**Required verification steps:**
1. Check npm for current versions: matrix-js-sdk, react, vite, zustand, react-markdown
2. Review matrix-js-sdk documentation for thread API, timeline methods
3. Test Vite configuration with current matrix-js-sdk version
4. Validate WebRTC patterns against target browser versions
5. Test all assumptions against actual Conduit homeserver instance

---
*Research completed: 2026-02-21*
*Ready for roadmap: yes*
