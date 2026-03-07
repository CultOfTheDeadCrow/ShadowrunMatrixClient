---
phase: 12
slug: sheet-panel
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-07
---

# Phase 12 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None — manual smoke testing is the established pattern for frontend phases |
| **Config file** | N/A |
| **Quick run command** | `./dev-server.sh start` then open `http://localhost:5173` |
| **Full suite command** | Manual verification checklist against running environment |
| **Estimated runtime** | ~5 minutes (manual) |

---

## Sampling Rate

- **After every task commit:** Visual check in browser (component renders, no console errors)
- **After every plan wave:** Full manual smoke checklist below
- **Before `/gsd:verify-work`:** All manual checks must be green
- **Max feedback latency:** ~5 minutes per wave

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Verification Method | Status |
|---------|------|------|-------------|-----------|---------------------|--------|
| 12-01-01 | 01 | 1 | sheet-store | smoke | `sheet-store.ts` exists; import resolves in browser | ⬜ pending |
| 12-01-02 | 01 | 1 | SheetPanel mount | smoke | `[SHEET]` button visible in MemberPanel; panel slides in from right | ⬜ pending |
| 12-02-01 | 02 | 2 | Load own sheet | smoke | Own sheet panel: attributes/skills render with data from service | ⬜ pending |
| 12-02-02 | 02 | 2 | Load others read-only | smoke | Another user's sheet: no edit button visible | ⬜ pending |
| 12-02-03 | 02 | 2 | 404 empty state | smoke | User with no sheet: shows "No sheet yet" + [CREATE] button | ⬜ pending |
| 12-03-01 | 03 | 2 | Edit own sheet | smoke | Click [EDIT], change BOD, [SAVE]; reload panel; change persists | ⬜ pending |
| 12-03-02 | 03 | 2 | Derived values | smoke | Displayed Physical Limit matches manual SR5 formula | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/stores/sheet-store.ts` — does not exist yet; first deliverable of Phase 12 (Wave 1)

*Note: No test framework — Wave 0 delivers the store file itself, verified by browser import resolution.*

---

## Manual-Only Verifications

| Behavior | Why Manual | Test Instructions |
|----------|------------|-------------------|
| `[SHEET]` button opens panel | No test framework; UI interaction | Click [SHEET] next to member; panel slides in from right |
| Own sheet loads from service | Requires running sheet service + auth | Open own sheet; check attributes/skills render real data |
| Others' sheets read-only | Requires multi-user session | Open another user's sheet; confirm no edit controls |
| 404 → empty state + create prompt | Requires user with no sheet in DB | Open sheet for user with no sheet record |
| Edit → save → reload persists | Requires full stack running | Edit BOD from 3→4, save, reopen panel, verify BOD=4 |
| PUT returns 200 in devtools | Network-level check | Browser devtools → Network tab; confirm PUT `/sheets/:userId` = 200 |
| Invalid value clamped (e.g. -1) | UI input behavior | Type -1 in attribute field; verify clamps to 1 |
| Escape key closes panel | Keyboard event | Open panel, press Escape; panel closes |
| [x] button closes panel | UI interaction | Click header close button; panel closes |
| Derived limits correct | SR5 formula math | Check Physical Limit = floor((STR*2 + BOD + REA) / 3) manually |
| Sheet panel + chat work together | Concurrent UI state | Open panel, send chat message; both function |

---

## Validation Sign-Off

- [ ] All tasks have smoke verification steps
- [ ] Sampling continuity: check after each task commit (browser open, no console errors)
- [ ] Wave 0: `sheet-store.ts` created in plan 01
- [ ] No watch-mode flags
- [ ] Feedback latency < 5 min per wave
- [ ] `nyquist_compliant: true` set in frontmatter when all checks pass

**Approval:** pending
