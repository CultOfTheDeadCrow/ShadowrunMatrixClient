# Phase 3: Chat Polish & Presence - Context

**Gathered:** 2026-02-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can see who is in a room, see their online/offline status via presence glow effects, and set their own presence state. This phase adds member awareness and presence to the existing chat experience. Custom status text, notifications, and reactions are separate phases.

</domain>

<decisions>
## Implementation Decisions

### Member list panel
- Right sidebar panel that slides in from the right side of the chat area
- Toggle button in the chat header bar — click to show/hide
- Members grouped by status with section headers matching room list style (`// ONLINE`, `// BUSY`, `// UNAVAILABLE`, `// OFFLINE`)
- Each member entry shows: display name + presence glow + role label (admin, mod) where applicable

### Presence indicators
- Glow effect on member names — not colored dots or text labels
- Multi-color glow scheme:
  - Online: bright green glow
  - Busy/DND: red glow
  - Unavailable: amber glow
  - Offline: no glow (dim text)
- Four distinct presence states mapped from Matrix presence events
- Smooth fade transition (~0.5s) between glow states when presence changes

### Setting own status
- Dropdown menu to select from: Online, Busy, Unavailable (no custom text messages)
- User's own name shows their glow state in the member list and status bar — reflected back to them
- No custom status text — just presence state selection for MVP

### Presence in context
- Typing indicator stays plain dim green — no presence color on typing text
- Room list sidebar shows online member count next to each room name (e.g., "3 online")
- When a user goes offline while you're chatting: subtle system message in chat like "runner disconnected" in terminal style

### Claude's Discretion
- Exact location of presence status setter (status bar vs sidebar footer)
- Whether sender names in chat timeline show live presence glow
- Member list panel width
- System message styling for connect/disconnect events
- Dropdown menu visual design

</decisions>

<specifics>
## Specific Ideas

- Member list grouping should match the `// SECTION HEADER` style already used for room type groups in the sidebar
- Glow effects should feel like phosphor monitor intensity — bright = active, dim = fading out, gone = offline
- Presence transitions should be smooth fades, fitting the terminal aesthetic rather than abrupt switches

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 03-chat-polish-presence*
*Context gathered: 2026-02-21*
