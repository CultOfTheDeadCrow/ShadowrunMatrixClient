---
phase: 13
slug: cross-user-gm-access
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-07
---

# Phase 13 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | None installed — Wave 0 gap (no vitest/jest in package.json) |
| **Config file** | None — Wave 0 installs |
| **Quick run command** | N/A until framework installed |
| **Full suite command** | N/A until framework installed |
| **Estimated runtime** | N/A |

---

## Sampling Rate

- **After every task commit:** Manual smoke check (see Per-Task map)
- **After every plan wave:** Manual end-to-end scenario
- **Before `/gsd:verify-work`:** Full manual scenario must pass
- **Max feedback latency:** Manual — no automated timing constraint

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 13-01-01 | 01 | 1 | checkGm logic | unit | Wave 0 installs runner | ❌ W0 | ⬜ pending |
| 13-01-02 | 01 | 1 | isGm in auth-store | unit | Wave 0 installs runner | ❌ W0 | ⬜ pending |
| 13-02-01 | 02 | 2 | SheetPanel [EDIT] for GM | manual smoke | — | — | ⬜ pending |
| 13-02-02 | 02 | 2 | checkGm called at login | manual smoke | — | — | ⬜ pending |
| 13-03-01 | 03 | 3 | Backend GM 403 enforcement | manual/integration | — | — | ⬜ pending |
| 13-03-02 | 03 | 3 | Backend GM cache TTL | manual | — | — | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] No test framework installed — if Wave 0 plan is added, install vitest for frontend
- [ ] `src/lib/matrix/gm.ts` — pure `checkGmStatus(client)` function (isolated for unit testing)
- [ ] Backend `test/` directory stub for `isRequesterGm()` unit tests using `nock` or mock Synapse

*Existing infrastructure: none. All testing is currently manual.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| GM sees [EDIT] on another runner's sheet | GM UI access | No test runner installed | Log in as user with PL≥50, open another user's sheet via MemberPanel — verify [EDIT] appears |
| Regular member sees read-only only | Read-only gate | No test runner installed | Log in as regular user (PL<50), open another user's sheet — confirm no [EDIT] button |
| GM can save edits to another runner's sheet | Cross-user PUT | Requires live backend | GM edits sheet, clicks [SAVE], refreshes — verify changes persist |
| Backend rejects cross-user PUT for non-GM | 403 enforcement | Requires live backend | Regular user directly calls PUT /sheets/:otherId — expect 403 |
| isGm resets to false on logout | Auth cleanup | No test runner | Log in as GM, log out, log back in as regular user — verify no [EDIT] on others' sheets |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < N/A (manual only)
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
