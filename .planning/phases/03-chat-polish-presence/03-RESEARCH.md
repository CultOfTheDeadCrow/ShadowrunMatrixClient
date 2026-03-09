# Phase 3: Chat Polish & Presence - Research

**Researched:** 2026-02-21
**Domain:** Matrix presence system, member list UI, glow effects
**Confidence:** HIGH

## Summary

Phase 3 adds presence awareness and member visibility to the chat experience. Users can see who's in a room, track online/offline/busy/unavailable status via phosphor-style glow effects, and set their own presence state. The Matrix presence API provides the foundation through User objects and presence events, while the UI layer requires a togglable member panel, CSS glow animations, and presence state mapping.

The matrix-js-sdk User class exposes presence state, last activity tracking, and presence events that can be listened to for real-time updates. Room member lists are accessible via Room.getJoinedMembers() with power level data available through state events. CSS text-shadow layering creates authentic phosphor glow effects, and React state + CSS transitions enable smooth fade animations between presence states.

**Primary recommendation:** Use matrix-js-sdk's User.presence and User.presenceEvent along with RoomStateEvent.Members listener for real-time presence tracking. Implement member panel as a slide-in sidebar with CSS transforms. Map Matrix's 4 presence states to 4 glow colors using layered text-shadow. Store panel visibility state in Zustand alongside existing stores.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Member list panel:**
- Right sidebar panel that slides in from the right side of the chat area
- Toggle button in the chat header bar — click to show/hide
- Members grouped by status with section headers matching room list style (`// ONLINE`, `// BUSY`, `// UNAVAILABLE`, `// OFFLINE`)
- Each member entry shows: display name + presence glow + role label (admin, mod) where applicable

**Presence indicators:**
- Glow effect on member names — not colored dots or text labels
- Multi-color glow scheme:
  - Online: bright green glow
  - Busy/DND: red glow
  - Unavailable: amber glow
  - Offline: no glow (dim text)
- Four distinct presence states mapped from Matrix presence events
- Smooth fade transition (~0.5s) between glow states when presence changes

**Setting own status:**
- Dropdown menu to select from: Online, Busy, Unavailable (no custom text messages)
- User's own name shows their glow state in the member list and status bar — reflected back to them
- No custom status text — just presence state selection for MVP

**Presence in context:**
- Typing indicator stays plain dim green — no presence color on typing text
- Room list sidebar shows online member count next to each room name (e.g., "3 online")
- When a user goes offline while you're chatting: subtle system message in chat like "runner disconnected" in terminal style

### Claude's Discretion

- Exact location of presence status setter (status bar vs sidebar footer)
- Whether sender names in chat timeline show live presence glow
- Member list panel width
- System message styling for connect/disconnect events
- Dropdown menu visual design

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope

</user_constraints>

<phase_requirements>
## Phase Requirements

This phase addresses the following requirements from REQUIREMENTS.md:

| ID | Description | Research Support |
|----|-------------|-----------------|
| ROOM-04 | User can toggle a member list panel showing room members with display names | Room.getJoinedMembers() API + CSS slide-in panel pattern with state toggle |
| PRES-01 | User can see online/offline/unavailable status of room members in member list | User.presence property + User.presenceEvent + CSS glow effects mapped to presence states |
| PRES-02 | User can set their own presence status via Matrix presence API | MatrixClient.setSyncPresence() method + UI dropdown/selector component |

</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | 41.0.0-rc.0 | Presence API access | Already in use; provides User.presence, presenceEvent listeners, and MatrixClient.setSyncPresence() |
| React | 19.2.4 | UI components | Already in use; standard for component-based UI |
| Zustand | 5.0.11 | State management | Already in use; lightweight state for panel visibility and presence data |
| CSS (native) | - | Animations/glow effects | Already in use; sufficient for text-shadow glow and transitions without libraries |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| date-fns | 4.1.0 | Timestamp formatting | Already in use; can format "last seen" times if needed |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| CSS transitions | Framer Motion / React Spring | Animation libraries add weight (~20-50KB). CSS transitions are sufficient for simple opacity/text-shadow fades |
| Native dropdown | react-select | Custom dropdown maintains terminal aesthetic control; react-select is ~75KB for basic presence selection |
| Inline presence state | Dedicated presence store | Could centralize all presence in one store, but adds overhead when User objects already track presence |

**Installation:**
No new packages required. All features implementable with existing dependencies.

## Architecture Patterns

### Recommended Project Structure

```
src/
├── components/
│   ├── chat/
│   │   ├── ChatView.tsx           # Add member panel toggle button
│   │   └── MemberPanel.tsx        # NEW: Slide-in member list
│   ├── presence/
│   │   ├── PresenceGlow.tsx       # NEW: Wrapper for presence-aware text glow
│   │   ├── PresenceSelector.tsx   # NEW: Dropdown to set own presence
│   │   └── SystemMessage.tsx      # NEW: Connect/disconnect messages
│   └── ...
├── stores/
│   ├── presence-store.ts          # NEW: Panel visibility + presence tracking
│   └── ...
├── lib/
│   └── matrix/
│       └── presence.ts            # NEW: Presence API helpers
├── styles/
│   ├── presence.css               # NEW: Glow effects + member panel
│   └── ...
└── types/
    └── presence.ts                # NEW: Presence state types
```

### Pattern 1: Presence State Mapping

**What:** Map Matrix's presence states to UI glow colors

**When to use:** Whenever displaying a user's presence status

**Example:**
```typescript
// Source: User requirements + Matrix spec (https://spec.matrix.org/latest/client-server-api/)
type MatrixPresence = 'online' | 'offline' | 'unavailable' | 'busy'
type PresenceGlowClass = 'glow-online' | 'glow-busy' | 'glow-unavailable' | 'glow-offline'

function getPresenceGlowClass(presence: MatrixPresence): PresenceGlowClass {
  switch (presence) {
    case 'online': return 'glow-online'
    case 'busy': return 'glow-busy'
    case 'unavailable': return 'glow-unavailable'
    case 'offline':
    default: return 'glow-offline'
  }
}
```

**CSS Implementation:**
```css
/* Layered text-shadow for phosphor-style glow */
.glow-online {
  color: #00ff41;
  text-shadow:
    0 0 5px rgba(0, 255, 65, 0.8),
    0 0 10px rgba(0, 255, 65, 0.6),
    0 0 15px rgba(0, 255, 65, 0.4);
  transition: text-shadow 0.5s ease, color 0.5s ease;
}

.glow-busy {
  color: #ff4444;
  text-shadow:
    0 0 5px rgba(255, 68, 68, 0.8),
    0 0 10px rgba(255, 68, 68, 0.6),
    0 0 15px rgba(255, 68, 68, 0.4);
  transition: text-shadow 0.5s ease, color 0.5s ease;
}

.glow-unavailable {
  color: #ffaa00;
  text-shadow:
    0 0 5px rgba(255, 170, 0, 0.8),
    0 0 10px rgba(255, 170, 0, 0.6),
    0 0 15px rgba(255, 170, 0, 0.4);
  transition: text-shadow 0.5s ease, color 0.5s ease;
}

.glow-offline {
  color: #00ff41;
  opacity: 0.3;
  text-shadow: none;
  transition: opacity 0.5s ease;
}
```

### Pattern 2: Real-Time Presence Tracking

**What:** Listen for presence updates and sync with UI

**When to use:** In member panel and anywhere presence needs to be displayed

**Example:**
```typescript
// Source: https://matrix-org.github.io/matrix-js-sdk/classes/matrix.User.html
import { useEffect, useState } from 'react'
import { User, UserEvent } from 'matrix-js-sdk'

function useUserPresence(user: User | null) {
  const [presence, setPresence] = useState<string>(user?.presence || 'offline')

  useEffect(() => {
    if (!user) return

    const handlePresenceChange = () => {
      setPresence(user.presence)
    }

    // User emits UserEvent.Presence when presence changes
    user.on(UserEvent.Presence, handlePresenceChange)

    // Initialize with current state
    setPresence(user.presence)

    return () => {
      user.off(UserEvent.Presence, handlePresenceChange)
    }
  }, [user])

  return presence
}
```

### Pattern 3: Member List with Presence Grouping

**What:** Group members by presence state with section headers

**When to use:** In the member panel component

**Example:**
```typescript
// Source: Existing RoomGroup pattern + https://matrix-org.github.io/matrix-js-sdk/classes/matrix.Room.html
import { Room, RoomMember } from 'matrix-js-sdk'

interface MemberWithPresence {
  member: RoomMember
  user: User | null
  presence: string
}

function groupMembersByPresence(room: Room, client: MatrixClient): Record<string, MemberWithPresence[]> {
  const members = room.getJoinedMembers()
  const groups: Record<string, MemberWithPresence[]> = {
    online: [],
    busy: [],
    unavailable: [],
    offline: []
  }

  members.forEach(member => {
    const user = client.getUser(member.userId)
    const presence = user?.presence || 'offline'
    const memberData = { member, user, presence }

    if (groups[presence]) {
      groups[presence].push(memberData)
    } else {
      groups.offline.push(memberData)
    }
  })

  return groups
}
```

### Pattern 4: Slide-In Panel with Toggle

**What:** CSS-based slide animation for member panel

**When to use:** Member panel visibility toggle

**Example:**
```typescript
// Component
function MemberPanel({ roomId, isVisible }: { roomId: string, isVisible: boolean }) {
  return (
    <aside className={`member-panel ${isVisible ? 'member-panel--visible' : ''}`}>
      {/* Member list content */}
    </aside>
  )
}
```

```css
/* Source: CSS transitions best practices (https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Transitions/Using) */
.member-panel {
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  width: 240px;
  background: #0d0d0d;
  border-left: 1px solid #1a1a1a;
  transform: translateX(100%);
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  z-index: 10;
}

.member-panel--visible {
  transform: translateX(0);
}
```

### Pattern 5: Setting Own Presence

**What:** Call matrix-js-sdk API to set user's presence state

**When to use:** Presence selector dropdown onChange

**Example:**
```typescript
// Source: matrix-js-sdk MatrixClient API
import { MatrixClient, SetPresence } from 'matrix-js-sdk'

async function setUserPresence(client: MatrixClient, presence: 'online' | 'offline' | 'unavailable') {
  try {
    // Note: matrix-js-sdk uses SetPresence enum with capitalized values
    const presenceMap: Record<string, SetPresence> = {
      online: 'online' as SetPresence,
      offline: 'offline' as SetPresence,
      unavailable: 'unavailable' as SetPresence
    }

    await client.setSyncPresence(presenceMap[presence])
  } catch (error) {
    console.error('Failed to set presence:', error)
  }
}
```

### Anti-Patterns to Avoid

- **Polling for presence updates:** Don't setInterval to check User.presence. Use event listeners (UserEvent.Presence) instead to avoid unnecessary CPU usage.
- **Storing presence in separate state when User object exists:** The User object IS the source of truth. Derive presence from it rather than duplicating in Zustand unless caching for offline/performance needs.
- **Applying presence glow to all text:** Glow should be targeted to member names only. Overuse creates visual noise and loses the "active user" signal.
- **Instant color transitions:** Presence changes should fade smoothly (~0.5s) to feel organic, not jarring. Use CSS transitions on text-shadow and color.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Presence state management | Custom presence tracking/storage | matrix-js-sdk User objects + events | SDK handles sync, state coalescing across devices, and race conditions |
| Member power level detection | Manual m.room.power_levels parsing | RoomMember.powerLevel property | SDK parses complex power level logic, handles defaults, and tracks updates |
| CSS animations | JavaScript-based fade loops | CSS transitions | Browser-optimized, smoother, less CPU, works with GPU acceleration |
| Glow effect rendering | Canvas-based glow | Layered text-shadow CSS | CSS is faster, accessible, and integrates with existing terminal aesthetic |

**Key insight:** Matrix presence has subtle complexity (device coalescing, last-active timestamp tracking, busy state priority) that the SDK handles correctly. Custom presence logic risks race conditions and stale data.

## Common Pitfalls

### Pitfall 1: Presence Not Enabled on Homeserver

**What goes wrong:** User.presence always returns "offline" or undefined even when users are active

**Why it happens:** Some Matrix homeservers (including older Conduit versions) disable presence by default for performance reasons. The matrix-js-sdk will report presence as offline if the server doesn't send presence events.

**How to avoid:**
1. Verify presence is enabled on your Conduit instance (check `presence.enabled` in config)
2. Fallback UI: if all users show offline, display "Presence unavailable" message instead of misleading status
3. Test with known-active users to verify presence events are flowing

**Warning signs:** All members show offline despite being in chat, no UserEvent.Presence events firing

### Pitfall 2: Stale Presence After Member List Loads

**What goes wrong:** Member list shows stale presence (e.g., users who went offline hours ago still show online) until a presence event arrives

**Why it happens:** User.presence reflects the last known state. If the user hasn't changed presence since the client started, the initial value might be stale (especially with lazy-loaded members).

**How to avoid:**
1. Check User.lastActiveAgo and User.currentlyActive for recency hints
2. Consider "stale" threshold: if lastActiveAgo > 5 minutes and presence is "online", show as "unavailable"
3. Call `room.loadMembersIfNeeded()` to ensure member/presence data is loaded

**Warning signs:** Presence doesn't update for several seconds after opening member panel

### Pitfall 3: Presence Glow Transition Stutter

**What goes wrong:** Text-shadow transitions look choppy or flicker when presence changes

**Why it happens:** Re-rendering the component during transition, or transitioning too many properties (e.g., all shadow layers individually)

**How to avoid:**
1. Apply transition to the complete `text-shadow` property, not individual layers
2. Use `will-change: text-shadow` sparingly (only during active transitions) to hint GPU rendering
3. Keep glow effect on stable wrapper element that doesn't re-mount

**Warning signs:** Glow appears to "snap" between states, or performance issues when many members change presence

### Pitfall 4: Missing Presence Events for Self

**What goes wrong:** User sets their own presence but doesn't see the change reflected in their UI

**Why it happens:** Some clients don't emit UserEvent.Presence for the local user's own presence changes, only for other users

**How to avoid:**
1. After calling `setSyncPresence()`, optimistically update UI state
2. Listen for your own User object's events to catch server confirmation
3. Provide immediate visual feedback (e.g., dropdown closes, presence glow updates) before waiting for event

**Warning signs:** Presence selector doesn't update after selection, user's own glow doesn't change

### Pitfall 5: Power Level Access Before Members Load

**What goes wrong:** `member.powerLevel` is undefined or 0 for all users even though some are admins

**Why it happens:** Power levels come from state events that might not be loaded yet, especially with lazy-loading enabled

**How to avoid:**
1. Use `room.getLiveTimeline().getState(EventTimeline.FORWARDS).getStateEvents('m.room.power_levels', '')` to access power level event directly
2. Parse the `users` object in the power level content to get user-specific levels
3. Fallback to default level (0) when user not listed
4. Don't render member roles until state is loaded

**Warning signs:** No admin/mod labels appear, or all members show as equal power

### Pitfall 6: Panel Blocks Chat Interaction on Mobile/Small Screens

**What goes wrong:** Member panel overlays the entire chat area, making it unusable when visible

**Why it happens:** Absolute positioning with 100% height covers content behind it

**How to avoid:**
1. For desktop-only app (per constraints), this is low risk, but still add explicit z-index management
2. Make panel dismissible by clicking outside (overlay click handler)
3. Consider max-width constraints if viewport is narrow
4. Position: absolute with right: 0 ensures it overlays from right, not blocking left sidebar

**Warning signs:** Users can't scroll chat or click composer when panel is open

## Code Examples

Verified patterns from official sources and existing codebase:

### Getting Room Members with Presence

```typescript
// Source: https://matrix-org.github.io/matrix-js-sdk/classes/matrix.Room.html
import { Room, MatrixClient, RoomMember } from 'matrix-js-sdk'

function getRoomMembersWithPresence(room: Room, client: MatrixClient) {
  const members = room.getJoinedMembers()

  return members.map(member => {
    const user = client.getUser(member.userId)
    return {
      userId: member.userId,
      displayName: member.name,
      presence: user?.presence || 'offline',
      lastActiveAgo: user?.lastActiveAgo,
      currentlyActive: user?.currentlyActive,
      powerLevel: member.powerLevel
    }
  })
}
```

### Listening for Presence Changes

```typescript
// Source: https://matrix-org.github.io/matrix-js-sdk/classes/matrix.User.html
import { useEffect, useState } from 'react'
import { MatrixClient, UserEvent } from 'matrix-js-sdk'

function useMemberPresence(client: MatrixClient | null, userId: string) {
  const [presence, setPresence] = useState<string>('offline')

  useEffect(() => {
    if (!client) return

    const user = client.getUser(userId)
    if (!user) return

    const updatePresence = () => {
      setPresence(user.presence || 'offline')
    }

    user.on(UserEvent.Presence, updatePresence)
    updatePresence() // Initialize

    return () => {
      user.off(UserEvent.Presence, updatePresence)
    }
  }, [client, userId])

  return presence
}
```

### Setting User Presence

```typescript
// Source: Matrix Client API docs
import { MatrixClient } from 'matrix-js-sdk'

async function updatePresence(
  client: MatrixClient,
  presence: 'online' | 'offline' | 'unavailable'
) {
  try {
    await client.setSyncPresence(presence)
    console.log(`Presence set to ${presence}`)
  } catch (error) {
    console.error('Failed to set presence:', error)
    throw error
  }
}
```

### Presence Glow Component

```typescript
// Source: Project architecture + CSS best practices
import { ReactNode } from 'react'

interface PresenceGlowProps {
  presence: string
  children: ReactNode
  className?: string
}

export function PresenceGlow({ presence, children, className = '' }: PresenceGlowProps) {
  const glowClass = getPresenceGlowClass(presence)

  return (
    <span className={`presence-glow ${glowClass} ${className}`}>
      {children}
    </span>
  )
}

function getPresenceGlowClass(presence: string): string {
  switch (presence) {
    case 'online': return 'glow-online'
    case 'busy': return 'glow-busy'
    case 'unavailable': return 'glow-unavailable'
    case 'offline':
    default: return 'glow-offline'
  }
}
```

### Member List Panel (Slide-in)

```typescript
// Source: Existing RoomList pattern + React best practices
import { Room, MatrixClient } from 'matrix-js-sdk'
import { usePresenceStore } from '@/stores/presence-store'
import { getMatrixClient } from '@/lib/matrix/client'

interface MemberPanelProps {
  roomId: string
}

export function MemberPanel({ roomId }: MemberPanelProps) {
  const { isPanelVisible } = usePresenceStore()
  const client = getMatrixClient()

  if (!client) return null

  const room = client.getRoom(roomId)
  if (!room) return null

  const members = room.getJoinedMembers()

  return (
    <aside className={`member-panel ${isPanelVisible ? 'member-panel--visible' : ''}`}>
      <div className="member-panel-header">
        // MEMBERS ({members.length})
      </div>

      <div className="member-list">
        {members.map(member => {
          const user = client.getUser(member.userId)
          const presence = user?.presence || 'offline'

          return (
            <div key={member.userId} className="member-item">
              <PresenceGlow presence={presence}>
                {member.name}
              </PresenceGlow>
              {member.powerLevel >= 50 && (
                <span className="member-role">admin</span>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
```

### Room List with Online Count

```typescript
// Source: Existing RoomListItem pattern
import { Room, MatrixClient } from 'matrix-js-sdk'

function getOnlineMemberCount(room: Room, client: MatrixClient): number {
  const members = room.getJoinedMembers()

  return members.reduce((count, member) => {
    const user = client.getUser(member.userId)
    const presence = user?.presence || 'offline'

    // Count online and busy as "online"
    if (presence === 'online' || presence === 'busy') {
      return count + 1
    }
    return count
  }, 0)
}

// Usage in RoomListItem
function RoomListItem({ room }: { room: RoomInfo }) {
  const client = getMatrixClient()
  const onlineCount = client ? getOnlineMemberCount(room, client) : 0

  return (
    <div className="room-list-item">
      <span className="room-name">{room.name}</span>
      <span className="room-online-count">{onlineCount} online</span>
    </div>
  )
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| colored dots/icons for presence | CSS text glow effects | Modern design trend | More immersive, fits terminal aesthetic better |
| Separate presence API calls | Presence in /sync response | Matrix spec v1.0+ | Reduced API overhead, real-time updates |
| Manual presence polling | UserEvent.Presence listeners | matrix-js-sdk standard | Event-driven is more efficient, less server load |
| Global online/offline only | 4-state presence (online/busy/unavailable/offline) | MSC3026 (busy state) | Better user status granularity, DND support |

**Deprecated/outdated:**
- `room.currentState`: Deprecated in favor of `room.getLiveTimeline().getState(EventTimeline.FORWARDS)` for accessing state events
- Polling User.presence: Event listeners are standard; polling is inefficient and stale

## Open Questions

1. **Does Conduit support the "busy" presence state?**
   - What we know: MSC3026 added "busy" state, supported in Synapse v1.45.0+
   - What's unclear: Conduit presence implementation may lag Matrix spec
   - Recommendation: Test with 4 states, gracefully handle if Conduit only supports 3 (online/unavailable/offline). Map "busy" to "online" if server rejects it.

2. **Should member panel show all members or only joined members?**
   - What we know: Room.getJoinedMembers() returns members with "join" status
   - What's unclear: Should invited or left members appear in the list?
   - Recommendation: Show only joined members (simplest, matches Discord/Slack behavior). Left/invited members aren't "in the room" from UX perspective.

3. **How to handle presence for users without User objects?**
   - What we know: `client.getUser(userId)` can return null for unknown users
   - What's unclear: When does this happen in practice (lazy loading, federated users)?
   - Recommendation: Default to "offline" presence if User object is null. This is safe and won't mislead.

4. **Should we cache online count per room or compute on-demand?**
   - What we know: Computing online count requires iterating all members + checking User objects
   - What's unclear: Performance impact with ~8 users (small group) vs larger rooms
   - Recommendation: Compute on-demand for MVP (8 users is trivial). Optimize only if profiling shows lag.

## Sources

### Primary (HIGH confidence)

- [matrix-js-sdk GitHub](https://github.com/matrix-org/matrix-js-sdk) - SDK repository and examples
- [matrix-js-sdk User class](https://matrix-org.github.io/matrix-js-sdk/classes/matrix.User.html) - User presence properties and methods
- [matrix-js-sdk Room class](https://matrix-org.github.io/matrix-js-sdk/classes/matrix.Room.html) - Member access methods
- [matrix-js-sdk MatrixClient](https://matrix-org.github.io/matrix-js-sdk/classes/matrix.MatrixClient.html) - setSyncPresence and getUser methods
- [Matrix Specification v1.3](https://spec.matrix.org/v1.3/client-server-api/) - Presence states definition
- [Patrick Cloke: Matrix Presence](https://patrick.cloke.us/posts/2023/12/15/matrix-presence/) - Detailed presence mechanics explanation

### Secondary (MEDIUM confidence)

- [MDN: Using CSS transitions](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Transitions/Using) - CSS transition best practices
- [Matrix Spec Issue #40](https://github.com/matrix-org/matrix-spec/issues/40) - Discussion of unavailable vs away terminology
- [MSC3026 PR](https://github.com/matrix-org/synapse/pull/9644) - Busy presence state implementation
- [CSS text-shadow MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-shadow) - Text shadow layering
- [CSS Glow Effects](https://freefrontend.com/css-glow-text-effects/) - Glow effect examples

### Tertiary (LOW confidence)

- [React sidebar animation patterns](https://luigicavalieri.com/blog/build-retractable-sidebar-with-react-css/) - Slide-in sidebar implementation
- Web search results on RoomMember power levels - Verified with official docs

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All libraries already in use, no new dependencies needed
- Architecture: HIGH - Patterns verified from matrix-js-sdk official docs and existing codebase
- Pitfalls: MEDIUM - Based on web research and common React/Matrix patterns; some scenarios untested with Conduit specifically

**Research date:** 2026-02-21
**Valid until:** ~30 days (matrix-js-sdk is stable, presence API is mature)
