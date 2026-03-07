---
phase: 13
slug: cross-user-gm-access
status: complete
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-07
audited: 2026-03-07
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
| 13-01-01 | 01 | 1 | checkGm logic | manual-only | — | — | ⬜ manual |
| 13-01-02 | 01 | 1 | isGm in auth-store | manual-only | — | — | ⬜ manual |
| 13-02-01 | 02 | 2 | SheetPanel [EDIT] for GM | manual smoke | — | — | ⬜ manual |
| 13-02-02 | 02 | 2 | checkGm called at login | manual smoke | — | — | ⬜ manual |
| 13-03-01 | 03 | 3 | Backend GM 403 enforcement | manual/integration | — | — | ⬜ manual |
| 13-03-02 | 03 | 3 | Backend GM cache TTL | manual | — | — | ⬜ manual |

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
| checkGm() returns true when user has PL>=50 | 13-01-01 | No test runner; no vitest installed | Verify via runtime behavior: log in as GM, confirm isGm=true in React DevTools |
| isGm=false when user has PL<50; false after clearAuth | 13-01-02 | No test runner; no vitest installed | Log in as regular user — confirm isGm=false; log out — confirm reset |
| GM sees [EDIT] on another runner's sheet | GM UI access | No test runner installed | Log in as user with PL≥50, open another user's sheet via MemberPanel — verify [EDIT] appears |
| Regular member sees read-only only | Read-only gate | No test runner installed | Log in as regular user (PL<50), open another user's sheet — confirm no [EDIT] button |
| GM can save edits to another runner's sheet | Cross-user PUT | Requires live backend | GM edits sheet, clicks [SAVE], refreshes — verify changes persist |
| Backend rejects cross-user PUT for non-GM | 403 enforcement | Requires live backend | Regular user directly calls PUT /sheets/:otherId — expect 403 |
| isGm resets to false on logout | Auth cleanup | No test runner | Log in as GM, log out, log back in as regular user — verify no [EDIT] on others' sheets |

---

## Validation Sign-Off

- [x] All tasks have verify coverage (manual-only, no test runner installed)
- [x] No watch-mode flags
- [x] Feedback latency: N/A (manual only — no automated tests)
- [ ] `nyquist_compliant: true` — NOT set; all verification is manual-only

**Approval:** partial (manual-only)

---

## Validation Audit 2026-03-07

| Metric | Count |
|--------|-------|
| Gaps found | 2 |
| Resolved | 0 |
| Escalated to manual-only | 2 |

*Decision: no test runner installed project-wide. 13-01-01 (checkGm logic) and 13-01-02 (isGm store) moved to Manual-Only. All 6 tasks are now manual-only.*
