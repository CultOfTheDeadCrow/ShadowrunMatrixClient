---
phase: 03-chat-polish-presence
verified: 2026-02-22T10:00:00Z
status: passed
score: 12/12 must-haves verified
re_verification: false
---

# Phase 3: Chat Polish & Presence Verification Report

**Phase Goal:** Users have expected chat features and awareness of others
**Verified:** 2026-02-22
**Status:** PASSED
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (from Plan must_haves)

#### Plan 01 Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Presence types define four states (online, busy, unavailable, offline) with glow mappings | VERIFIED | `src/types/presence.ts` exports `PresenceState`, `getPresenceGlowClass`, maps all 4 states to CSS class names |
| 2 | Presence helpers can read a user's presence and set own presence via Matrix SDK | VERIFIED | `getUserPresence()` reads from `client.getUser(userId).presence`; `setUserPresence()` calls `client.setSyncPresence()` with proper `SetPresence` enum; busy->unavailable mapping documented |
| 3 | Presence store tracks panel visibility and can be toggled | VERIFIED | `usePresenceStore` has `isMemberPanelVisible`, `toggleMemberPanel()`, `setMemberPanelVisible()`, `ownPresence`, `setOwnPresence()`, `reset()` — all implemented |
| 4 | CSS glow classes produce visible phosphor-style glow in green, red, amber, and dim-off states | VERIFIED | `presence.css`: `.glow-online` (#00ff41 + triple text-shadow), `.glow-busy` (#ff4444), `.glow-unavailable` (#ffaa00), `.glow-offline` (opacity 0.3, no shadow); plus `--subtle` variants for chat timeline |
| 5 | Glow transitions animate smoothly over ~0.5s | VERIFIED | All 4 glow classes have `transition: text-shadow 0.5s ease, color 0.5s ease` |

#### Plan 02 Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 6 | User can click a toggle button in the chat header to show/hide the member panel | VERIFIED | `ChatView.tsx:168-175` — `[MEMBERS]` button calls `toggleMemberPanel`, applies `member-toggle-btn--active` class when visible |
| 7 | Member panel slides in from the right showing all room members grouped by presence status | VERIFIED | `MemberPanel.tsx` renders `<aside class="member-panel member-panel--visible">`, groups by `PRESENCE_SECTION_ORDER`; CSS `translateX(100%) -> translateX(0)` slide animation |
| 8 | Each member name glows with the correct presence color (green=online, red=busy, amber=unavailable, dim=offline) | VERIFIED | `MemberPanel.tsx:128-130` wraps each member name in `<PresenceGlow presence={member.presence}>` using full (non-subtle) glow |
| 9 | Admin and mod roles are labeled next to member names where applicable | VERIFIED | `MemberPanel.tsx:131-135` conditionally renders `<span class="member-role">` with `getRoleLabel(member.powerLevel)` output |
| 10 | User can select their own presence (Online, Busy, Unavailable) from a dropdown | VERIFIED | `PresenceSelector.tsx` — native `<select>` with 3 options wired to `setOwnPresence`; offline intentionally excluded |
| 11 | User's own presence glow is reflected in the member list and status bar | VERIFIED | `StatusBar.tsx:24-28` wraps userId in `<PresenceGlow presence={ownPresence}>`; `MemberPanel.tsx:40-43` overrides own entry from store immediately |
| 12 | Room list sidebar shows online member count next to each room name | VERIFIED | `RoomListItem.tsx:70-72` renders `{onlineCount} online` when count > 0; wired to `getOnlineMemberCount()` with `UserEvent.Presence` listeners |
| 13 | System message appears in chat when a user goes offline/online | VERIFIED | `ChatView.tsx:86-148` — client-level `UserEvent.Presence` listener injects `"${displayName} disconnected/connected"` into `systemEvents` state; rendered via `SystemMessage` component |
| 14 | Glow transitions animate smoothly over ~0.5s when presence changes | VERIFIED | All glow CSS classes (full and --subtle variants) include `transition: text-shadow 0.5s ease` |

**Score:** 14/14 truths verified (plans combined)

### Required Artifacts

#### Plan 01 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/types/presence.ts` | Presence type definitions and glow mapping | VERIFIED | Exports `PresenceState`, `PresenceGlowClass`, `MemberWithPresence`, `getPresenceGlowClass`, `PRESENCE_SECTION_ORDER`, `PRESENCE_SECTION_LABELS`, `getRoleLabel` — all 7 expected exports present |
| `src/lib/matrix/presence.ts` | Matrix presence API helpers | VERIFIED | Exports `getUserPresence`, `setUserPresence`, `getRoomMembersWithPresence`, `getOnlineMemberCount` — all 4 functions substantively implemented |
| `src/stores/presence-store.ts` | Zustand store for panel visibility | VERIFIED | Exports `usePresenceStore`; implements `isMemberPanelVisible`, `ownPresence`, `toggleMemberPanel`, `setMemberPanelVisible`, `setOwnPresence` (with optimistic update), `reset` |
| `src/styles/presence.css` | Glow effect CSS classes and member panel styles | VERIFIED | Contains `.glow-online`, `.glow-busy`, `.glow-unavailable`, `.glow-offline`, `--subtle` variants, member panel layout, toggle button, presence selector, system message, online count, status bar right |
| `src/App.tsx` (modified) | CSS import | VERIFIED | Line 15: `import '@/styles/presence.css'` present after chat.css |

#### Plan 02 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/components/presence/PresenceGlow.tsx` | Reusable wrapper applying presence glow class | VERIFIED | Exports `PresenceGlow`; props: `presence`, `children`, `className?`, `subtle?`; applies `${glowClass}${subtleSuffix}` |
| `src/components/presence/PresenceSelector.tsx` | Dropdown for setting own presence state | VERIFIED | Exports `PresenceSelector`; reads `ownPresence`, calls `setOwnPresence` on change; 3 options (online/busy/unavailable) |
| `src/components/presence/SystemMessage.tsx` | Terminal-style connect/disconnect system message | VERIFIED | Exports `SystemMessage`; renders `<div class="system-message">{message}</div>` |
| `src/components/chat/MemberPanel.tsx` | Slide-in member list panel grouped by presence | VERIFIED | Exports `MemberPanel`; full implementation with state, effects, real-time listeners, grouped rendering, role labels, own-presence store override |
| `src/components/chat/ChatView.tsx` (modified) | Updated chat view with member panel toggle | VERIFIED | Contains `<MemberPanel roomId={roomId}>`, toggle button, system events rendering; presence listener wired |
| `src/components/rooms/RoomListItem.tsx` (modified) | Room list item with online member count | VERIFIED | Contains `getOnlineMemberCount` call, `{onlineCount} online` render; hidden when 0 |
| `src/components/layout/StatusBar.tsx` (modified) | Status bar with own presence glow | VERIFIED | Contains `<PresenceGlow presence={ownPresence}>` and `<PresenceSelector />` |

### Key Link Verification

#### Plan 01 Key Links

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/lib/matrix/presence.ts` | matrix-js-sdk MatrixClient | `getMatrixClient() + setSyncPresence()` | WIRED | Line 64: `await client.setSyncPresence(sdkPresence)` with full `SetPresence` enum mapping |
| `src/stores/presence-store.ts` | `src/types/presence.ts` | imports `PresenceState` type | WIRED | Line 2: `import type { PresenceState } from '@/types/presence'` + line 3 imports `setUserPresence` |

#### Plan 02 Key Links

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/components/chat/MemberPanel.tsx` | `src/lib/matrix/presence.ts` | `getRoomMembersWithPresence(roomId)` | WIRED | Line 4 import; line 36 call in useEffect |
| `src/components/chat/MemberPanel.tsx` | `src/stores/presence-store.ts` | `usePresenceStore().isMemberPanelVisible` | WIRED | Line 5 import; lines 25-27 selectors for both `isMemberPanelVisible` and `ownPresence` |
| `src/components/chat/ChatView.tsx` | `src/components/chat/MemberPanel.tsx` | renders `<MemberPanel roomId={roomId}>` | WIRED | Line 14 import; line 208 render |
| `src/components/presence/PresenceSelector.tsx` | `src/stores/presence-store.ts` | `setOwnPresence` action | WIRED | Line 3 import; line 12 `setOwnPresence` used in `handleChange` |
| `src/components/rooms/RoomListItem.tsx` | `src/lib/matrix/presence.ts` | `getOnlineMemberCount(roomId)` | WIRED | Line 6 import; line 30 call in `updateCount()` |

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| ROOM-04 | 03-02 | User can toggle a member list panel showing room members with display names | SATISFIED | `ChatView.tsx` has `[MEMBERS]` toggle; `MemberPanel.tsx` renders all joined members with display names |
| PRES-01 | 03-01, 03-02 | User can see online/offline/unavailable status of room members in member list | SATISFIED | Member panel groups by `PRESENCE_SECTION_ORDER` with section headers; each member wrapped in `PresenceGlow`; status bar and chat timeline also display presence |
| PRES-02 | 03-01, 03-02 | User can set own presence status via Matrix presence API | SATISFIED | `PresenceSelector` → `setOwnPresence` store action → `setUserPresence()` → `client.setSyncPresence()`; optimistic update in store |

No orphaned requirements. REQUIREMENTS.md traceability table shows ROOM-04, PRES-01, PRES-02 all mapped to Phase 3 and marked Complete. Both plan files declare `requirements: [ROOM-04, PRES-01, PRES-02]`. All three requirements accounted for.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/components/chat/MessageComposer.tsx` | 82 | `placeholder="Enter message..."` | Info | HTML input placeholder attribute — legitimate UI label, not a stub |
| `src/components/chat/MemberPanel.tsx` | 119 | `return null` | Info | Conditional rendering for empty presence groups — correct behavior |

No blocker or warning anti-patterns found. The two flagged items are standard React patterns, not implementation stubs.

### Human Verification Required

The following items cannot be verified by static analysis and require a running app with at least two connected users:

#### 1. Glow transition smoothness

**Test:** Open the app, open the member panel, change own presence from ONLINE to BUSY or UNAVAILABLE via the dropdown.
**Expected:** The user's own name glow color transitions smoothly over ~0.5s from green to red or amber — no sudden snap.
**Why human:** CSS transition behavior depends on browser rendering; cannot be verified by reading code.

#### 2. Member panel slide animation

**Test:** Click `[MEMBERS]` button in any room chat header.
**Expected:** Panel slides in from the right with a smooth easing animation (~0.3s cubic-bezier). Click again — panel slides back out.
**Why human:** CSS `transform: translateX` animation requires browser rendering to confirm smoothness.

#### 3. System message timing accuracy

**Test:** Have a second user disconnect (or go idle) while viewing the same room.
**Expected:** A terminal-style italic system message appears inline in the chat: `"{displayName} disconnected"`. When they reconnect: `"{displayName} connected"`.
**Why human:** Requires two users; Matrix offline detection has ~30-60s inherent server-side delay (documented limitation).

#### 4. Online count reactivity

**Test:** Have another user in a room and verify the room sidebar shows their count. Change their presence state.
**Expected:** `1 online` (or appropriate count) appears next to the room name in the sidebar and updates when presence changes.
**Why human:** Requires a second user with confirmed server-reported presence.

### Gaps Summary

No gaps found. All 14 observable truths verified. All artifacts substantively implemented and wired. All three requirements (ROOM-04, PRES-01, PRES-02) satisfied. Build passes. TypeScript check passes. All 5 documented commits verified in git history.

The 4 items under Human Verification are confirmation checks, not blockers — the code correctly implements all the logic for those behaviors. They require a live two-user environment to confirm end-to-end behavior.

---

_Verified: 2026-02-22_
_Verifier: Claude (gsd-verifier)_
