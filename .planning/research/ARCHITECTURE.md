# Architecture Patterns: Matrix Chat Client

**Domain:** Real-time chat application (Matrix protocol)
**Researched:** 2026-02-21
**Confidence:** MEDIUM (based on training data — verification tools unavailable)

## Research Limitations

**IMPORTANT:** This research is based on training data (knowledge cutoff January 2025) without verification from Context7, official documentation, or current web sources due to tool access restrictions. Confidence levels reflect this limitation.

**Recommendation:** Validate critical architectural decisions against current matrix-js-sdk documentation and Element/Hydrogen reference implementations before implementation.

## Recommended Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     React Application                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   Login UI   │  │   Chat UI    │  │   Voice UI   │     │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │
│         │                 │                  │              │
│         └─────────┬───────┴──────────────────┘              │
│                   │                                         │
│         ┌─────────▼──────────────────────┐                 │
│         │   State Management (Zustand)   │                 │
│         │  - Auth state                  │                 │
│         │  - Room list                   │                 │
│         │  - Active room                 │                 │
│         │  - Timeline events             │                 │
│         │  - WebRTC peer state           │                 │
│         └─────────┬──────────────────────┘                 │
│                   │                                         │
├───────────────────┼─────────────────────────────────────────┤
│                   │                                         │
│         ┌─────────▼──────────────────────┐                 │
│         │   Matrix Client Wrapper        │                 │
│         │  - MatrixClient lifecycle      │                 │
│         │  - Event listener registration │                 │
│         │  - Sync state management       │                 │
│         └─────────┬──────────────────────┘                 │
│                   │                                         │
├───────────────────┼─────────────────────────────────────────┤
│                   │                                         │
│         ┌─────────▼──────────────────────┐                 │
│         │   matrix-js-sdk Client         │                 │
│         │  - /sync long-polling loop     │                 │
│         │  - Room state store            │                 │
│         │  - Timeline management         │                 │
│         │  - Event handlers              │                 │
│         └─────────┬──────────────────────┘                 │
│                   │                                         │
│         ┌─────────▼──────────────────────┐                 │
│         │   Matrix Homeserver (Conduit)  │                 │
│         │  - REST API (/_matrix/client)  │                 │
│         │  - Event stream                │                 │
│         └────────────────────────────────┘                 │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                    WebRTC Layer                             │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │   WebRTC Manager                                     │  │
│  │  - RTCPeerConnection per peer                       │  │
│  │  - SDP offer/answer via Matrix signaling            │  │
│  │  - ICE candidate exchange                           │  │
│  │  - Audio stream management                          │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Component Boundaries

| Component | Responsibility | Communicates With | State Ownership |
|-----------|---------------|-------------------|-----------------|
| **MatrixClient Wrapper** | SDK lifecycle, event subscription, sync coordination | matrix-js-sdk, Zustand store | Client instance, sync state |
| **Zustand Store** | Application state (rooms, messages, auth, voice peers) | All UI components, MatrixClient wrapper | All application state |
| **matrix-js-sdk Client** | Protocol implementation, /sync loop, room/event store | Homeserver, MatrixClient wrapper | Internal SDK state (Room objects, timeline) |
| **Room List Component** | Display rooms grouped by type, unread indicators | Zustand store (read) | UI-only state (collapsed groups) |
| **Timeline Component** | Render messages, handle scrollback pagination | Zustand store (read/write for pagination) | Scroll position, loading state |
| **Composer Component** | Message input, markdown preview, send | MatrixClient wrapper (send), Zustand (read room) | Draft text, preview toggle |
| **WebRTC Manager** | Peer connection lifecycle, signaling, audio streams | matrix-js-sdk (signaling messages), Zustand (peer state) | RTCPeerConnection map, MediaStream |
| **Voice UI** | Mute toggle, peer list, speaking indicators | WebRTC Manager, Zustand (peer state) | Local mute state, audio level meters |

## Data Flow

### 1. Initialization Flow

```
User visits app
  → React app mounts
    → Check localStorage for session token
      → If exists: createClient(baseUrl, userId, accessToken)
      → If not: Show login screen
    → client.startClient({ initialSyncLimit: 20 })
      → SDK begins /sync loop
        → First sync (initial=true): Full room state
          → Store rooms in SDK's internal RoomStore
          → Emit 'Room' events for each room
        → Subsequent syncs: Incremental updates
    → MatrixClient wrapper listens for events
      → 'Room' → update Zustand room list
      → 'Room.timeline' → update Zustand timeline
      → 'sync' → update sync state (PREPARED, SYNCING, ERROR)
```

**Confidence:** MEDIUM (standard pattern in matrix-js-sdk clients)

### 2. Message Receive Flow

```
Homeserver sends event in /sync response
  → SDK processes event
    → Updates Room.timeline (TimelineSet)
    → Emits 'Room.timeline' event
      → Parameters: (event, room, toStartOfTimeline, removed, data)
  → MatrixClient wrapper event handler
    → Extract event, roomId
    → Update Zustand store
      → Append to room's timeline array
      → Update unread count if room not active
      → Sort rooms by latest activity
  → Timeline Component re-renders
    → Maps events to MessageBubble components
    → Auto-scroll if at bottom
```

**Confidence:** HIGH (core SDK behavior)

### 3. Message Send Flow

```
User types message, presses Enter
  → Composer calls client.sendTextMessage(roomId, body)
    → SDK creates event with txnId
    → Immediately adds to local timeline (optimistic update)
      → Emits 'Room.timeline' with event (status: SENDING)
    → POST to /_matrix/client/v3/rooms/{roomId}/send/m.room.message
      → Server responds with event_id
        → SDK updates local event with server event_id
        → Emits 'Room.timeline' again (status: SENT)
  → Timeline updates twice
    → First: Optimistic (local txnId)
    → Second: Confirmed (server event_id)
```

**Confidence:** HIGH (documented SDK behavior)

### 4. WebRTC Signaling Flow

```
User clicks "Join Voice"
  → WebRTC Manager.joinVoice(voiceRoomId)
    → Get list of users in voice room from room state
    → For each peer:
      → Create RTCPeerConnection
      → Add local audio track
      → If initiator: Create offer
        → peerConnection.createOffer()
        → peerConnection.setLocalDescription(offer)
        → Send offer via Matrix
          → client.sendEvent(voiceRoomId, 'net.shadownet.webrtc', {
              type: 'offer',
              target: peerId,
              sdp: offer.sdp
            })
      → Listen for ICE candidates
        → peerConnection.onicecandidate = (event) => {
            client.sendEvent(voiceRoomId, 'net.shadownet.webrtc', {
              type: 'ice-candidate',
              target: peerId,
              candidate: event.candidate
            })
          }
  → MatrixClient wrapper listens for 'net.shadownet.webrtc' events
    → Type 'offer': Create answer, send via Matrix
    → Type 'answer': setRemoteDescription
    → Type 'ice-candidate': addIceCandidate
  → WebRTC connections establish
    → peerConnection.ontrack receives remote audio
    → Update Zustand with peer connection state
  → Voice UI updates with peer list
```

**Confidence:** MEDIUM (standard WebRTC + Matrix signaling pattern, custom event type)

### 5. Thread/Forum Flow

```
User creates thread in forum room
  → Composer sends message with m.thread relation
    → client.sendEvent(roomId, 'm.room.message', {
        body: "Thread title",
        msgtype: 'm.text',
        'm.relates_to': {
          rel_type: 'm.thread',
          event_id: rootEventId  // parent thread event
        }
      })
  → SDK stores thread relations
    → Room.getThreads() returns Map of thread roots
    → room.getThread(eventId) returns Thread object
      → Thread has .timeline for replies
  → UI queries threads
    → Store syncs threads from SDK
    → Thread list shows: root message, reply count, last activity
    → Clicking thread opens timeline filtered to thread events
```

**Confidence:** MEDIUM (m.thread spec-defined, SDK support varies by version)

### 6. Typing Indicators Flow

```
User types in Composer
  → Debounced: client.sendTyping(roomId, true, 10000)
    → POST /_matrix/client/v3/rooms/{roomId}/typing/{userId}
      → Server broadcasts to room members
  → Other clients receive typing event in /sync
    → SDK emits 'RoomMember.typing' event
  → MatrixClient wrapper updates Zustand
    → Store typing user IDs per room
  → Timeline header shows "UserName is typing..."
  → Timeout clears typing state (or user sends message)
    → client.sendTyping(roomId, false)
```

**Confidence:** HIGH (standard feature)

## Critical Architecture Patterns

### Pattern 1: SDK Event Listener Bridge

**What:** Centralized event listener that bridges matrix-js-sdk events to Zustand store updates.

**Why:** matrix-js-sdk uses event emitters, React components use state. Bridge pattern keeps SDK concerns separate from UI state.

**Structure:**

```typescript
// MatrixClientContext.tsx or useMatrixClient hook
useEffect(() => {
  if (!client) return;

  const handlers = {
    'Room': (room: Room) => {
      store.addRoom(room);
    },
    'Room.timeline': (
      event: MatrixEvent,
      room: Room,
      toStartOfTimeline: boolean
    ) => {
      if (toStartOfTimeline) {
        store.prependEvents(room.roomId, [event]);
      } else {
        store.appendEvents(room.roomId, [event]);
      }
    },
    'RoomMember.typing': (event: MatrixEvent, member: RoomMember) => {
      store.setTyping(member.roomId, member.userId, member.typing);
    },
    'sync': (state: SyncState, prevState: SyncState) => {
      store.setSyncState(state);
    }
  };

  Object.entries(handlers).forEach(([event, handler]) => {
    client.on(event as any, handler);
  });

  return () => {
    Object.entries(handlers).forEach(([event, handler]) => {
      client.off(event as any, handler);
    });
  };
}, [client]);
```

**When:** Always — fundamental pattern for React + matrix-js-sdk integration.

**Confidence:** HIGH

### Pattern 2: Sync State Machine

**What:** Track SDK sync lifecycle states and expose to UI.

**Why:** Sync failures need user feedback. Different states require different UI (loading spinner, retry button, synced indicator).

**States:**

```typescript
type SyncState =
  | 'IDLE'        // Client not started
  | 'PREPARED'    // Initial sync complete, ready to show UI
  | 'SYNCING'     // Actively syncing (incremental)
  | 'RECONNECTING'// Network issue, attempting reconnect
  | 'ERROR'       // Sync failed, user action needed
  | 'STOPPED';    // Client.stopClient() called

// SDK emits 'sync' event with these states
client.on('sync', (state, prevState, data) => {
  if (state === 'PREPARED') {
    // Initial sync done, safe to render rooms
  } else if (state === 'ERROR') {
    // Show retry UI
  }
});
```

**When:** Immediately after client initialization.

**Confidence:** HIGH (documented SDK states)

### Pattern 3: Optimistic Timeline Updates

**What:** Show sent messages immediately before server confirmation.

**Why:** Perceived performance. Network latency makes waiting for server response feel sluggish.

**Implementation:**

```typescript
// Send message
const txnId = client.makeTxnId();
const pendingEvent = {
  type: 'm.room.message',
  content: { body, msgtype: 'm.text' },
  sender: client.getUserId(),
  event_id: txnId, // Temporary ID
  origin_server_ts: Date.now(),
  unsigned: { transaction_id: txnId },
  status: 'sending' // Custom flag
};

// Add to store immediately
store.appendEvent(roomId, pendingEvent);

// Send to server
client.sendTextMessage(roomId, body, txnId).then((res) => {
  // Server returns real event_id
  store.updateEvent(roomId, txnId, {
    event_id: res.event_id,
    status: 'sent'
  });
}).catch((err) => {
  store.updateEvent(roomId, txnId, {
    status: 'failed',
    error: err.message
  });
});
```

**When:** All user-generated events (messages, reactions, edits).

**Confidence:** MEDIUM (common pattern, implementation varies)

### Pattern 4: Timeline Pagination

**What:** Load older messages on scroll-to-top.

**Why:** Loading all history upfront is wasteful. Paginate as needed.

**Implementation:**

```typescript
// Timeline component detects scroll to top
const handleScroll = () => {
  if (scrollTop === 0 && !isLoadingMore) {
    loadOlderMessages();
  }
};

const loadOlderMessages = async () => {
  setIsLoadingMore(true);
  const room = client.getRoom(roomId);

  // SDK method to paginate backwards
  await client.scrollback(room, 50); // Load 50 older events

  // SDK emits 'Room.timeline' with toStartOfTimeline=true
  // Store prepends events
  setIsLoadingMore(false);
};
```

**Gotcha:** Preserve scroll position after prepending. User should stay at same message, not scroll to top.

**Confidence:** MEDIUM (SDK provides scrollback, scroll preservation is UI concern)

### Pattern 5: WebRTC Mesh Topology

**What:** Each peer maintains direct RTCPeerConnection to every other peer (full mesh).

**Why:** Low latency, no server infrastructure. Works for ≤8-12 peers.

**Structure:**

```typescript
class WebRTCManager {
  private peers: Map<string, RTCPeerConnection> = new Map();

  async joinCall(roomId: string) {
    const room = client.getRoom(roomId);
    const members = room.getJoinedMembers();

    for (const member of members) {
      if (member.userId === client.getUserId()) continue;

      const pc = new RTCPeerConnection(iceConfig);

      // Add local audio track
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => pc.addTrack(track, stream));

      // Handle remote tracks
      pc.ontrack = (event) => {
        this.handleRemoteTrack(member.userId, event.streams[0]);
      };

      // Send ICE candidates via Matrix
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          client.sendEvent(roomId, 'net.shadowrun.webrtc', {
            type: 'ice-candidate',
            target: member.userId,
            candidate: event.candidate
          });
        }
      };

      // Create offer if we're the initiator (lexicographically lower userId)
      if (client.getUserId() < member.userId) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        client.sendEvent(roomId, 'net.shadowrun.webrtc', {
          type: 'offer',
          target: member.userId,
          sdp: offer.sdp
        });
      }

      this.peers.set(member.userId, pc);
    }
  }
}
```

**Scaling:** N peers = N*(N-1)/2 connections. At 8 peers = 28 connections. At 12 peers = 66 connections. Beyond that, mesh degrades.

**Confidence:** MEDIUM (standard WebRTC mesh, Matrix signaling is custom)

### Pattern 6: Room State Event Filtering

**What:** Query custom state events (`net.shadowrun.room_type`) to determine room rendering.

**Why:** State events are queryable, persistent, survive renames. Better than naming conventions.

**Implementation:**

```typescript
const room = client.getRoom(roomId);

// Get state event
const roomTypeEvent = room.currentState.getStateEvents('net.shadowrun.room_type', '');

const roomType = roomTypeEvent?.getContent()?.type || 'text'; // default to 'text'

// Group rooms by type
const groupedRooms = {
  text: rooms.filter(r => getRoomType(r) === 'text'),
  announcement: rooms.filter(r => getRoomType(r) === 'announcement'),
  forum: rooms.filter(r => getRoomType(r) === 'forum')
};
```

**Setting state events (admin only):**

```typescript
await client.sendStateEvent(
  roomId,
  'net.shadowrun.room_type',
  { type: 'forum' },
  '' // state key (empty for singleton state)
);
```

**Confidence:** HIGH (state events are core Matrix feature)

## Anti-Patterns to Avoid

### Anti-Pattern 1: Directly Mutating SDK Objects

**What:** Modifying Room or MatrixEvent objects returned by SDK.

**Why bad:** SDK owns this state. Mutations cause desync between SDK's view and your view. SDK may rewrite objects during sync.

**Instead:** Copy data out of SDK objects into your own state.

```typescript
// BAD
const room = client.getRoom(roomId);
room.customProperty = 'value'; // Don't mutate SDK objects

// GOOD
const room = client.getRoom(roomId);
const roomData = {
  roomId: room.roomId,
  name: room.name,
  customProperty: 'value'
};
store.setRoom(roomData);
```

**Confidence:** HIGH

### Anti-Pattern 2: Storing SDK Objects in React State

**What:** Putting Room or MatrixEvent objects directly into useState/Zustand.

**Why bad:** SDK objects are mutable, reference-equal. React won't detect changes when SDK updates them internally. Also, circular references break serialization.

**Instead:** Extract primitives and store those.

```typescript
// BAD
const [room, setRoom] = useState(client.getRoom(roomId));

// GOOD
const [roomData, setRoomData] = useState({
  roomId: room.roomId,
  name: room.name,
  topic: room.currentState.getStateEvents('m.room.topic', '')?.getContent()?.topic
});
```

**Confidence:** HIGH

### Anti-Pattern 3: Starting Client Before Event Listeners

**What:** Calling client.startClient() before attaching event listeners.

**Why bad:** Initial sync events fire immediately. If listeners aren't attached, you miss 'Room' and 'Room.timeline' events for initial data. UI stays empty.

**Instead:** Attach all listeners, THEN start client.

```typescript
// BAD
client.startClient();
client.on('Room', handleRoom); // Might miss initial rooms

// GOOD
client.on('Room', handleRoom);
client.on('Room.timeline', handleTimeline);
client.on('sync', handleSync);
client.startClient(); // Now listeners catch initial sync
```

**Confidence:** HIGH

### Anti-Pattern 4: Polling client.getRoom() in Render

**What:** Calling SDK methods directly in render function.

**Why bad:** SDK state can change during sync, causing unexpected re-renders. Not reactive — won't update when SDK updates.

**Instead:** Subscribe to SDK events, update state, render from state.

```typescript
// BAD
function Timeline({ roomId }) {
  const room = client.getRoom(roomId);
  const events = room.timeline; // Not reactive, stale data
  return events.map(e => <Message event={e} />);
}

// GOOD
function Timeline({ roomId }) {
  const events = useStore(state => state.timelines[roomId]);
  return events.map(e => <Message event={e} />);
}
```

**Confidence:** HIGH

### Anti-Pattern 5: Multiple Client Instances

**What:** Creating multiple MatrixClient instances.

**Why bad:** Each client syncs independently, wasteful. Event deduplication breaks. Session conflicts.

**Instead:** Single client instance, passed via Context or singleton.

```typescript
// BAD
function ChatView() {
  const client = sdk.createClient({ ... }); // Creates new client every render
}

// GOOD
const MatrixClientContext = createContext<MatrixClient | null>(null);

function App() {
  const [client] = useState(() => sdk.createClient({ ... }));
  return (
    <MatrixClientContext.Provider value={client}>
      <ChatView />
    </MatrixClientContext.Provider>
  );
}
```

**Confidence:** HIGH

### Anti-Pattern 6: Forgetting to Clean Up Event Listeners

**What:** Attaching listeners in useEffect without cleanup.

**Why bad:** Listeners accumulate on re-renders. Handler fires multiple times. Memory leak.

**Instead:** Return cleanup function from useEffect.

```typescript
// BAD
useEffect(() => {
  client.on('Room.timeline', handleTimeline);
}, []); // No cleanup, listener never removed

// GOOD
useEffect(() => {
  client.on('Room.timeline', handleTimeline);
  return () => {
    client.off('Room.timeline', handleTimeline);
  };
}, []);
```

**Confidence:** HIGH

## Component Hierarchy

```
App
├── MatrixClientProvider (Context for client instance)
│   └── AuthGuard (Checks session, shows login or main UI)
│       ├── LoginScreen (if not authenticated)
│       │   └── BootSequence (ASCII art, typing animation)
│       └── MainLayout (if authenticated)
│           ├── Sidebar
│           │   ├── ServerStatus (sync state indicator)
│           │   ├── RoomList
│           │   │   ├── RoomGroup (text/announcement/forum)
│           │   │   └── RoomListItem (unread badge, typing indicator)
│           │   └── UserProfile (presence, logout)
│           ├── ChatView (changes based on room type)
│           │   ├── RoomHeader
│           │   │   ├── RoomName
│           │   │   ├── RoomTopic
│           │   │   └── MemberListToggle
│           │   ├── Timeline (for text/announcement rooms)
│           │   │   ├── ScrollbackLoader (pagination trigger)
│           │   │   ├── MessageBubble[]
│           │   │   │   ├── Avatar
│           │   │   │   ├── SenderName
│           │   │   │   ├── MessageContent (react-markdown)
│           │   │   │   └── MessageActions (edit, delete, reply)
│           │   │   └── TypingIndicator
│           │   ├── ThreadList (for forum rooms)
│           │   │   └── ThreadPreview[]
│           │   │       ├── ThreadTitle
│           │   │       ├── ReplyCount
│           │   │       └── LastActivity
│           │   ├── ThreadView (when thread selected)
│           │   │   ├── ThreadRoot (original post)
│           │   │   └── Timeline (replies in thread)
│           │   └── Composer (if user has permission)
│           │       ├── MarkdownEditor
│           │       ├── SendButton
│           │       └── FormattingToolbar (optional)
│           ├── MemberList (toggleable panel)
│           │   └── MemberListItem[]
│           │       ├── Avatar
│           │       ├── DisplayName
│           │       └── PresenceIndicator
│           └── VoicePanel (when in voice channel)
│               ├── PeerList
│               │   └── VoicePeer[]
│               │       ├── Avatar
│               │       ├── DisplayName
│               │       └── SpeakingIndicator (audio level)
│               ├── LocalControls
│               │   ├── MuteToggle
│               │   └── DisconnectButton
│               └── ConnectionStatus
└── GlobalComponents
    ├── CRTScanlineOverlay (CSS effect layer)
    ├── ErrorBoundary (catches React errors)
    └── NotificationManager (future: desktop notifications)
```

**Confidence:** MEDIUM (standard React chat app structure, specific to project requirements)

## State Management Strategy

### Zustand Store Structure

```typescript
interface MatrixStore {
  // Auth
  client: MatrixClient | null;
  syncState: SyncState;
  userId: string | null;

  // Rooms
  rooms: Record<string, RoomData>;
  activeRoomId: string | null;

  // Timelines (indexed by roomId)
  timelines: Record<string, TimelineEvent[]>;

  // Threads (for forum rooms)
  threads: Record<string, ThreadData[]>; // roomId -> threads
  activeThreadId: string | null;

  // Typing indicators
  typing: Record<string, string[]>; // roomId -> userIds typing

  // Voice
  voiceState: {
    inCall: boolean;
    peers: Record<string, PeerState>; // userId -> connection state
    localMuted: boolean;
  };

  // Actions
  setClient: (client: MatrixClient) => void;
  addRoom: (room: Room) => void;
  appendEvents: (roomId: string, events: MatrixEvent[]) => void;
  prependEvents: (roomId: string, events: MatrixEvent[]) => void;
  setActiveRoom: (roomId: string) => void;
  joinVoice: () => Promise<void>;
  leaveVoice: () => void;
  toggleMute: () => void;
}
```

**Why Zustand:** Lightweight, less boilerplate than Redux, better than Context for cross-component state, easy to integrate with SDK events.

**Confidence:** MEDIUM (project requirement, standard pattern)

### Derived State Pattern

Don't store computed values. Compute on-the-fly in selectors.

```typescript
// Store only primitive data
rooms: Record<string, RoomData>

// Compute in selector
const useGroupedRooms = () => useStore(state => {
  const { rooms } = state;
  return {
    text: Object.values(rooms).filter(r => r.type === 'text'),
    announcement: Object.values(rooms).filter(r => r.type === 'announcement'),
    forum: Object.values(rooms).filter(r => r.type === 'forum')
  };
});
```

**Confidence:** HIGH (standard practice)

## Build Order Recommendations

### Phase 1: Core SDK Integration (Foundation)

**Build order:**
1. Matrix client initialization (login, session restore)
2. Sync state management
3. Event listener bridge to Zustand
4. Basic room list (no grouping, just display)

**Why first:** Everything depends on SDK connection. Can't render rooms without sync. Must be solid before UI complexity.

**Validation:** Can login, see sync state, see room names in console.

**Confidence:** HIGH

### Phase 2: Room & Timeline Display (Core UX)

**Build order:**
1. Room list with type-based grouping
2. Timeline component with message rendering
3. Composer (send text messages)
4. Optimistic updates for sent messages
5. Typing indicators

**Why second:** Users need to see and send messages. Core chat functionality. Room structure informs all future features.

**Dependencies:** Phase 1 complete (sync working, rooms populated).

**Validation:** Can send/receive messages, see typing indicators, messages appear immediately.

**Confidence:** HIGH

### Phase 3: Timeline Features (Polish)

**Build order:**
1. Scrollback pagination
2. Message edit/delete (own messages)
3. Unread indicators
4. Presence indicators
5. Member list panel

**Why third:** Enhances core chat, not critical for MVP. Pagination requires understanding Timeline structure from Phase 2.

**Dependencies:** Phase 2 complete (Timeline rendering).

**Validation:** Can scroll to load older messages, edit/delete works, unread badges update.

**Confidence:** HIGH

### Phase 4: Forum/Threads (Specialized)

**Build order:**
1. Thread data extraction from SDK
2. ThreadList view component
3. ThreadView timeline (filtered to thread)
4. Thread creation from Composer

**Why fourth:** Requires understanding of both Timeline (Phase 2) and SDK event relations. More complex data model.

**Dependencies:** Phase 2 and 3 complete.

**Validation:** Can create threads, view thread list, reply to threads.

**Confidence:** MEDIUM (m.thread support varies, verify SDK version)

### Phase 5: WebRTC Voice (Complex)

**Build order:**
1. WebRTC Manager service (separate from React)
2. Signaling via Matrix custom events
3. Peer connection lifecycle
4. Audio stream handling
5. Voice UI components (peer list, mute, speaking indicators)

**Why fifth:** Most complex, independent from text chat. Can be developed in parallel with Phase 4 if needed.

**Dependencies:** Phase 1 (for Matrix event sending). Independent of timeline.

**Validation:** Can connect to voice, hear peers, mute works, peers listed.

**Confidence:** MEDIUM (custom implementation, high complexity)

### Phase 6: Aesthetic Layer (Final Polish)

**Build order:**
1. CRT effects (scanlines, glow, phosphor colors)
2. Boot sequence login screen
3. Glitch effects on hover
4. Sound effect hooks (stubbed)
5. Announcement room power-level enforcement

**Why last:** Visual polish, doesn't affect functionality. Can be applied incrementally.

**Dependencies:** All functional phases complete.

**Validation:** Aesthetic matches spec, login sequence plays, effects don't impact performance.

**Confidence:** HIGH (CSS-only, no SDK complexity)

## Dependency Graph

```
Phase 1 (SDK Core)
  ↓
Phase 2 (Text Chat) ←─────┐
  ↓                        │
Phase 3 (Timeline Polish)  │
  ↓                        │
Phase 4 (Threads)          │
                           │
Phase 5 (WebRTC) ──────────┘ (parallel after Phase 1)

Phase 6 (Aesthetic) ← All phases complete
```

## Scalability Considerations

| Concern | At 8 users (MVP) | At 50 users | At 500 users |
|---------|------------------|-------------|--------------|
| **Sync loop** | Non-issue. Incremental sync handles well. | Same. SDK design. | Same. Matrix protocol scales. |
| **Timeline memory** | Load last 50 msgs per room, paginate older. | Same pattern. Might need cleanup for old messages. | Implement timeline windowing (keep only last N events in memory). |
| **WebRTC mesh** | 28 connections (8 peers). Works. | 1225 connections (50 peers). **BREAKS.** Need SFU. | Not viable. Must switch to SFU (Selective Forwarding Unit). |
| **Room list** | All rooms in memory. Fine. | Fine. SDK handles. | May need virtualization if >1000 rooms. |
| **Presence** | 8 users, non-issue. | Fine. | Consider disabling presence or batching updates. |

**Critical scalability cliff:** WebRTC mesh. At 8 users = perfect. At 10-12 users = degraded. At 15+ users = unusable.

**Recommendation:** Document mesh limitation. If group grows beyond 12, plan migration to SFU (e.g., mediasoup, Janus).

**Confidence:** HIGH (well-known mesh scaling limits)

## Technology-Specific Notes

### matrix-js-sdk Version Considerations

**Latest version (as of training cutoff):** ~v30.x (verify current version)

**Critical features:**
- **Threads:** Full support added in v19.x. Ensure SDK version ≥19.
- **Sync v2:** Standard. No changes needed.
- **WebRTC:** SDK provides call infrastructure, but for mesh signaling you're rolling custom.

**Vite compatibility:**
- SDK uses CommonJS. Add to `vite.config.ts`:

```typescript
optimizeDeps: {
  include: ['matrix-js-sdk']
}
```

**Confidence:** MEDIUM (version-specific, verify current SDK docs)

### Conduit Homeserver Compatibility

**Conduit** is a lightweight Matrix homeserver written in Rust. Mostly spec-compliant but:

- **Missing features (historical):** Some admin APIs, some federation edge cases.
- **Voice signaling:** Conduit just passes events, no special handling needed.
- **State events:** Fully supported. Custom events like `net.shadowrun.room_type` work.

**Recommendation:** Test custom state events and WebRTC signaling early. Conduit should handle both, but verify.

**Confidence:** LOW (Conduit specifics outside training data focus)

### React + TypeScript Patterns

**Recommended hooks structure:**

```typescript
// hooks/useMatrixClient.ts
export const useMatrixClient = () => {
  const client = useStore(state => state.client);
  return client;
};

// hooks/useRoom.ts
export const useRoom = (roomId: string) => {
  const room = useStore(state => state.rooms[roomId]);
  return room;
};

// hooks/useTimeline.ts
export const useTimeline = (roomId: string) => {
  const events = useStore(state => state.timelines[roomId] || []);
  return events;
};
```

**Confidence:** HIGH

## Open Questions & Research Flags

### HIGH Priority (validate before Phase 4)

- **Matrix thread support in matrix-js-sdk:** What version introduced `room.getThreads()`? Does it require server-side aggregation? Verify current SDK docs.
- **Conduit thread support:** Does Conduit implement thread aggregation? May need client-side thread extraction from relations.

### MEDIUM Priority (validate before Phase 5)

- **WebRTC ICE configuration:** What STUN servers to use? Google's public STUN sufficient? No TURN needed for same-network assumption?
- **Custom event namespacing:** Spec recommends `com.example` not `net.shadowrun`. Does it matter functionally? (Answer: No, just convention.)

### LOW Priority (nice-to-have)

- **Timeline event cleanup:** When to remove old events from memory? LRU cache pattern? (Not needed at 8 users.)
- **Presence performance:** Does Conduit rate-limit presence updates? (Unlikely to matter at 8 users.)

## Sources

**NOTE:** All sources are from training data (knowledge cutoff January 2025). Verification tools were unavailable during research.

**Recommended verification sources:**
- Official matrix-js-sdk documentation: https://matrix-org.github.io/matrix-js-sdk/
- Matrix Client-Server API spec: https://spec.matrix.org/latest/client-server-api/
- Element (reference implementation): https://github.com/vector-im/element-web
- Hydrogen (lightweight client): https://github.com/vector-im/hydrogen-web (good architectural reference)
- Conduit documentation: https://conduit.rs/ (verify custom event support)

**Confidence assessment:**
- SDK lifecycle, sync loop, event handling: MEDIUM-HIGH (stable API patterns)
- WebRTC mesh topology: HIGH (standard WebRTC, well-documented)
- Thread implementation: LOW-MEDIUM (spec-defined but SDK version-dependent)
- Conduit specifics: LOW (outside primary training focus)

---

**Final recommendation:** Validate SDK version and Conduit compatibility for threads and custom events before committing to Phase 4 architecture. Core patterns (Phases 1-3, 5-6) are high confidence.
