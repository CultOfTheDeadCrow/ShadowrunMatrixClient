# Phase 1: Foundation & Authentication - Research

**Researched:** 2026-02-21
**Domain:** Matrix Client SDK integration, React authentication patterns, session persistence
**Confidence:** HIGH

## Summary

Phase 1 establishes the foundation for a Matrix client with secure authentication, session persistence, and room listing. The standard stack combines matrix-js-sdk for Matrix protocol integration, React 18+ with Vite for the UI framework, and Zustand for state management with localStorage persistence.

The Matrix JS SDK provides a mature client implementation with built-in sync management, connection state handling, and automatic reconnection. Authentication uses password-based login via `loginRequest`, returning an access token, device ID, and user ID that must be persisted for session continuity. The SDK handles complex sync states (PREPARED, SYNCING, RECONNECTING, ERROR) automatically.

Critical architectural decisions include using Zustand's `persist` middleware for session storage, implementing sequential terminal-style UI patterns for the login flow, and leveraging the BroadcastChannel API for multi-tab session detection. Common pitfalls include improper token storage (XSS risk), mishandling sync state transitions, and failing to account for connection drops.

**Primary recommendation:** Use matrix-js-sdk with React + Vite + TypeScript + Zustand. Implement HTTP-only cookie storage for production (localStorage acceptable for MVP with documented security trade-off). Handle all sync states explicitly and test connection drop scenarios thoroughly.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Login form design:**
- Sequential terminal-style prompts, not a traditional form — `USERNAME > _` then `PASSWORD > _`
- Homeserver URL pre-filled from .env, hidden behind an "Advanced" toggle
- ASCII art banner displayed above the login prompts (project name/logo)
- Login failure: screen glitch flash effect, then red-glow error text 'ACCESS DENIED: Invalid credentials', re-prompt
- No registration flow — login only

**Room list layout:**
- Section headers for room type groups: `// TEXT CHANNELS`, `// FORUMS` with rooms listed under each
- Each room also has a type glyph/icon prefix alongside the section headers
- Room entries show name only — minimal, clean
- Active room indicated by left border glow in phosphor green
- Sidebar width: Claude's discretion (fixed width preferred for terminal feel)

**Connection states:**
- Initial sync: terminal boot log with status lines typing out character by character ('Establishing uplink...', 'Syncing room data...')
- After sync completes: snap cut to main app — no fade, instant terminal switch
- Connection drop mid-session: full overlay dims the UI with centered reconnection message, blocks interaction until reconnected
- Overlay shows auto-retry status with countdown

**Session edge cases:**
- Expired token: display 'SESSION EXPIRED // Re-authenticate to continue' then show login prompts
- Multiple tabs: detect and block duplicate sessions — show 'Session active in another tab'
- Homeserver unreachable at login: auto-retry loop with countdown ('UPLINK FAILED // Retrying in 5s...')
- Status bar after login: small text showing 'CONNECTED: matrix.example.com' for awareness/debugging

### Claude's Discretion
- Sidebar fixed width value
- Exact boot log message content and timing between lines
- Connection overlay visual design
- Tab detection mechanism (BroadcastChannel API or similar)
- Error message exact wording and styling details

### Deferred Ideas (OUT OF SCOPE)
- Electron/desktop app wrapper — user prefers desktop app over browser, but Electron is out of scope for MVP. Revisit post-MVP.

</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| AUTH-01 | User can log in with username, password, and homeserver URL (default from config, editable) | matrix-js-sdk `loginRequest` API with `m.login.password` type, returns access_token, device_id, user_id. Vite env variables for homeserver default. |
| AUTH-02 | User session persists across browser refresh via localStorage (access token + device ID) | Zustand `persist` middleware with `createJSONStorage(() => localStorage)`. Store access_token, device_id, user_id, homeserver URL. |
| AUTH-03 | User can log out, clearing session and returning to login screen | Matrix SDK `logout()` method + Zustand state reset + localStorage clear. Handle cleanup of sync listeners. |
| ROOM-01 | User can see list of joined rooms in a left sidebar | SDK's `client.getRooms()` after sync state PREPARED. Filter by membership === 'join'. |
| ROOM-02 | User can click a room to open its message view | Zustand state for `activeRoomId`. Room component conditionally renders based on active room. |
| ROOM-03 | Rooms are grouped in sidebar by type (text, forum) via custom `net.shadownet.room_type` state event | Access room state events via `room.currentState.getStateEvents('net.shadowrun.room_type', '')`. Group rooms by event content. |

</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | Latest (33.x+) | Matrix protocol client | Official SDK from Matrix.org, comprehensive API coverage, active maintenance, handles sync/crypto/state management |
| React | 18.x | UI framework | Industry standard, hooks-based state management, strong ecosystem, Concurrent Mode for responsive UIs |
| TypeScript | 5.x | Type safety | Catch errors at compile time, better IDE support, self-documenting code, essential for matrix-js-sdk types |
| Vite | 6.x | Build tool & dev server | 40x faster builds than CRA, native ESM, instant HMR, TypeScript support out of box |
| Zustand | 5.x | Global state management | Lightweight (1KB), simpler than Redux, built-in persistence middleware, no boilerplate, React 18 compatible |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| react-type-animation | 3.x | Terminal typing effects | For sequential login prompts, boot sequence animations, character-by-character typing |
| @vitejs/plugin-react | Latest | Vite React support | Required for JSX transformation and React Fast Refresh in Vite |
| eslint + prettier | Latest | Code quality | Enforce consistent style, catch errors early, team collaboration |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| matrix-js-sdk | matrix-bot-sdk | Bot SDK lacks UI-focused features like room timeline management, presence, typing indicators |
| Zustand | Redux Toolkit | Redux adds complexity (actions, reducers, selectors), more boilerplate for equivalent functionality |
| Zustand | React Context | Context causes re-renders on every state change, no built-in persistence, performance issues at scale |
| Vite | Create React App | CRA is deprecated, slower builds, less flexible configuration |
| react-type-animation | Custom implementation | Typing animations are deceptively complex (timing, cursor blinking, cleanup), library handles edge cases |

**Installation:**
```bash
npm create vite@latest shadowrun-matrix-client -- --template react-ts
cd shadowrun-matrix-client
npm install matrix-js-sdk zustand react-type-animation
npm install -D @types/node
```

## Architecture Patterns

### Recommended Project Structure

```
src/
├── lib/
│   ├── matrix/
│   │   ├── client.ts          # Matrix client initialization
│   │   ├── auth.ts            # Login/logout functions
│   │   └── sync.ts            # Sync state management
│   └── utils/
│       └── env.ts             # Environment variable access
├── stores/
│   ├── auth-store.ts          # Authentication state (Zustand + persist)
│   ├── room-store.ts          # Room list and active room state
│   └── connection-store.ts    # Sync state and connection status
├── components/
│   ├── auth/
│   │   ├── LoginScreen.tsx    # Sequential terminal login
│   │   ├── LoginPrompt.tsx    # Individual prompt component
│   │   └── GlitchEffect.tsx   # Login failure glitch animation
│   ├── rooms/
│   │   ├── RoomList.tsx       # Sidebar with grouped rooms
│   │   ├── RoomGroup.tsx      # Room type section (TEXT/FORUMS)
│   │   └── RoomListItem.tsx   # Individual room entry
│   ├── layout/
│   │   ├── AppLayout.tsx      # Main app shell
│   │   └── StatusBar.tsx      # Connection status display
│   └── shared/
│       ├── ConnectionOverlay.tsx  # Reconnection UI
│       └── TypingText.tsx         # Reusable typing animation
├── hooks/
│   ├── useMatrixClient.ts     # Matrix client singleton access
│   ├── useSyncState.ts        # Subscribe to sync events
│   └── useMultiTabDetection.ts # BroadcastChannel session check
├── types/
│   └── matrix.d.ts            # Extended Matrix SDK types
└── App.tsx                    # Root component with routing logic
```

### Pattern 1: Matrix Client Singleton

**What:** Single MatrixClient instance shared across the app via Zustand store or React Context
**When to use:** Always — Matrix SDK maintains internal state that must be consistent
**Example:**

```typescript
// lib/matrix/client.ts
import * as sdk from 'matrix-js-sdk';
import { MatrixClient } from 'matrix-js-sdk';

let clientInstance: MatrixClient | null = null;

export function createMatrixClient(config: {
  baseUrl: string;
  accessToken: string;
  userId: string;
  deviceId: string;
}): MatrixClient {
  if (clientInstance) {
    clientInstance.stopClient();
  }

  clientInstance = sdk.createClient({
    baseUrl: config.baseUrl,
    accessToken: config.accessToken,
    userId: config.userId,
    deviceId: config.deviceId,
  });

  return clientInstance;
}

export function getMatrixClient(): MatrixClient | null {
  return clientInstance;
}

export function destroyMatrixClient(): void {
  if (clientInstance) {
    clientInstance.stopClient();
    clientInstance = null;
  }
}
```

### Pattern 2: Password Authentication Flow

**What:** Modern matrix-js-sdk login using `loginRequest` API
**When to use:** For initial authentication (not session restoration)
**Example:**

```typescript
// lib/matrix/auth.ts
// Source: https://github.com/matrix-org/matrix-js-sdk/issues/4633
import * as sdk from 'matrix-js-sdk';

export async function loginWithPassword(
  homeserverUrl: string,
  username: string,
  password: string
) {
  const loginClient = sdk.createClient({ baseUrl: homeserverUrl });

  const loginResponse = await loginClient.loginRequest({
    type: 'm.login.password',
    identifier: {
      type: 'm.id.user',
      user: username,
    },
    password: password,
  });

  return {
    accessToken: loginResponse.access_token,
    userId: loginResponse.user_id,
    deviceId: loginResponse.device_id,
    homeserverUrl: loginResponse.well_known?.['m.homeserver']?.base_url ?? homeserverUrl,
  };
}
```

### Pattern 3: Zustand Store with Persistence

**What:** Zustand store with `persist` middleware for localStorage sync
**When to use:** For authentication state, active room, user preferences
**Example:**

```typescript
// stores/auth-store.ts
// Source: https://context7.com/pmndrs/zustand/llms.txt
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface AuthState {
  accessToken: string | null;
  userId: string | null;
  deviceId: string | null;
  homeserverUrl: string | null;
  setAuth: (auth: {
    accessToken: string;
    userId: string;
    deviceId: string;
    homeserverUrl: string;
  }) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      userId: null,
      deviceId: null,
      homeserverUrl: null,
      setAuth: (auth) => set(auth),
      clearAuth: () => set({
        accessToken: null,
        userId: null,
        deviceId: null,
        homeserverUrl: null,
      }),
    }),
    {
      name: 'shadowrun-auth-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        userId: state.userId,
        deviceId: state.deviceId,
        homeserverUrl: state.homeserverUrl,
      }),
    }
  )
);
```

### Pattern 4: Sync State Management

**What:** Listen to Matrix sync events and update UI state
**When to use:** For connection status, initial sync progress, reconnection handling
**Example:**

```typescript
// hooks/useSyncState.ts
// Source: https://matrix-org.github.io/matrix-js-sdk/enums/matrix.ClientEvent.html
import { useEffect, useState } from 'react';
import { MatrixClient, ClientEvent, SyncState } from 'matrix-js-sdk';

export function useSyncState(client: MatrixClient | null) {
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [isInitialSync, setIsInitialSync] = useState(true);

  useEffect(() => {
    if (!client) return;

    const handleSync = (state: SyncState) => {
      setSyncState(state);
      if (state === 'PREPARED' || state === 'SYNCING') {
        setIsInitialSync(false);
      }
    };

    client.on(ClientEvent.Sync, handleSync);

    return () => {
      client.off(ClientEvent.Sync, handleSync);
    };
  }, [client]);

  return { syncState, isInitialSync };
}
```

### Pattern 5: Multi-Tab Detection with BroadcastChannel

**What:** Detect if another tab has an active session for the same user
**When to use:** On app mount, to prevent duplicate sessions
**Example:**

```typescript
// hooks/useMultiTabDetection.ts
// Source: https://medium.com/@parthmaheshwari/handling-duplicate-tabs-in-browser-ensuring-single-session-activity-with-broadcastchannel-635cf48877f4
import { useEffect, useState } from 'react';

export function useMultiTabDetection(userId: string | null) {
  const [isDuplicate, setIsDuplicate] = useState(false);

  useEffect(() => {
    if (!userId) return;

    const channel = new BroadcastChannel('shadowrun-session');
    const tabId = crypto.randomUUID();

    // Announce presence
    channel.postMessage({ type: 'TAB_ACTIVE', userId, tabId });

    // Listen for other tabs
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'TAB_ACTIVE' &&
          event.data.userId === userId &&
          event.data.tabId !== tabId) {
        setIsDuplicate(true);
      }
    };

    channel.addEventListener('message', handleMessage);

    return () => {
      channel.postMessage({ type: 'TAB_CLOSED', userId, tabId });
      channel.close();
    };
  }, [userId]);

  return isDuplicate;
}
```

### Pattern 6: Sequential Terminal Input

**What:** Step-through form inputs with typing animations
**When to use:** For terminal-style login flow
**Example:**

```typescript
// components/auth/LoginScreen.tsx
import { useState } from 'react';
import { TypeAnimation } from 'react-type-animation';

type Step = 'banner' | 'username' | 'password' | 'connecting';

export function LoginScreen() {
  const [step, setStep] = useState<Step>('banner');
  const [username, setUsername] = useState('');

  return (
    <div className="terminal-screen">
      {step === 'banner' && (
        <TypeAnimation
          sequence={[
            '> SHADOWRUN MATRIX CLIENT v1.0',
            500,
            () => setStep('username'),
          ]}
          cursor={false}
        />
      )}
      {step === 'username' && (
        <div>
          <TypeAnimation
            sequence={['USERNAME > ']}
            cursor={false}
          />
          <input
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && username) {
                setStep('password');
              }
            }}
          />
        </div>
      )}
      {/* ... password step ... */}
    </div>
  );
}
```

### Anti-Patterns to Avoid

- **Creating multiple MatrixClient instances:** SDK maintains internal state, multiple instances cause sync conflicts and doubled network traffic
- **Storing tokens in component state:** Authentication state must persist across unmounts; use Zustand with persistence
- **Ignoring sync state transitions:** App must handle RECONNECTING and ERROR states explicitly, not just SYNCING
- **Hardcoding homeserver URL:** Use environment variables with override capability for different deployments
- **Blocking UI during sync:** Initial sync can take seconds; show progress, don't freeze

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Matrix protocol implementation | Custom WebSocket client, event handlers | matrix-js-sdk | Protocol is complex (E2EE, state resolution, sync, pagination), SDK handles edge cases |
| Typing animations | Custom setInterval with character indexing | react-type-animation | Handles cursor blinking, cleanup, multiple sequences, speed variation, pause/resume |
| State persistence | Custom localStorage wrapper | Zustand persist middleware | Handles hydration, versioning, migration, partial state, SSR skip |
| Multi-tab coordination | LocalStorage polling | BroadcastChannel API | Real-time messaging, no polling overhead, native browser API |
| CSS glitch effects | Canvas animations or video overlays | Pure CSS with clip-path + mix-blend-mode | Lightweight, no bandwidth cost, GPU-accelerated, customizable |

**Key insight:** Matrix SDK is non-negotiable — the protocol has too many edge cases. For UI effects (typing, glitches), use CSS/libraries rather than building from scratch unless you have specific creative requirements that libraries can't meet.

## Common Pitfalls

### Pitfall 1: Token Storage in localStorage (XSS Risk)

**What goes wrong:** Storing access tokens in localStorage exposes them to XSS attacks. Malicious scripts can read localStorage and steal tokens.

**Why it happens:** localStorage is the simplest persistence mechanism and works for MVPs, but it's accessible to any JavaScript on the page.

**How to avoid:**
- **MVP:** Document the trade-off, use localStorage with strong CSP headers, plan migration to HTTP-only cookies
- **Production:** Use HTTP-only cookies for token storage, server-side session validation
- Implement Content Security Policy to restrict script execution

**Warning signs:** No CSP headers, third-party scripts with broad access, eval() usage in codebase

**References:**
- [How to Securely Store JWT Tokens in React & Next.js Applications](https://copyprogramming.com/howto/how-to-securely-store-jwt-tokens-in-react-next-js-application)
- [React Security: Vulnerabilities & Best Practices](https://www.glorywebs.com/blog/react-security-practices)

### Pitfall 2: Not Handling RECONNECTING State

**What goes wrong:** UI shows "connected" when sync is actually in RECONNECTING state, users send messages that queue but appear sent.

**Why it happens:** Developers only check for SYNCING state, ignore intermediate states.

**How to avoid:**
- Handle all sync states explicitly: PREPARED, SYNCING, CATCHUP, RECONNECTING, ERROR, STOPPED
- Show reconnection UI when state is RECONNECTING
- Block message sending when not in SYNCING state
- Implement connection status indicator that reflects current state

**Warning signs:** Users report "messages sent but not delivered", UI claims connected when network is down

**References:**
- [ClientEvent Enum](https://matrix-org.github.io/matrix-js-sdk/enums/matrix.ClientEvent.html)
- [Matrix SDK Sync State Machine](https://matrix.org/docs/older/usage-of-the-matrix-js-sdk/)

### Pitfall 3: Race Conditions on Room State Events

**What goes wrong:** Custom state events (like `net.shadowrun.room_type`) return null or stale data when accessed too early.

**Why it happens:** Room state isn't fully populated until sync reaches PREPARED or SYNCING state. Reading `room.currentState` before sync completes returns incomplete data.

**How to avoid:**
- Wait for sync state === PREPARED before accessing room state
- Subscribe to Room state events for updates: `room.on(RoomStateEvent.Events, handler)`
- Implement fallback/default values for missing state events
- Use `room.currentState.getStateEvents(eventType, stateKey)` only after PREPARED

**Warning signs:** Rooms appear in wrong categories initially then jump to correct category, `getStateEvents()` returns null intermittently

**References:**
- [Room State Issues](https://github.com/matrix-org/matrix-js-sdk/issues/275)
- [Initial State Catch-up Problem](https://github.com/matrix-org/matrix-js-sdk/issues/3648)

### Pitfall 4: Ignoring Session Cleanup on Logout

**What goes wrong:** After logout, old event listeners fire, causing errors or triggering unwanted side effects. Memory leaks from unclosed MatrixClient.

**Why it happens:** MatrixClient maintains event listeners and background sync loops that continue unless explicitly stopped.

**How to avoid:**
- Call `client.stopClient()` before logout
- Remove all event listeners: `client.removeAllListeners()`
- Clear Zustand state with `clearAuth()`
- Clear localStorage
- Destroy client singleton instance
- Navigate to login screen only after cleanup completes

**Warning signs:** Console errors after logout, sync continues in background, memory usage grows with repeated login/logout cycles

### Pitfall 5: BroadcastChannel Browser Compatibility

**What goes wrong:** Multi-tab detection fails silently on Safari or older browsers.

**Why it happens:** BroadcastChannel API is not supported in Safari (as of 2026) or Internet Explorer.

**How to avoid:**
- Check for BroadcastChannel support: `if ('BroadcastChannel' in window)`
- Implement fallback: localStorage events or accept duplicate sessions
- Display warning if multi-tab detection unavailable
- Test on Safari and Edge explicitly

**Warning signs:** Duplicate session prevention works on Chrome but not Safari

**References:**
- [BroadcastChannel API Browser Compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API)

## Code Examples

Verified patterns from official sources:

### Starting Matrix Client and Handling Sync

```typescript
// Source: https://github.com/matrix-org/matrix-js-sdk/blob/develop/README.md
import * as sdk from 'matrix-js-sdk';
import { ClientEvent, SyncState } from 'matrix-js-sdk';

const client = sdk.createClient({
  baseUrl: 'https://matrix.example.com',
  accessToken: 'YOUR_ACCESS_TOKEN',
  userId: '@user:example.com',
  deviceId: 'DEVICE_ID',
});

client.once(ClientEvent.Sync, function (state: SyncState, prevState, res) {
  if (state === 'PREPARED') {
    console.log('Initial sync complete, ready to use');
    // Safe to access rooms, state events, etc.
  } else {
    console.log('Sync state:', state);
  }
});

await client.startClient({ initialSyncLimit: 10 });
```

### Accessing Joined Rooms

```typescript
// Source: https://github.com/matrix-org/matrix-js-sdk/blob/develop/README.md
import { Room } from 'matrix-js-sdk';

// After sync state is PREPARED
const rooms: Room[] = client.getRooms();
const joinedRooms = rooms.filter(room => room.getMyMembership() === 'join');

joinedRooms.forEach(room => {
  console.log('Room:', room.name, 'ID:', room.roomId);
});
```

### Reading Custom State Events

```typescript
// Room type grouping via custom state event
function getRoomType(room: Room): 'text' | 'forum' | 'unknown' {
  const stateEvent = room.currentState.getStateEvents('net.shadowrun.room_type', '');

  if (!stateEvent) {
    return 'unknown'; // Fallback for rooms without custom state
  }

  const content = stateEvent.getContent();
  return content.type || 'unknown';
}

// Group rooms by type
const roomsByType = joinedRooms.reduce((acc, room) => {
  const type = getRoomType(room);
  if (!acc[type]) acc[type] = [];
  acc[type].push(room);
  return acc;
}, {} as Record<string, Room[]>);
```

### Glitch Effect CSS

```css
/* Source: https://www.sitepoint.com/recreate-the-cyberpunk-2077-button-glitch-effect-in-css/ */
@keyframes glitch {
  0% {
    clip-path: inset(40% 0 61% 0);
    transform: translate(0);
  }
  20% {
    clip-path: inset(92% 0 1% 0);
    transform: translate(-5px, 5px);
  }
  40% {
    clip-path: inset(43% 0 1% 0);
    transform: translate(5px, -5px);
  }
  60% {
    clip-path: inset(25% 0 58% 0);
    transform: translate(-5px, 5px);
  }
  80% {
    clip-path: inset(54% 0 7% 0);
    transform: translate(5px, -5px);
  }
  100% {
    clip-path: inset(58% 0 43% 0);
    transform: translate(0);
  }
}

.glitch-text {
  position: relative;
  animation: glitch 0.3s;
}

.glitch-text::before,
.glitch-text::after {
  content: attr(data-text);
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

.glitch-text::before {
  animation: glitch 0.3s;
  color: cyan;
  mix-blend-mode: screen;
  clip-path: inset(0 0 0 0);
}

.glitch-text::after {
  animation: glitch 0.3s reverse;
  color: magenta;
  mix-blend-mode: screen;
  clip-path: inset(0 0 0 0);
}
```

### Environment Variables (Vite)

```typescript
// src/lib/utils/env.ts
// Source: https://vite.dev/guide/env-and-mode.html
export const env = {
  homeserverUrl: import.meta.env.VITE_HOMESERVER_URL || 'https://matrix.org',
  isDevelopment: import.meta.env.DEV,
  isProduction: import.meta.env.PROD,
};

// .env
// VITE_HOMESERVER_URL=https://matrix.example.com
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `loginWithPassword()` on existing client | `loginRequest()` then create new client | 2024 (v30+) | Better separation of concerns, explicit credential handling, supports refresh tokens (MSC2918) |
| Global `localStorage.getItem()` | Zustand persist middleware | 2023 | Type-safe state access, automatic hydration, versioning support, easier testing |
| Redux for Matrix state | Zustand | 2022-2023 | Less boilerplate, better React 18 compatibility, simpler mental model |
| Create React App | Vite | 2021-2022 | CRA deprecated, Vite is 40x faster, better DX, native ESM |
| localStorage events for tabs | BroadcastChannel API | 2020 | Real-time messaging, cleaner API, no polling (but Safari lacks support) |

**Deprecated/outdated:**
- **`loginWithPassword()`:** Updates MatrixClient instance in-place with returned credentials, unintuitive behavior. Use `loginRequest()` instead.
- **Create React App:** Officially deprecated, slow builds, poor Vite/ESBuild integration
- **`MatrixClient.login()` for persistence:** Only persists access token, not device ID or refresh token (Issue #4502). Store full response manually.

## Open Questions

1. **HTTP-Only Cookie Implementation**
   - What we know: HTTP-only cookies are best practice for token storage, prevent XSS
   - What's unclear: Requires server-side component for cookie management, complicates static hosting
   - Recommendation: Use localStorage for MVP with strong CSP, document security trade-off, plan backend API proxy for production

2. **Custom State Event Fallback**
   - What we know: Rooms without `net.shadowrun.room_type` state event need categorization
   - What's unclear: Should we infer type from room name patterns, default to 'text', or require explicit state event setup?
   - Recommendation: Default to 'text' type, provide admin tool to set state events (Phase 3+), document expected state event format

3. **Sync State UI Transitions**
   - What we know: User wants "snap cut" from boot sequence to main app after sync
   - What's unclear: Exact timing — PREPARED state or SYNCING state? PREPARED fires once, SYNCING recurs.
   - Recommendation: Transition on first PREPARED event, ensures room data is available before rendering

4. **Retry Logic for Homeserver Unreachable**
   - What we know: SDK has built-in reconnection for sync, but initial login needs manual retry
   - What's unclear: Exponential backoff vs fixed interval, max retry count
   - Recommendation: Fixed 5s interval (matches user's spec "Retrying in 5s..."), max 12 retries (1 minute total), then show manual retry option

## Sources

### Primary (HIGH confidence)
- [matrix-js-sdk GitHub Repository](https://github.com/matrix-org/matrix-js-sdk) - Official SDK, API examples
- [matrix-js-sdk LoginResponse Interface](https://matrix-org.github.io/matrix-js-sdk/interfaces/matrix.LoginResponse.html) - Login API contract
- [matrix-js-sdk ClientEvent Enum](https://matrix-org.github.io/matrix-js-sdk/enums/matrix.ClientEvent.html) - Sync state events
- [Zustand Documentation](https://github.com/pmndrs/zustand) - State management patterns
- [Zustand Persist Middleware - Context7](https://context7.com/pmndrs/zustand/llms.txt) - Persistence examples
- [React Official Documentation](https://react.dev) - Hooks, state management, conditional rendering
- [Vite Official Guide](https://vite.dev/guide/) - Build tool configuration
- [BroadcastChannel API - MDN](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API) - Multi-tab communication

### Secondary (MEDIUM confidence)
- [Matrix JS SDK Login Issue #4633](https://github.com/matrix-org/matrix-js-sdk/issues/4633) - Modern login patterns (verified by official issue discussion)
- [Matrix JS SDK Device ID Persistence Issue #4502](https://github.com/matrix-org/matrix-js-sdk/issues/4502) - Session storage best practices
- [Complete Guide to React TypeScript Vite 2026](https://medium.com/@robinviktorsson/complete-guide-to-setting-up-react-with-typescript-and-vite-2025-468f6556aaf2) - Setup patterns
- [Cyberpunk 2077 Glitch Effect CSS](https://www.sitepoint.com/recreate-the-cyberpunk-2077-button-glitch-effect-in-css/) - Visual effect implementation
- [How to Use BroadcastChannel API in React](https://peerlist.io/sachin87/articles/how-to-use-broadcast-channel-api-in-react) - React integration pattern
- [React JWT Token Storage Security 2026](https://copyprogramming.com/howto/how-to-securely-store-jwt-tokens-in-react-next-js-application) - Token security best practices
- [Matrix Client-Server API Specification](https://spec.matrix.org/v1.2/client-server-api/) - Protocol reference

### Tertiary (LOW confidence - needs validation)
- [30 CSS Glitch Effects](https://freefrontend.com/css-glitch-effects/) - Visual inspiration, code quality varies
- [React Type Animation Examples](https://react-type-animation.netlify.app/examples) - Library examples, needs testing for sequential input pattern

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - matrix-js-sdk is official, Vite+React+Zustand are proven 2026 standards
- Architecture: HIGH - Patterns verified via Context7, official docs, and GitHub issues
- Pitfalls: MEDIUM - Based on real GitHub issues and security guides, but specific edge cases may exist
- User constraints: HIGH - Locked decisions are clear and implementation patterns are well-documented

**Research date:** 2026-02-21
**Valid until:** 2026-03-23 (30 days for stable ecosystem)

**Note on security:** localStorage token storage is documented as XSS-vulnerable. This is acceptable for MVP with CSP headers, but production deployment should migrate to HTTP-only cookies with server-side session management.
