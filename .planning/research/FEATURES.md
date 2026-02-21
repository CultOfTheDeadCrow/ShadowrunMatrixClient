# Feature Landscape

**Domain:** Matrix chat client (cyberpunk-themed, small private group)
**Researched:** 2026-02-21
**Confidence:** MEDIUM (based on Matrix protocol knowledge and common client patterns; external tool verification unavailable)

## Executive Summary

Matrix chat clients serve a spectrum from minimal text-only clients to full-featured collaboration platforms. For a small private group (~8 people) cyberpunk-themed client, the feature landscape divides into three categories:

**Table Stakes:** Authentication, real-time messaging, room management, message history, typing indicators, read receipts, presence, markdown rendering, message editing/deletion. Without these, users perceive the client as incomplete or broken.

**Differentiators:** Cyberpunk UI/UX (scanlines, terminal aesthetic, theatrical login), forum-style threading (m.thread), WebRTC voice mesh, custom room types, immersive sound design hooks. These create unique value for the RPG group use case.

**Anti-Features:** End-to-end encryption (E2EE), spaces/communities, federation management, mobile responsiveness, video chat, file uploads (MVP), registration UI, admin tools, emoji reactions (MVP). These add complexity without serving the small private group's core needs.

## Table Stakes

Features users expect. Missing = product feels incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Authentication & Session Management** | Users need to login and stay logged in | Medium | Login form, session persistence (localStorage/sessionStorage), auto-restore session, logout. Matrix uses username/password → access_token flow. |
| **Room List** | Users need to see available rooms | Low | Display joined rooms, update in real-time via sync, show room names/avatars. |
| **Room Switching** | Users need to navigate between rooms | Low | Click room → change active view. State management for "current room". |
| **Real-time Text Messaging** | Core chat functionality | Medium | Send messages via Matrix SDK, receive via `/sync` endpoint, display in chronological order. |
| **Message History** | Users expect to see past messages | Medium | Pagination (scroll-to-top triggers `/messages` API), render historical messages on room load. |
| **Message Rendering** | Text needs to be readable and formatted | Medium | Markdown support (bold, italic, code blocks, links), handle HTML fallback from Matrix events. |
| **Message Editing** | Users expect to fix typos | Medium | Matrix `m.room.message` with `m.relates_to` edit relation. UI: edit own messages, show "(edited)" indicator. |
| **Message Deletion** | Users expect to remove mistakes | Medium | Matrix `m.room.redaction` event. UI: delete own messages (or admin deletes any). Show "[deleted]" placeholder. |
| **Typing Indicators** | Social presence cue | Low | Matrix `/typing` API → display "User is typing..." in room. |
| **Read Receipts / Unread Indicators** | Users need to know what's new | Medium | Track last-read event per room, count unread messages, display badge on room list. Matrix `m.read` receipts. |
| **User Presence** | Know who's online | Low | Matrix presence API → online/offline/unavailable states. Display in member list. |
| **Member List** | See who's in the room | Low | Parse `m.room.member` state events, display members with avatars/names. Toggle visibility (sidebar panel). |
| **Room Creation** | Users need to create new rooms | Low-Medium | Matrix `/createRoom` API. UI: modal with room name, type (text/forum/announcement), initial members. |
| **Logout** | Users need to end session | Low | Clear access token, redirect to login. |

**Dependencies:**
- Authentication → All other features (can't use Matrix without auth)
- Room List → Room Switching → Messaging
- Message History → Pagination
- Real-time Messaging → Typing Indicators, Read Receipts

## Differentiators

Features that set product apart. Not expected, but valued.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Cyberpunk Terminal Aesthetic** | Immersion for Shadowrun RPG group — chat feels like in-world hacking | Medium | CSS: scanlines, CRT glow, phosphor green palette, monospace fonts, glitch effects. Requires pixel-perfect custom CSS. |
| **Theatrical Boot-Sequence Login** | Sets immersive tone immediately — login becomes part of the experience | Low-Medium | ASCII art, character-by-character typing animation, fake boot messages, progress indicators. Pure UI — no backend complexity. |
| **Forum-Style Threading (m.thread)** | Organized discussions for campaign planning — avoids chat chaos | High | Matrix `m.thread` relation type. UI: thread list view, reply counts, last activity sorting, thread detail view. Complex state management. |
| **Custom Room Types** | Purpose-built rooms (text/announcement/forum) — clearer organization than naming conventions | Low-Medium | Custom state event `net.shadownet.room_type`. Sidebar grouping by type, conditional rendering based on type. |
| **Announcement Rooms** | One-way broadcast channel for GM → players | Low | Leverage Matrix power levels (PL 50 to send). UI: read-only indication, conditional send button. |
| **WebRTC Voice Chat (Mesh)** | Integrated voice for RPG sessions — no alt-tabbing to Discord | High | WebRTC mesh with Matrix signaling. Custom `net.shadownet.webrtc` events for SDP/ICE. UI: mute, peer list, speaking indicators, disconnect. Complex peer management. |
| **Sound Effect Hooks** | Audio feedback for actions (send message, join room, incoming message) — enhances immersion | Low | Event hooks stubbed for future sound implementation. Low complexity to add hooks, medium to implement actual sounds. |
| **Persistent Session** | Auto-login on return — no repeated authentication | Low | localStorage for access_token + user_id. Validate on load. Already expected by modern users, differentiating vs older Matrix clients. |

**Dependencies:**
- Custom Room Types → Announcement Rooms, Forum Threading
- Forum Threading → Thread List View, Thread Detail View
- WebRTC Voice → Real-time Messaging (for signaling channel)

## Anti-Features

Features to explicitly NOT build.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| **End-to-End Encryption (E2EE)** | Massive complexity (libolm/crypto, key verification, device management). Private server = lower threat model. | Defer to post-MVP. Document "not encrypted" in UI if needed. |
| **Spaces/Communities** | Adds hierarchy complexity. Small group (~8 people) doesn't need nested organization. | Flat room list with custom type grouping. |
| **Federation Management** | Self-hosted single server. No need to manage remote servers, server discovery, or cross-homeserver features. | Assume all users on same homeserver. |
| **Video Chat** | Audio is sufficient for RPG sessions. Video adds bandwidth/UI complexity without value. | Audio-only WebRTC. |
| **File/Image Uploads (MVP)** | Requires media repository handling, thumbnails, download UI. Not critical for MVP text chat. | Defer to post-MVP. Support rendering uploaded media from other clients (show link). |
| **Push Notifications** | Desktop browser target. Users are actively engaged when app is open. | Real-time sync when app is open. No need for service workers/push. |
| **Mobile Responsive Layout** | Desktop browser only per constraints. Responsive CSS adds complexity for unused breakpoints. | Desktop-first fixed layout (min-width assumption). |
| **Registration / Account Creation UI** | Accounts pre-provisioned on server. No self-service signup needed. | Login-only UI. Admin creates accounts server-side. |
| **Emoji Reactions (MVP)** | Nice-to-have, not critical for MVP. Adds UI surface area (reaction picker, display under messages). | Defer to post-MVP. Support displaying reactions from other clients if time permits. |
| **Admin/Moderation Tools** | Small trusted group. No need for ban/kick UI, room permissions editor, audit logs. | Assume admin access via Element Web or server CLI. |
| **TURN Server Configuration** | Same-network assumption for WebRTC. TURN adds infrastructure complexity. | WebRTC with STUN only (for NAT traversal). Document network requirement. |
| **Electron Wrapper (MVP)** | Browser target sufficient for MVP. Electron adds build/distribution complexity. | Run in Chrome/Firefox. Defer native packaging. |
| **Read-Only Guest Access** | All users have accounts. No anonymous/guest users. | Require authentication for all access. |
| **Multi-Device Sync** | Single device per user assumed. Device verification, cross-signing adds complexity. | One session per user. Logout elsewhere on new login acceptable. |
| **Custom Emotes/Stickers** | Theming is CSS-based. Custom emoji packs add asset management complexity. | Use standard Unicode emoji only (if reactions implemented post-MVP). |
| **Rich Text Editor** | Markdown is sufficient. WYSIWYG editor adds dependency weight and accessibility complexity. | Markdown input with preview (or live rendering). |
| **Search (MVP)** | Small message volume in small group. Can manually scroll/browse. | Defer to post-MVP. Matrix has `/search` API for later. |
| **Server Switching** | Single self-hosted server. No need to switch homeservers. | Hardcode homeserver URL from `.env`. |

## Feature Dependencies

```
Authentication
  ├─> Room List
  │     ├─> Room Switching
  │     │     ├─> Real-time Messaging
  │     │     │     ├─> Typing Indicators
  │     │     │     ├─> Message Editing
  │     │     │     ├─> Message Deletion
  │     │     │     └─> WebRTC Voice (signaling channel)
  │     │     ├─> Message History
  │     │     │     └─> Pagination
  │     │     └─> Member List
  │     │           └─> Presence
  │     └─> Custom Room Types
  │           ├─> Announcement Rooms (power levels)
  │           └─> Forum Threading (m.thread)
  │                 ├─> Thread List View
  │                 └─> Thread Detail View
  └─> Logout
```

**Critical Path (Minimum Viable Chat):**
1. Authentication
2. Room List
3. Room Switching
4. Real-time Messaging
5. Message History

**Second Tier (Expected Features):**
6. Message Editing/Deletion
7. Typing Indicators
8. Unread Indicators
9. Presence
10. Member List

**Third Tier (Differentiators):**
11. Custom Room Types
12. Forum Threading
13. WebRTC Voice
14. Cyberpunk UI/UX

## MVP Recommendation

### Must-Have (Phase 1 - Functional Chat)
Prioritize core chat loop. Without these, it's not a usable chat client:

1. **Authentication** with session persistence
2. **Room List** with real-time updates
3. **Room Switching**
4. **Real-time Text Messaging** (send/receive)
5. **Message History** with pagination
6. **Markdown Rendering**
7. **Unread Indicators**

**Rationale:** Establishes basic chat functionality. Users can login, see rooms, send/receive messages, and scroll history.

### Should-Have (Phase 2 - Social Features)
Polish chat experience with expected social cues:

8. **Message Editing** (own messages)
9. **Message Deletion** (own messages)
10. **Typing Indicators**
11. **Member List** (toggleable panel)
12. **User Presence** (online/offline)
13. **Basic Cyberpunk Styling** (phosphor green, scanlines, monospace fonts)

**Rationale:** Makes chat feel complete and professional. Users can fix mistakes, see who's active, and experience initial theming.

### Differentiators (Phase 3 - Unique Value)
Add features that make this client special for the RPG group:

14. **Custom Room Types** (`net.shadownet.room_type` state event)
15. **Announcement Rooms** (power level enforcement)
16. **Forum Threading** (m.thread relations, thread list/detail views)
17. **Theatrical Boot-Sequence Login**
18. **Enhanced Cyberpunk UI** (glitch effects, CRT glow, ASCII art)
19. **Sound Effect Hooks** (stubbed for future)

**Rationale:** Creates unique immersive experience. Threading supports campaign planning. Announcement rooms support GM → player communication patterns.

### Advanced Features (Phase 4 - Voice Integration)
Complex feature requiring significant engineering:

20. **WebRTC Voice Chat** (mesh topology, Matrix signaling)
    - Voice UI: mute toggle, peer list, speaking indicators, disconnect
    - Signaling: custom `net.shadownet.webrtc` events
    - Peer management: offer/answer, ICE candidates, connection state

**Rationale:** High complexity, high value. Requires Phases 1-3 stable first. Enables voice for RPG sessions without leaving the client.

### Defer (Post-MVP)
Features with limited ROI for small private group:

- **End-to-End Encryption** — Defer indefinitely (private server, trusted users)
- **File/Image Uploads** — Defer to v2.0 (text chat sufficient for MVP)
- **Emoji Reactions** — Defer to v2.0 (nice-to-have polish)
- **Search** — Defer to v2.0 (small message volume)
- **Video Chat** — Defer indefinitely (audio sufficient)
- **Mobile Layout** — Defer indefinitely (desktop only)
- **Electron Wrapper** — Defer to v2.0 (browser sufficient for MVP)

## Complexity Analysis

### Low Complexity (1-2 days each)
- Room List display
- Room Switching
- Typing Indicators
- Presence display
- Member List (basic)
- Custom Room Types (state event)
- Announcement Rooms (power level check)
- Logout
- Sound Effect Hooks (stubs)
- Theatrical Login (pure UI)

### Medium Complexity (3-5 days each)
- Authentication (login + session persistence)
- Real-time Messaging (Matrix SDK integration)
- Message History + Pagination
- Markdown Rendering
- Message Editing
- Message Deletion
- Read Receipts / Unread Indicators
- Cyberpunk CSS Styling (pixel-perfect aesthetic)
- Room Creation UI

### High Complexity (1-2 weeks each)
- **Forum Threading (m.thread)** — Complex state management, thread list/detail views, reply counts, last activity tracking
- **WebRTC Voice Chat** — Mesh topology, signaling via Matrix, peer connection management, speaking indicators, mute/unmute, connection state handling

### Very High Complexity (Defer)
- **End-to-End Encryption** — Crypto library integration, key management, device verification, room key sharing

## Feature Interactions & Gotchas

### Threading (m.thread) Considerations
- **Gotcha:** Thread relations are add-only. Can't "move" a message into a thread after creation.
- **Mitigation:** Clear UI affordance for "reply in thread" vs "reply in room".
- **Gotcha:** Thread roots can be redacted (deleted), breaking thread structure.
- **Mitigation:** Prevent deletion of thread roots with active replies, or handle gracefully (show "[deleted thread]" with replies intact).

### WebRTC Voice Considerations
- **Gotcha:** Mesh topology scales poorly beyond ~12 peers (each peer maintains N-1 connections).
- **Mitigation:** Document group size limit (~8 people). Mesh is appropriate for this scale.
- **Gotcha:** Same-network assumption breaks if users are remote.
- **Mitigation:** Document network requirement. Consider STUN server for NAT traversal (lower complexity than TURN).
- **Gotcha:** Browser permissions (microphone access) can be confusing.
- **Mitigation:** Clear UI prompts, graceful handling of permission denial.

### Custom Room Types Considerations
- **Gotcha:** `net.shadownet.room_type` is custom state event. Other clients won't understand it.
- **Mitigation:** Fallback to room name/topic parsing if state event missing. Document custom event in project.
- **Gotcha:** Admin needs to set room type on creation or retroactively.
- **Mitigation:** Include room type selector in room creation UI. Provide admin UI to set type on existing rooms.

### Announcement Rooms Considerations
- **Gotcha:** Matrix power levels can be complex (default PL 0, send PL 50, admin PL 100).
- **Mitigation:** Simplify UI — just check "can I send?" and show read-only indicator. Don't expose full PL editor.

### Presence Considerations
- **Gotcha:** Presence can be disabled per-user (privacy setting on server).
- **Mitigation:** Handle "presence unavailable" gracefully (show "unknown" or "offline").

## Phased Rollout Risks

### Risk: Threading Before Basic Chat
Building forum threading (Phase 3) before basic chat (Phase 1-2) is stable creates technical debt. Thread rendering depends on message rendering, pagination, markdown, etc.

**Mitigation:** Ship Phases 1-2 first. Validate basic chat works before threading complexity.

### Risk: Voice Before Text Chat Polish
WebRTC voice (Phase 4) is highest complexity. If basic chat isn't polished, users won't adopt voice features.

**Mitigation:** Defer voice until Phases 1-3 are validated. Voice requires stable foundation.

### Risk: Cyberpunk Styling Blocking Functionality
If CSS theming is prioritized too early, functional work stalls for aesthetic polish.

**Mitigation:** Phase 2 adds basic cyberpunk styling (phosphor green, monospace, scanlines). Phase 3 enhances with glitch effects and CRT glow. Don't block functional features for styling.

## Validation Checkpoints

After each phase, validate before proceeding:

**Phase 1 Validation:**
- Can users login, see rooms, send/receive messages, scroll history?
- Are messages displayed in correct order?
- Does pagination work (scroll to top loads older messages)?

**Phase 2 Validation:**
- Can users edit/delete own messages?
- Do typing indicators appear/disappear correctly?
- Are unread indicators accurate?
- Is presence displayed correctly?

**Phase 3 Validation:**
- Are rooms grouped by type (text/announcement/forum)?
- Can users create threads and view thread lists?
- Do announcement rooms prevent non-admin sends?
- Does cyberpunk styling enhance (not hinder) usability?

**Phase 4 Validation:**
- Can users connect to voice, hear each other, mute/unmute?
- Do speaking indicators work?
- Can users disconnect gracefully?

## Sources

**Confidence Level: MEDIUM**

Based on:
- Matrix protocol specification knowledge (matrix.org/docs)
- Common Matrix client patterns (Element, Cinny, FluffyChat architectural patterns from training data)
- Project requirements from `.planning/PROJECT.md`
- Matrix SDK (`matrix-js-sdk`) common usage patterns

**Limitations:**
- External tool verification unavailable during research session
- Feature lists for Element, Cinny, FluffyChat not directly verified against 2026 current state
- Threading (m.thread) implementation details based on Matrix spec knowledge, not recent client codebases

**Recommendation:** Validate threading implementation details and WebRTC signaling patterns against current `matrix-js-sdk` documentation (Context7) when beginning Phase 3-4 work.

---

**Research Complete:** Features landscape mapped for cyberpunk Matrix client. Table stakes (13 features), differentiators (8 features), anti-features (16 features) identified. Phased MVP roadmap recommended: Phase 1 (core chat), Phase 2 (social features), Phase 3 (differentiators), Phase 4 (voice). Complexity estimates and dependency graph provided.
