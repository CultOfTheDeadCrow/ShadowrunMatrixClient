---
phase: 08-message-management
plan: "04"
subsystem: ui
tags: [matrix, edit, redaction, tombstone, human-verify]

requires:
  - phase: 08-01
    provides: applyEdit/applyRedaction store actions, sendEditMessage/sendRedaction/isRoomAdmin SDK
  - phase: 08-02
    provides: m.replace routing, RoomEvent.Redaction listener, loadInitialTimeline edit/redaction state
  - phase: 08-03
    provides: MessageActions component, inline edit UI, tombstone render, · edited indicator

provides:
  - Human-verified end-to-end message edit/delete feature across all 5 MSG requirements
affects: [09-runner-dossier, 10-admin-dashboard]

tech-stack:
  added: []
  patterns:
    - "Optimistic applyEdit before server send — immediate indicator, no LocalEchoUpdated needed"
    - "useMessageStore.getState() for non-reactive store access in per-row components"
    - "event.getUnsigned().redacted_because as fallback redaction check in loadInitialTimeline"

key-files:
  created: []
  modified:
    - src/components/chat/MessageItem.tsx
    - src/hooks/useRoomTimeline.ts
    - src/lib/matrix/messaging.ts

key-decisions:
  - "Optimistic applyEdit in handleSaveEdit — · edited appears immediately without waiting for server echo"
  - "useMessageStore.getState() instead of hook in MessageItem — avoids N per-row Zustand subscriptions causing scroll thrash"
  - "Removed LocalEchoUpdated handler — fired 2-3x per edit, each triggering messages update + scroll useEffect"
  - "unsigned.redacted_because alongside event.isRedacted() — catches admin-redacted other-user events where SDK lacks the redaction event in memory"

patterns-established:
  - "Non-reactive store access pattern: useMessageStore.getState().action() for per-row components"

requirements-completed: [MSG-01, MSG-02, MSG-03, MSG-04, MSG-05]

duration: ~45min (including 3 bug fix rounds)
completed: 2026-02-24
---

# Phase 08-04: Human Verification Summary

**All 5 message management requirements verified end-to-end; 3 bugs found and fixed during testing.**

## Accomplishments

- MSG-01 ✓ Edit own messages — inline textarea, Enter saves, Escape cancels
- MSG-02 ✓ `· edited` indicator appears immediately (optimistic store update)
- MSG-03 ✓ Delete own messages — immediate tombstone `[message deleted]`
- MSG-04 ✓ Admin delete any message — `[DEL]` on others' messages, tombstone confirmed
- MSG-05 ✓ Tombstone persists on reload — fixed via `unsigned.redacted_because` fallback

## Bugs Fixed During Verification

1. **No `· edited` indicator** — `handleSaveEdit` never called `applyEdit`; fixed with optimistic call before `sendEditMessage`
2. **Admin-deleted tombstone disappears on reload** — `event.isRedacted()` returns false when SDK lacks the redaction event; fixed by also checking `event.getUnsigned()?.['redacted_because']`
3. **Scroll broken after fix 1** — `LocalEchoUpdated` fired 3× per edit causing rapid `messages` state updates → scroll `useEffect` thrash; fixed by removing handler and using non-reactive `getState()` in `MessageItem`
