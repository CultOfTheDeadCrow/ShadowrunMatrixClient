# Matrix Client — MVP Spec

## Project Overview

Build a Matrix chat client with a **retro cyberpunk aesthetic** — think Shadowrun era terminals, ICE interfaces, and corporate intrusion software. This is for a small private tabletop RPG group (~8 people). The homeserver is a self-hosted Conduit instance.

## Tech Stack

- **Framework**: React + TypeScript
- **Matrix SDK**: `matrix-js-sdk` (npm)
- **Styling**: CSS Modules or plain CSS — no Tailwind. Full custom aesthetic control required.
- **Voice**: WebRTC (native browser API), no external voice SDK
- **Build tool**: Vite
- **Target**: Desktop browser (Electron wrapper is out of scope for MVP)

## Aesthetic Direction

Retro-futuristic cyberpunk terminal. Every UI decision should be filtered through: *"Does this look like software from a dystopian megacorp's internal network circa 2054?"*

**Visual rules:**
- Color palette: near-black backgrounds (`#0a0a0a`, `#0d0f0a`), phosphor green (`#00ff41`) or amber (`#ffb000`) as primary text/accent, deep red for alerts/errors, muted grey for secondary text
- Typography: monospace throughout — `JetBrains Mono`, `Share Tech Mono`, or `VT323` for display elements. Load from Google Fonts.
- CRT effects: subtle scanline overlay via CSS pseudo-elements, slight text glow (`text-shadow`), optional screen flicker on load
- UI chrome: hard edges, no border-radius, dashed or single-pixel borders in accent color, ASCII art decorative elements acceptable
- Animations: typing cursor blink, text that "renders in" character by character for system messages, glitch effect on hover for interactive elements
- No gradients except as deliberate effects (e.g. scan sweep)

**Sound**: Out of scope for MVP but keep hooks in the code for future keyclick/notification sounds.

## Core MVP Features

### 1. Authentication

- Login form: username, password, homeserver URL (default to configured value, editable)
- Store session token in `localStorage` (access token + device ID)
- Auto-restore session on reload
- Logout clears session and returns to login screen
- No registration flow needed — accounts are pre-created on the server

### 2. Text Chat (Rooms)

- Left sidebar: list of joined rooms, grouped by type (see below)
- Room list shows unread indicator (count or dot)
- Click room → open message view
- Message view:
  - Scrollable message history, paginate upward (load more on scroll to top)
  - Each message: timestamp, sender display name, message body
  - Markdown rendering (basic: bold, italic, code blocks, inline code)
  - Message input bar at bottom, send on Enter, Shift+Enter for newline
  - Support editing own messages (m.room.message with `m.new_content`)
  - Support deleting own messages (m.room.redaction)
  - Typing indicators
- Room types to support:
  - **Text channel** — standard real-time chat room (`m.room.message`)
  - **Announcement** — read-only for non-admins (power level enforcement)

### 3. Forum Channels (Threaded Posts)

- Rooms designated as forum-style (can use a naming convention or room topic tag)
- In forum view: show list of threads (top-level messages), each with reply count and last activity
- Click thread → open thread view showing original post and all replies
- Reply input at bottom of thread view
- Creating a new thread = posting a new top-level message in the room
- Use Matrix threads (`m.thread` relation type) for replies

### 4. Voice Chat (WebRTC)

> Note: Matrix's native VoIP (MSC2746) is complex. For MVP, implement a lightweight peer-to-peer mesh using WebRTC with Matrix as the signaling channel. This works well for small groups (≤8 people).

**Signaling approach:**
- Use a dedicated Matrix room (e.g. `#voice:yourserver`) as the signaling channel
- Send WebRTC offer/answer/ICE candidates as `m.room.message` with `msgtype: "net.shadownet.webrtc"` (custom type, ignored by other clients)
- Each client tracks connected peers and manages RTCPeerConnection instances

**Voice UI:**
- Persistent voice bar at the bottom of the screen (always visible when in a session)
- Shows: connected peers with mute status, own mute toggle, disconnect button
- Mute/unmute local audio track
- Visual indicator (pulsing glow) on speaking peers (via `RTCRtpReceiver` audio level)
- No video — audio only for MVP

**Limitations to document:**
- No TURN server configured for MVP — will fail across strict NAT. Flag this clearly in the README.
- Mesh topology — fine for 8 people, not scalable beyond ~12

### 5. User Presence

- Show online/offline/unavailable status in room member list
- Set own presence via Matrix presence API
- Simple member list panel (toggleable sidebar)

## Project Structure

```
src/
  client/          # matrix-js-sdk initialization, singleton client
  components/
    auth/          # Login screen
    layout/        # App shell, sidebars, panels
    chat/          # Message view, message bubble, input bar
    forum/         # Thread list, thread view
    voice/         # Voice bar, peer indicators
    shared/        # Reusable UI primitives (Button, Input, etc.)
  hooks/           # useMatrixClient, useRoom, useVoice, usePresence
  store/           # Lightweight state (React Context or Zustand)
  styles/          # Global CSS, variables, CRT effects, typography
  types/           # TypeScript interfaces for Matrix events, app state
  utils/           # Markdown parser, event helpers, WebRTC helpers
  main.tsx
  App.tsx
```

## matrix-js-sdk Usage Notes

- Initialize with `createClient({ baseUrl, userId, accessToken, deviceId })`
- Start sync with `client.startClient({ initialSyncLimit: 20 })`
- Listen to events via `client.on("Room.timeline", ...)`, `client.on("sync", ...)`
- Fetch room messages: `client.scrollback(room, limit)`
- Send message: `client.sendMessage(roomId, content)`
- Thread reply: send event with `m.relates_to: { rel_type: "m.thread", event_id: threadRootId }`
- Redact: `client.redactEvent(roomId, eventId)`
- Edit: send `m.room.message` with `m.relates_to: { rel_type: "m.replace", event_id: originalId }` and `m.new_content`

**Important:** matrix-js-sdk ships CommonJS and ESM. With Vite you may hit import issues — use:
```ts
import * as sdk from "matrix-js-sdk";
```
and check for required Vite config adjustments (`optimizeDeps.include`).

## Environment Configuration

Use a `.env` file (Vite format):

```
VITE_HOMESERVER_URL=http://localhost:8448
VITE_VOICE_ROOM_ID=!voiceroomid:localhost
```

Do not hardcode server URLs in component code.

## Out of Scope for MVP

- End-to-end encryption (libolm integration — significant complexity, add later)
- Push notifications
- File/image uploads
- TURN server configuration
- Mobile layout
- Registration / account creation UI
- Emoji reactions (nice to have, skip for now)
- Space/community hierarchy

## README Requirements

The generated project must include a `README.md` covering:

1. Prerequisites (Node version, Docker for local Conduit)
2. Local dev setup (`cp .env.example .env`, configure homeserver URL, `npm install`, `npm run dev`)
3. Conduit Docker Compose snippet for local testing
4. Known limitations (no TURN, no E2EE, small group only)
5. Deployment notes (build output → static host or nginx on VPS)

## Definition of Done (MVP)

- [ ] Can log in and restore session
- [ ] Can see and navigate joined rooms
- [ ] Can send and receive text messages in real time
- [ ] Can view and reply to threads in forum rooms
- [ ] Can join a voice session with at least one other peer (same network)
- [ ] CRT/cyberpunk aesthetic applied consistently across all views
- [ ] No TypeScript errors (`tsc --noEmit` passes)
- [ ] Runs against local Conduit Docker instance
