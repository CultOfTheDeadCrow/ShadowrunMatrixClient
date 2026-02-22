# Requirements: ShadowrunMatrixClient

**Defined:** 2026-02-21
**Core Value:** Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication

- [x] **AUTH-01**: User can log in with username, password, and homeserver URL (default from config, editable)
- [x] **AUTH-02**: User session persists across browser refresh via localStorage (access token + device ID)
- [x] **AUTH-03**: User can log out, clearing session and returning to login screen
- [x] **AUTH-04**: Login screen displays theatrical boot sequence with ASCII art and character-by-character typing animation

### Room Management

- [x] **ROOM-01**: User can see list of joined rooms in a left sidebar
- [x] **ROOM-02**: User can click a room to open its message view
- [x] **ROOM-03**: Rooms are grouped in sidebar by type (text, forum) via custom `net.shadownet.room_type` state event
- [x] **ROOM-04**: User can toggle a member list panel showing room members with display names

### Text Chat

- [x] **CHAT-01**: User can send text messages in a room (Enter to send, Shift+Enter for newline)
- [x] **CHAT-02**: User can receive messages in real time via Matrix sync
- [x] **CHAT-03**: User can scroll to top of message view to load older messages (backward pagination)
- [x] **CHAT-04**: Messages render with markdown support (bold, italic, code blocks, inline code, links)
- [x] **CHAT-05**: Each message displays timestamp, sender display name, and message body

### Forum Channels

- [x] **FORUM-01**: User can view a list of threads (top-level messages) in forum rooms with reply count and last activity
- [x] **FORUM-02**: User can click a thread to see the original post and all threaded replies
- [x] **FORUM-03**: User can create a new thread by posting a top-level message in a forum room
- [x] **FORUM-04**: User can reply to a thread using Matrix `m.thread` relation type

### Voice Chat

- [x] **VOICE-01**: User can join a voice session in the designated voice room (WebRTC peer-to-peer mesh)
- [x] **VOICE-02**: User can mute/unmute their local microphone
- [x] **VOICE-03**: User can see list of connected peers with their mute status
- [x] **VOICE-04**: User can see visual speaking indicator (pulsing glow) on active peers
- [x] **VOICE-05**: User can disconnect from voice session
- [x] **VOICE-06**: Persistent voice bar is visible at bottom of screen when in a voice session

### Presence

- [x] **PRES-01**: User can see online/offline/unavailable status of room members in member list
- [x] **PRES-02**: User can set their own presence status via Matrix presence API

### Aesthetic

- [x] **UI-01**: App uses phosphor green (#00ff41) on near-black (#0a0a0a) color palette consistently
- [x] **UI-02**: All typography uses monospace fonts (JetBrains Mono primary, Share Tech Mono fallback, VT323 for display)
- [x] **UI-03**: CRT scanline overlay via CSS pseudo-elements and text glow via text-shadow applied globally
- [x] **UI-04**: Interactive elements display glitch effect on hover
- [x] **UI-05**: System messages render character-by-character with typing animation
- [x] **UI-06**: Sound effect hooks stubbed in code for future keyclick/notification implementation

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Chat Polish

- **CHAT-06**: User can edit own messages (m.replace relation with m.new_content)
- **CHAT-07**: User can delete own messages (m.room.redaction event)
- **CHAT-08**: User can see typing indicators ("User is typing...") in current room
- **CHAT-09**: User can see unread message count/dot indicator on rooms in sidebar

### Room Types

- **ROOM-05**: Announcement rooms enforce read-only for non-admins via Matrix power levels

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| End-to-end encryption (E2EE) | Massive complexity (libolm/crypto, key verification) — private server lowers threat model |
| Push notifications | Desktop browser target, users actively engaged when app is open |
| File/image uploads | Storage/bandwidth complexity — defer to post-MVP |
| TURN server configuration | MVP assumes same-network peers — document limitation |
| Mobile layout | Desktop browser only per constraints |
| Registration / account creation | Accounts pre-created on Conduit server |
| Emoji reactions | Nice to have, skip for MVP |
| Spaces/community hierarchy | Small group doesn't need nested organization |
| Electron wrapper | Browser is sufficient for MVP |
| Video chat | Audio only — video adds bandwidth/UI complexity without value |
| Sound effects implementation | Hooks only — actual sounds deferred |
| Rich text editor (WYSIWYG) | Markdown input is sufficient |
| Search | Small message volume, defer to post-MVP |
| OAuth / social login | Email/password sufficient for private group |
| Multi-device sync | Single session per user assumed |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Complete |
| AUTH-02 | Phase 1 | Complete |
| AUTH-03 | Phase 1 | Complete |
| AUTH-04 | Phase 1 | Complete |
| ROOM-01 | Phase 1 | Complete |
| ROOM-02 | Phase 1 | Complete |
| ROOM-03 | Phase 1 | Complete |
| ROOM-04 | Phase 3 | Complete |
| CHAT-01 | Phase 2 | Complete |
| CHAT-02 | Phase 2 | Complete |
| CHAT-03 | Phase 2 | Complete |
| CHAT-04 | Phase 2 | Complete |
| CHAT-05 | Phase 2 | Complete |
| FORUM-01 | Phase 4 | Complete |
| FORUM-02 | Phase 4 | Complete |
| FORUM-03 | Phase 4 | Complete |
| FORUM-04 | Phase 4 | Complete |
| VOICE-01 | Phase 5 | Complete |
| VOICE-02 | Phase 5 | Complete |
| VOICE-03 | Phase 5 | Complete |
| VOICE-04 | Phase 5 | Complete |
| VOICE-05 | Phase 5 | Complete |
| VOICE-06 | Phase 5 | Complete |
| PRES-01 | Phase 3 | Complete |
| PRES-02 | Phase 3 | Complete |
| UI-01 | Phase 6 | Complete |
| UI-02 | Phase 6 | Complete |
| UI-03 | Phase 6 | Complete |
| UI-04 | Phase 6 | Complete |
| UI-05 | Phase 6 | Complete |
| UI-06 | Phase 6 | Complete |

**Coverage:**
- v1 requirements: 31 total
- Mapped to phases: 31
- Unmapped: 0

---
*Requirements defined: 2026-02-21*
*Last updated: 2026-02-22 (UI-03 and UI-06 complete via Phase 6 Plan 01)*
