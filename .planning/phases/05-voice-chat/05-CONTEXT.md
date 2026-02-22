# Phase 5: Voice Chat - Context

**Gathered:** 2026-02-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Peer-to-peer audio sessions in the single designated voice room. Users can join, speak, mute, see connected peers with speaking indicators, and disconnect. The voice room also shows the regular chat timeline (for dice bots and RPG coordination). No video, no TURN server, desktop browser only.

</domain>

<decisions>
## Implementation Decisions

### Voice entry point
- **Auto-join on click** — clicking the voice room in the sidebar immediately starts connecting. No intermediate join screen.
- The voice room view shows the **regular chat timeline + composer** (same as a text room) — for dice bots and in-session coordination. Voice is layered on top.
- Voice **persists while navigating** to other rooms (text, forum). Audio continues when you switch rooms.
- **[DISCONNECT] button** in the persistent voice bar is the only disconnect mechanism. Navigating away does NOT end the session.

### Peer panel (right sidebar)
- A **right sidebar panel** appears when in voice — same position as the Phase 3 member panel.
- Shows all connected peers with: **profile avatar** (Matrix profile image if set, styled initials fallback) + display name + speaking indicator.
- The panel is visible whenever you're in a voice session, regardless of which room you're viewing.
- Avatars: pull from Matrix `getUser().avatarUrl` — if absent, render styled initials in a circle (consistent with the terminal aesthetic).

### Speaking indicator
- **Pulsing phosphor green ring** around the peer's avatar when speaking. Ring fades/dims when silent.
- Pulse animation runs while speaking, stops when audio drops below threshold.
- Detection threshold: Claude's discretion (smooth debounce to avoid flicker, probably ~200–300ms on, ~500ms decay).

### Persistent voice bar
- **Hidden when not in session** — appears when voice connects, disappears when disconnected.
- Contents and layout: Claude's discretion — compact single row with mute toggle, peer count or inline mini-avatars, and [DISCONNECT] button. Sits at the bottom of the app layout below the main content area.
- Must be visible regardless of active room (text, forum, or voice room).

### Peer & mute state
- **Own mute state**: clearly visible in the voice bar (e.g. [MIC ON] / [MIC OFF]).
- **Peer mute visibility**: Claude's discretion — show if reliably implementable via signaling; otherwise only own mute is shown.
- **Dropped peer**: shows dimmed/ghosted state briefly (~1–2s), then disappears from panel.

### Claude's Discretion
- Voice bar exact layout and controls (mute, peer count/mini-avatars, disconnect)
- Speaking detection threshold (recommended: ~200ms on, ~500ms decay)
- Peer mute visibility (implement if achievable via signaling, skip if unreliable)
- How the chat timeline and voice panel coexist in the voice room view
- Avatar circle styling (border, size, initials font)

</decisions>

<specifics>
## Specific Ideas

- The right-sidebar peer panel should feel like the Phase 3 member panel — consistent UX for "people in this context"
- The group has ~8 people max, so the peer panel will never be crowded — individual avatar treatment (not compact list) is fine
- Chat alongside voice is important for dice bots and session tools — the voice room isn't audio-only

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 05-voice-chat*
*Context gathered: 2026-02-22*
