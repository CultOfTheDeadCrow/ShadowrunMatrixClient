# Domain Pitfalls: Matrix Chat Client

**Domain:** Real-time chat client with Matrix protocol, WebRTC voice, cyberpunk aesthetic
**Researched:** 2026-02-21
**Confidence:** MEDIUM (based on training data, Matrix SDK documentation patterns, WebRTC standards)

## Critical Pitfalls

Mistakes that cause rewrites or major issues.

### Pitfall 1: matrix-js-sdk Event Listener Memory Leaks
**What goes wrong:** Forgetting to remove event listeners when components unmount causes memory leaks that compound over time. With React's frequent re-renders and component lifecycle, a client can accumulate hundreds of duplicate listeners within hours of normal use. This manifests as increasingly sluggish UI, delayed message rendering, and eventually browser tab crashes.

**Why it happens:** The Matrix client (`MatrixClient` instance) is long-lived (session-scoped), but React components mount/unmount frequently. Each component that calls `client.on('Room.timeline', handler)` adds a listener. If not removed in cleanup, the handler persists even after component unmount. With sync loops firing events constantly, handlers pile up exponentially.

**Consequences:**
- Progressive performance degradation (seconds-long delays after 30+ minutes)
- Browser memory exhaustion (tab crashes at ~2GB RAM usage)
- Duplicate message rendering (same message appears multiple times)
- Event handlers firing from "dead" component closures with stale state

**Prevention:**
```typescript
// WRONG: Leaks handler on every re-render
useEffect(() => {
  matrixClient.on('Room.timeline', handleNewMessage);
}, [dependency]); // Missing cleanup!

// CORRECT: Always cleanup listeners
useEffect(() => {
  const handler = (event, room, toStartOfTimeline) => {
    handleNewMessage(event, room, toStartOfTimeline);
  };
  matrixClient.on('Room.timeline', handler);

  return () => {
    matrixClient.removeListener('Room.timeline', handler);
  };
}, [matrixClient]); // Stable dependency
```

**Detection:**
- Monitor `matrixClient.listenerCount('Room.timeline')` in dev tools
- Watch for duplicate log statements from event handlers
- Profile memory growth over 30+ minute sessions
- Check React DevTools for stale closures

**Phase mapping:** Phase 1 (Core Chat) — establish listener patterns early before complexity grows

---

### Pitfall 2: Vite + matrix-js-sdk CommonJS/ESM Incompatibility
**What goes wrong:** `matrix-js-sdk` historically ships with mixed CommonJS/ESM modules and deep dependencies (like `olm`, `matrix-events-sdk`) that don't play nicely with Vite's native ESM-first approach. Without proper `optimizeDeps` configuration, you get runtime errors like `exports is not defined`, `require is not a function`, or mysterious null imports that only appear in production builds (not dev server).

**Why it happens:** Vite assumes pure ESM. matrix-js-sdk has evolved from a CommonJS past and has transitive dependencies that still use `require()`. Vite's dev server may polyfill these, but production builds (via Rollup) fail. The SDK also uses conditional exports that confuse some bundlers.

**Consequences:**
- App works in `vite dev` but crashes in production build
- Hours spent debugging "works on my machine" issues
- Emergency rollbacks after deployment
- Unclear error messages pointing to vendor code

**Prevention:**
```typescript
// vite.config.ts
export default defineConfig({
  optimizeDeps: {
    include: [
      'matrix-js-sdk',
      'matrix-js-sdk/lib/crypto/olmlib',
      'matrix-events-sdk',
    ],
    // Force pre-bundling to handle CJS dependencies
  },
  build: {
    commonjsOptions: {
      include: [/matrix-js-sdk/, /node_modules/],
    },
  },
  resolve: {
    alias: {
      // If using crypto (future): may need to alias Node built-ins
    },
  },
});
```

**Detection:**
- Test production builds frequently (`npm run build && npm run preview`)
- Watch for `exports is not defined` or `require is not a function` in browser console
- CI pipeline should test built artifacts, not just dev server

**Phase mapping:** Phase 0 (Setup) — configure before writing client code

---

### Pitfall 3: Sync Loop State Desynchronization on Network Flaps
**What goes wrong:** When network connectivity flaps (drops briefly, reconnects), the sync loop can enter a broken state where it thinks it's syncing but is actually stuck on a stale `since` token. New messages arrive on the server but never appear in the client. Users don't realize they're not seeing new activity until someone mentions a message they can't see.

**Why it happens:** The sync loop maintains a `since` token to track incremental sync progress. If a network error interrupts mid-sync, the client may cache a partial/invalid token. On reconnect, it resumes from the bad token, skipping messages. The SDK's retry logic doesn't always detect this — it gets 200 OK responses with empty timelines and assumes "no new data."

**Consequences:**
- Silent message loss (no error shown to user)
- Users miss critical messages (time-sensitive coordination fails)
- Debugging requires server log correlation (hard to reproduce)
- Trust erosion ("the chat is broken")

**Prevention:**
```typescript
// Monitor sync state transitions
matrixClient.on('sync', (state, prevState, data) => {
  if (state === 'ERROR' && data?.error) {
    // Network error — clear potentially corrupt sync state
    console.error('Sync error, will attempt full resync', data.error);
  }

  if (prevState === 'ERROR' && state === 'PREPARED') {
    // Recovered from error — consider forcing initial sync
    console.warn('Sync recovered, verifying timeline continuity');
  }

  // Log state changes for debugging
  console.log(`Sync: ${prevState} -> ${state}`);
});

// Implement heartbeat check: if no events received in 5+ minutes, suspect stuck sync
let lastEventTime = Date.now();
matrixClient.on('Room.timeline', () => {
  lastEventTime = Date.now();
});

setInterval(() => {
  if (Date.now() - lastEventTime > 5 * 60 * 1000) {
    console.warn('No events received in 5 minutes, possible sync stall');
    // Consider UI indicator or forced restart
  }
}, 60 * 1000);
```

**Detection:**
- User reports "I don't see the message [person] sent"
- Server logs show events sent but client never renders them
- Sync state stuck in `SYNCING` for extended periods
- Network tab shows successful sync requests but no timeline updates

**Phase mapping:** Phase 1 (Core Chat) — critical for reliability

---

### Pitfall 4: WebRTC Mesh Connectivity Fails Behind Symmetric NAT
**What goes wrong:** WebRTC peer-to-peer mesh works perfectly in local testing (same network, no NAT), but fails completely when users are behind symmetric NAT or restrictive firewalls. Peers exchange ICE candidates via Matrix signaling, but never establish connections. Voice room shows "connected" but no audio flows.

**Why it happens:** WebRTC ICE needs either direct peer-to-peer connectivity or a TURN relay server for NAT traversal. In a mesh (N peers all connected to each other), every peer pair must successfully traverse NAT. Symmetric NAT randomizes ports per connection, making hole-punching unreliable. Without a TURN server, connections silently fail. The project constraints explicitly exclude TURN ("assumes same-network peers"), which makes this a landmine for distributed users.

**Consequences:**
- Voice chat unusable for remote users (appears to work but doesn't)
- No error feedback (ICE failures are silent)
- Peer connections stuck in `checking` or `failed` state indefinitely
- Confusing UX: "Why can they hear each other but not me?"

**Prevention:**
```typescript
// Detect ICE connection failures and surface to user
peerConnection.oniceconnectionstatechange = () => {
  console.log('ICE state:', peerConnection.iceConnectionState);

  if (peerConnection.iceConnectionState === 'failed') {
    // Connection failed — likely NAT traversal issue
    showErrorToast('Voice connection failed. Check network/firewall settings.');
  }

  if (peerConnection.iceConnectionState === 'disconnected') {
    // Temporary disconnection — may recover
    showWarningIndicator('Voice connection unstable...');
  }
};

// Provide TURN server configuration (even if optional/future)
const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' }, // Public STUN
    // TURN server needed for production:
    // { urls: 'turn:turn.example.com:3478', username: '...', credential: '...' }
  ],
};

// Collect ICE candidates and log failures
peerConnection.onicecandidateerror = (event) => {
  console.error('ICE candidate error:', event.errorCode, event.errorText);
  // Surface to monitoring/debugging UI
};
```

**Detection:**
- `iceConnectionState` never reaches `connected` or `completed`
- Browser console shows "ICE failed" or "no candidate pairs"
- Voice works for some users but not others (correlates with network location)
- Network tab shows ICE candidates exchanged but no RTP traffic

**Phase mapping:** Phase 2 (Voice Chat) — critical blocker for distributed users

**Mitigation options:**
1. Document network requirements clearly ("same network only for MVP")
2. Add ICE state monitoring with user-facing error messages
3. Plan TURN server integration for post-MVP
4. Consider fallback to SFU architecture (requires server component)

---

### Pitfall 5: Matrix Thread Relations (`m.thread`) API Confusion
**What goes wrong:** Matrix threading uses a relation-based model (`m.relates_to` with `rel_type: 'm.thread'`) that's conceptually simple but operationally complex. Developers often misunderstand:
- Thread roots vs thread replies (root has no relation, replies point to root)
- `event.threadRootId` may be undefined for root events
- Edits/deletions of thread replies need special handling
- Thread reply counts require manual aggregation or SDK helpers that may not exist

This leads to bugs like: threads not showing replies, reply counts wrong, edited messages appearing twice, thread UI breaking on edge cases.

**Why it happens:** The Matrix spec evolved threading late (MSC3440) and implementation patterns are still stabilizing. Documentation is sparse. The SDK provides some helpers (`eventGetEffectiveRelation()`, `getThread()`) but they're not intuitive. Developers expect a clean parent-child model but get a flat event list with relation metadata.

**Consequences:**
- Forum channels show zero replies when replies exist
- Users can't navigate to thread roots
- Editing a thread reply creates a duplicate instead of updating
- Thread "last activity" timestamp wrong (shows creation not latest reply)

**Prevention:**
```typescript
// Correctly identify thread roots vs replies
function isThreadRoot(event: MatrixEvent): boolean {
  // Root has no m.thread relation
  const relation = event.getRelation();
  return relation?.rel_type !== 'm.thread';
}

function getThreadRoot(event: MatrixEvent): MatrixEvent | null {
  const relation = event.getRelation();
  if (relation?.rel_type === 'm.thread') {
    const rootId = relation.event_id;
    return matrixClient.getRoom(event.getRoomId())?.findEventById(rootId) || null;
  }
  return null; // This event is a root or unthreaded
}

// Aggregate thread replies correctly
function getThreadReplies(rootEvent: MatrixEvent): MatrixEvent[] {
  const room = matrixClient.getRoom(rootEvent.getRoomId());
  const allEvents = room?.getLiveTimeline().getEvents() || [];

  return allEvents.filter(event => {
    const relation = event.getRelation();
    return relation?.rel_type === 'm.thread' &&
           relation.event_id === rootEvent.getId();
  });
}

// Handle edits within threads
function getEditedContent(event: MatrixEvent): string {
  const replacementEvent = event.replacingEvent();
  if (replacementEvent) {
    return replacementEvent.getContent()['m.new_content']?.body || '';
  }
  return event.getContent().body || '';
}
```

**Detection:**
- Thread UI shows "0 replies" when replies visible in timeline
- Clicking thread root navigates to wrong message
- Editing thread reply creates duplicate message
- Dev console shows warnings about missing `threadRootId`

**Phase mapping:** Phase 2 (Forum Channels) — defer until threading feature needed

---

### Pitfall 6: CSS Animation Performance with Fullscreen Effects
**What goes wrong:** The cyberpunk aesthetic requires CRT effects (scanlines, glow, flicker). Implementing these naively with CSS animations causes:
- Constant repaints (60 FPS animation of fullscreen overlays)
- Main thread jank (UI freezes during typing)
- Battery drain on laptops
- Worse on Firefox than Chrome (rendering engine differences)

A scanline overlay animated with `background-position` or a flicker effect with `opacity` keyframes triggers full-layer repaints every frame. Combined with text glow (`text-shadow` or `filter: drop-shadow()`), this can drop frame rates below 30 FPS on mid-range hardware.

**Why it happens:** Developers underestimate CSS performance. "It's just CSS" seems lightweight, but fullscreen effects are expensive. Properties like `background-position`, `box-shadow`, `filter`, and `opacity` (on large layers) trigger compositing or paint operations. Browsers can't optimize what they don't know is coming.

**Consequences:**
- Sluggish typing (200ms+ input lag)
- Janky scrolling in message timeline
- High CPU usage even when idle
- Users disable effects (defeating the aesthetic goal)

**Prevention:**
```css
/* BAD: Animates expensive properties */
.scanlines {
  background: repeating-linear-gradient(
    to bottom,
    transparent 0px,
    rgba(0, 255, 65, 0.1) 1px,
    transparent 2px
  );
  animation: scanline-move 8s linear infinite; /* Triggers repaint every frame */
}
@keyframes scanline-move {
  from { background-position: 0 0; }
  to { background-position: 0 100%; }
}

/* GOOD: Use transform and will-change for GPU acceleration */
.scanlines {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: repeating-linear-gradient(
    to bottom,
    transparent 0px,
    rgba(0, 255, 65, 0.1) 1px,
    transparent 2px
  );
  pointer-events: none;
  will-change: transform; /* Hint to browser: composite this on GPU */
}

/* For glow effects, use separate layer with will-change */
.text-glow {
  text-shadow: 0 0 10px #00ff41;
  will-change: opacity; /* Only if animating opacity */
}

/* Use CSS containment to limit repaint scope */
.message-container {
  contain: layout style paint; /* Isolate from fullscreen effects */
}
```

**Additional strategies:**
- Static scanlines (no animation) — still looks retro
- Toggle for "performance mode" (disable effects)
- Use `requestAnimationFrame()` for JS-controlled animations (throttle to lower FPS)
- Test on lower-end hardware early

**Detection:**
- Chrome DevTools Performance tab shows constant "Paint" and "Composite Layers"
- Frame rate drops below 60 FPS when typing
- Task Manager shows high GPU usage while idle
- Users complain about lag

**Phase mapping:** Phase 3 (Aesthetic Polish) — optimize before adding effects

---

## Moderate Pitfalls

### Pitfall 7: Conduit-Specific Spec Compliance Gaps
**What goes wrong:** Conduit is a lightweight Matrix homeserver implementation with incomplete spec coverage. Features that work on Synapse (reference implementation) may fail silently or return unexpected responses on Conduit. Common gaps:
- Presence may not update reliably
- Read receipts (`m.read`) might not propagate
- Power level changes could have edge case bugs
- Admin/moderator APIs may be missing

**Prevention:**
- Test all features against the actual Conduit instance early
- Check Conduit's GitHub issues for known limitations
- Have fallback UI for missing features (e.g., "Presence unavailable")
- Don't assume spec compliance — validate empirically

**Phase mapping:** Phase 1 (Core Chat) — discover gaps early during integration

---

### Pitfall 8: State Management Desync with Zustand + Matrix Events
**What goes wrong:** Using Zustand for chat state (messages, rooms, typing indicators) while also relying on Matrix SDK's internal state creates dual sources of truth. Developers manually sync Matrix events into Zustand stores, but miss edge cases:
- Event ordering discrepancies (Zustand update before Matrix SDK processes)
- Duplicate updates (both Zustand and SDK trigger re-renders)
- Stale reads (component reads Zustand while SDK has newer data)

**Prevention:**
- Decide on single source of truth: either Zustand owns state (sync from Matrix) OR use SDK's built-in state (access via `MatrixClient` methods)
- Prefer SDK as source of truth for room/timeline data (it handles ordering, relations, edits)
- Use Zustand only for UI-specific state (selected room, sidebar collapsed, theme settings)

```typescript
// ANTI-PATTERN: Duplicating Matrix state in Zustand
const useChatStore = create((set) => ({
  messages: [],
  addMessage: (msg) => set((state) => ({ messages: [...state.messages, msg] })),
}));

// BETTER: Zustand for UI state, SDK for data
const useUIStore = create((set) => ({
  selectedRoomId: null,
  sidebarOpen: true,
  setSelectedRoom: (id) => set({ selectedRoomId: id }),
}));

// Read messages directly from SDK in components
const room = matrixClient.getRoom(selectedRoomId);
const messages = room?.getLiveTimeline().getEvents() || [];
```

**Phase mapping:** Phase 1 (Core Chat) — establish state patterns early

---

### Pitfall 9: Pagination Breaks Thread Timeline Integrity
**What goes wrong:** Loading older messages via `scrollback()` / `paginateEventTimeline()` can introduce messages into the timeline that weren't there before, invalidating indices used for rendering. If thread replies arrive out of order during pagination, the thread view can show replies before roots or miss connections entirely.

**Prevention:**
- Re-sort events after pagination completes
- Use stable keys (event IDs) not array indices for React keys
- Invalidate derived state (thread aggregations) when new events load

**Phase mapping:** Phase 1 (Core Chat) — handle during pagination implementation

---

### Pitfall 10: WebRTC Signaling Message Storms in Mesh Topology
**What goes wrong:** In a mesh with N peers, each peer sends ICE candidates to N-1 others. With trickling ICE (candidates arrive over time), this generates O(N²) signaling messages. For 8 peers, that's ~56 peer connections and potentially hundreds of ICE candidate messages flooding the Matrix room in seconds.

**Prevention:**
- Batch ICE candidates (collect for 100ms, send as array)
- Use `iceGatheringState === 'complete'` to send final batch
- Filter out redundant candidates (same IP/port/protocol)

**Phase mapping:** Phase 2 (Voice Chat) — optimize during WebRTC implementation

---

## Minor Pitfalls

### Pitfall 11: Markdown Rendering XSS Vectors
**What goes wrong:** Using `react-markdown` with default settings allows arbitrary HTML in messages. A malicious user (or compromised account) can inject `<script>` tags or event handlers.

**Prevention:**
```typescript
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

<ReactMarkdown rehypePlugins={[rehypeSanitize]}>
  {messageContent}
</ReactMarkdown>
```

**Phase mapping:** Phase 1 (Core Chat) — include from start

---

### Pitfall 12: Typing Indicators Spam with Frequent Updates
**What goes wrong:** Sending typing notifications on every keystroke creates unnecessary traffic. Matrix rate-limits typing events (usually 1 per 3-5 seconds), but excessive calls still waste bandwidth.

**Prevention:**
- Debounce typing notifications (send max once per 3 seconds)
- Stop sending when user pauses (clear after 5 seconds idle)

**Phase mapping:** Phase 1 (Core Chat) — part of typing indicator feature

---

### Pitfall 13: Message Editing Race Conditions
**What goes wrong:** If user edits a message while it's still sending (optimistic UI), the edit relation may reference an event ID that doesn't exist yet server-side.

**Prevention:**
- Disable edit UI for messages in "sending" state
- Wait for echo event (server confirms message sent) before allowing edits

**Phase mapping:** Phase 1 (Core Chat) — handle during edit implementation

---

### Pitfall 14: Power Level Checks Client-Side Only
**What goes wrong:** Checking power levels (`canUserSendMessage()`) client-side prevents UI clutter, but relying on it for security is wrong. A modified client can bypass checks.

**Prevention:**
- Client-side checks for UX only
- Server enforces all permissions (Conduit should handle this)
- Gracefully handle server rejections (403 errors)

**Phase mapping:** Phase 1 (Announcement Rooms) — establish pattern early

---

### Pitfall 15: Unread Counts Out of Sync with Read Receipts
**What goes wrong:** Calculating unread counts locally (counting events since last read receipt) can drift from server-calculated counts due to:
- Threaded messages (count thread replies separately?)
- Filtered events (don't count membership changes?)
- Edits/deletions (decrement count?)

**Prevention:**
- Use SDK's `getUnreadNotificationCount()` if available
- Define clear rules (only count `m.room.message` types, exclude edits)
- Reconcile with server count periodically

**Phase mapping:** Phase 1 (Core Chat) — refine during unread indicator implementation

---

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| **Phase 0: Project Setup** | Vite + matrix-js-sdk bundling issues (Pitfall 2) | Configure `optimizeDeps` immediately, test builds early |
| **Phase 1: Core Chat** | Event listener memory leaks (Pitfall 1) | Establish cleanup patterns in first components |
| **Phase 1: Core Chat** | Sync loop desynchronization (Pitfall 3) | Monitor sync state, log transitions, implement heartbeat |
| **Phase 1: Core Chat** | Zustand/SDK state conflicts (Pitfall 8) | Decide state ownership strategy before scaling complexity |
| **Phase 2: Forum Channels** | Thread relations confusion (Pitfall 5) | Study MSC3440, test edge cases (edits, deletions, pagination) |
| **Phase 2: Voice Chat** | WebRTC NAT traversal failures (Pitfall 4) | Surface connection state to users, document network requirements |
| **Phase 2: Voice Chat** | Signaling message storms (Pitfall 10) | Batch ICE candidates, throttle signaling |
| **Phase 3: Aesthetic** | CSS animation performance (Pitfall 6) | Use `will-change`, GPU-accelerated properties, test on low-end hardware |
| **Phase 3: Aesthetic** | CRT effect repaints (Pitfall 6) | Prefer static effects, add performance toggle |
| **All Phases** | Conduit spec compliance gaps (Pitfall 7) | Test against real server early and often |

---

## Research Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| **matrix-js-sdk pitfalls** | MEDIUM | Based on SDK documentation patterns and common React integration issues; would benefit from Context7 verification and current GitHub issues review |
| **Vite bundling issues** | MEDIUM | Known historical issues with matrix-js-sdk; specific version compatibility would require testing with current versions |
| **WebRTC mesh failures** | HIGH | Standard WebRTC NAT traversal challenges well-documented; mesh topology scaling issues are proven |
| **Sync loop edge cases** | MEDIUM | Based on Matrix protocol understanding; specific SDK behavior would benefit from codebase inspection |
| **Thread relations** | MEDIUM | MSC3440 is documented; SDK API surface would benefit from Context7 lookup |
| **CSS performance** | HIGH | Standard browser rendering optimization principles apply universally |
| **State management** | MEDIUM | React patterns well-understood; Matrix-specific issues based on common integration mistakes |
| **Conduit compatibility** | LOW | Requires empirical testing against actual Conduit instance; known issue lists would increase confidence |

---

## Sources

**Note:** Due to tool access limitations during research, this document is primarily based on:
- Training data knowledge of Matrix protocol (Client-Server API r0.6.1+)
- matrix-js-sdk documentation patterns and common integration issues
- WebRTC standards (RFC 8825, RFC 8826) and ICE/NAT traversal best practices
- React performance optimization principles
- Vite bundling behavior with mixed module formats

**Recommended verification steps:**
1. Review current matrix-js-sdk GitHub issues for Vite/ESM compatibility status
2. Test all pitfalls empirically against project's Conduit instance
3. Consult Matrix spec for thread relations (MSC3440) latest status
4. Profile CSS performance with actual CRT effect implementations
5. Validate WebRTC mesh behavior with 8+ peers behind various NAT configurations

**This document should be treated as a high-quality hypothesis requiring validation during implementation.** Each pitfall includes detection methods and prevention strategies to enable early discovery if these issues manifest.
