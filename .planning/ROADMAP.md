# Roadmap: ShadowrunMatrixClient

## Overview

This roadmap delivers a cyberpunk-themed Matrix chat client for a small RPG group. Starting from foundation (authentication and Matrix SDK integration), it builds through core text chat, social features (presence, member lists), specialized forum threading, peer-to-peer voice mesh, and finally applies the immersive terminal aesthetic that makes the experience feel like jacking into a corporate network.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation & Authentication** - Matrix SDK integration, login, session persistence, room list
- [x] **Phase 2: Text Chat Core** - Real-time messaging, timeline rendering, message composer
- [x] **Phase 3: Chat Polish & Presence** - Member list, presence indicators, status control (completed 2026-02-22)
- [x] **Phase 4: Forum Threading** - Thread list view, thread creation, threaded replies (completed 2026-02-22)
- [x] **Phase 5: Voice Chat** - WebRTC mesh, voice UI, peer connections, audio controls (completed 2026-02-22)
- [x] **Phase 6: Cyberpunk Aesthetic** - CRT effects, theatrical login, terminal styling (completed 2026-02-22)

## Phase Details

### Phase 1: Foundation & Authentication
**Goal**: Users can securely log in and see their connected rooms
**Depends on**: Nothing (first phase)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, ROOM-01, ROOM-02, ROOM-03
**Success Criteria** (what must be TRUE):
  1. User can log in with username, password, homeserver URL and session persists across browser refresh
  2. User can see list of joined rooms grouped by type (text, forum)
  3. User can click a room to switch active room context
  4. User can log out and session is cleared
**Plans**: 3 plans

Plans:
- [x] 01-01-PLAN.md — Project scaffold & core Matrix services (client, auth, stores, hooks)
- [x] 01-02-PLAN.md — Authentication UI (terminal login, sync screen, error/edge-case screens)
- [x] 01-03-PLAN.md — Room list sidebar, app shell & integration (layout, routing, verification)

### Phase 2: Text Chat Core
**Goal**: Users can send and receive messages in real-time
**Depends on**: Phase 1
**Requirements**: CHAT-01, CHAT-02, CHAT-03, CHAT-04, CHAT-05
**Success Criteria** (what must be TRUE):
  1. User can type and send text messages in a room with Enter key
  2. User can receive messages from other users in real-time
  3. User can scroll to top of timeline to load older messages
  4. Messages display with markdown formatting, timestamp, and sender name
**Plans**: 3 plans

Plans:
- [x] 02-01-PLAN.md — Message data layer (store, timeline hook, messaging helpers, types, dependencies)
- [x] 02-02-PLAN.md — Chat UI components (message list, composer, grouping, markdown, typing indicator)
- [x] 02-03-PLAN.md — Scroll pagination, auto-scroll management, unread indicators, and verification

### Phase 3: Chat Polish & Presence
**Goal**: Users have expected chat features and awareness of others
**Depends on**: Phase 2
**Requirements**: ROOM-04, PRES-01, PRES-02
**Success Criteria** (what must be TRUE):
  1. User can toggle member list panel to see who is in current room
  2. User can see online/offline/unavailable status of room members
  3. User can set their own presence status
**Plans**: 2 plans

Plans:
- [ ] 03-01-PLAN.md — Presence data layer (types, SDK helpers, Zustand store, glow CSS)
- [ ] 03-02-PLAN.md — Member panel, presence UI integration, selector, online counts, verification

### Phase 4: Forum Threading
**Goal**: Users can organize discussions in threaded forum rooms
**Depends on**: Phase 3
**Requirements**: FORUM-01, FORUM-02, FORUM-03, FORUM-04
**Success Criteria** (what must be TRUE):
  1. User can view list of threads in forum rooms with reply count and last activity
  2. User can click a thread to see original post and all replies
  3. User can create new thread by posting top-level message in forum room
  4. User can reply to threads using Matrix thread relations
**Plans**: 5 plans

Plans:
- [x] 04-01-PLAN.md — SDK thread enablement, forum Zustand store, and threading data helpers
- [x] 04-02-PLAN.md — Thread list UI (ForumView, ThreadList, ThreadListItem, forum.css)
- [ ] 04-03-PLAN.md — Thread view UI (ThreadView, ThreadPost, ThreadReply, reply composer)
- [ ] 04-04-PLAN.md — App wiring (AppLayout routing, sidebar fix, ThreadView integration, CSS import)
- [ ] 04-05-PLAN.md — Final build checks and human verification

### Phase 5: Voice Chat
**Goal**: Users can join voice sessions with peer-to-peer audio
**Depends on**: Phase 4
**Requirements**: VOICE-01, VOICE-02, VOICE-03, VOICE-04, VOICE-05, VOICE-06
**Success Criteria** (what must be TRUE):
  1. User can join voice session in designated voice room
  2. User can mute/unmute local microphone
  3. User can see connected peers with speaking indicators (pulsing glow)
  4. User can disconnect from voice and persistent voice bar disappears
  5. Voice bar remains visible at bottom when in session
**Plans**: 5 plans

Plans:
- [x] 05-01-PLAN.md — Voice data layer (RoomType extension, voice Zustand store, room-store 'voice' detection)
- [x] 05-02-PLAN.md — WebRTC libs (peer connection manager, Matrix signaling, speaking detector)
- [x] 05-03-PLAN.md — Voice UI components (VoiceBar, VoicePeerPanel, voice.css)
- [x] 05-04-PLAN.md — Integration wiring (useVoiceSession hook, AppLayout, RoomList sidebar, CSS import)
- [x] 05-05-PLAN.md — Build verification and human end-to-end voice testing

### Phase 6: Cyberpunk Aesthetic
**Goal**: Application delivers immersive cyberpunk terminal experience
**Depends on**: Phase 5
**Requirements**: AUTH-04, UI-01, UI-02, UI-03, UI-04, UI-05, UI-06
**Success Criteria** (what must be TRUE):
  1. Login screen displays theatrical boot sequence with ASCII art and typing animation
  2. App consistently uses phosphor green on near-black with monospace fonts
  3. CRT scanline overlay and text glow effects visible globally
  4. Interactive elements display glitch effect on hover
  5. Sound effect hooks stubbed in code for future implementation
**Plans**: 5 plans

Plans:
- [x] 06-01-PLAN.md — CRT atmosphere CSS + sound stubs (crt.css, useCRTToggle, sounds.ts)
- [ ] 06-02-PLAN.md — Theatrical boot sequence overhaul (LoginScreen, SyncScreen)
- [ ] 06-03-PLAN.md — Glitch hooks + typography/color audit (useGlitchHover, useAmbientGlitch, terminal.css)
- [ ] 06-04-PLAN.md — App wiring (CRT toggle in StatusBar, glitch on interactive elements, TypingText system messages)
- [ ] 06-05-PLAN.md — Build verification and human end-to-end aesthetic verification

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation & Authentication | 3/3 | Complete | 2026-02-21 |
| 2. Text Chat Core | 3/3 | Complete | 2026-02-21 |
| 3. Chat Polish & Presence | 2/2 | Complete   | 2026-02-22 |
| 4. Forum Threading | 5/5 | Complete   | 2026-02-22 |
| 5. Voice Chat | 5/5 | Complete   | 2026-02-22 |
| 6. Cyberpunk Aesthetic | 5/5 | Complete   | 2026-02-22 |

---
*Roadmap created: 2026-02-21*
*Last updated: 2026-02-22 (Phase 6 Plan 01 complete — CRT atmosphere CSS, useCRTToggle hook, sound stubs)*
