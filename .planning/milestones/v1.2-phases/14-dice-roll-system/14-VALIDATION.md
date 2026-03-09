---
phase: 14
slug: dice-roll-system
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-07
---

# Phase 14 — Validation Strategy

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
| 14-01-01 | 01 | 1 | sr5.ts dice math (rollPool, countHits, isGlitch, isCritGlitch, applyLimit) | unit | Wave 0 installs vitest | ❌ W0 | ⬜ pending |
| 14-01-02 | 01 | 1 | deriveStats export + limit type inference | unit | Wave 0 installs vitest | ❌ W0 | ⬜ pending |
| 14-02-01 | 02 | 2 | DiceRollDialog renders with correct pool | manual smoke | — | — | ⬜ pending |
| 14-02-02 | 02 | 2 | Modifier +/− adjusts total dice display | manual smoke | — | — | ⬜ pending |
| 14-02-03 | 02 | 2 | [ROLL] posts result to active room | manual smoke | — | — | ⬜ pending |
| 14-02-04 | 02 | 2 | No active room → [ROLL] disabled | manual smoke | — | — | ⬜ pending |
| 14-03-01 | 03 | 3 | Click skill row opens dialog (own sheet) | manual smoke | — | — | ⬜ pending |
| 14-03-02 | 03 | 3 | Click skill row opens dialog (others' sheet) | manual smoke | — | — | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] No test framework installed — Wave 0 should install vitest for frontend unit testing
- [ ] `src/lib/dice/sr5.test.ts` — unit tests for `rollPool`, `countHits`, `isGlitch`, `isCritGlitch`, `applyLimit`
- [ ] `src/lib/dice/sr5.test.ts` — edge case tests: pool=0, limit=0, all-ones (crit glitch), all-fives (no glitch)

*Existing infrastructure: none. All testing is currently manual.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Click skill row → dice dialog opens pre-filled | Roll trigger | No test runner | Open own sheet, click any skill row in view mode — verify dialog appears with correct skill name, pool = rating + attr value |
| Modifier spinner adjusts total | Pool builder | No test runner | Open dice dialog, click +/− — verify total dice updates dynamically |
| Limit shown correctly per attr type | Limit inference | No test runner | Click BOD/AGI/REA/STR skill → verify Physical limit shown; WIL/LOG/INT → Mental; CHA → Social |
| [ROLL] posts compact one-liner to chat | Result format | Requires live app | Roll in an active text room — verify message appears: `DisplayName » SkillName (ATTR): Nd → X hits [no glitch] Limit Y` |
| Critical glitch shows distinct marker | Crit glitch flag | Requires randomness | Roll repeatedly until crit glitch — verify `[CRITICAL GLITCH]` appears in result |
| No active room → [ROLL] disabled | Room gate | Requires live app | Open dice dialog with no room selected — verify [ROLL] is grayed out / shows `[NO ACTIVE CHANNEL]` |
| Click skill on others' sheet triggers dialog | Cross-sheet roll | Requires live app | Open another runner's sheet, click skill — verify dialog opens and result posts under your name |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < N/A (manual only)
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
