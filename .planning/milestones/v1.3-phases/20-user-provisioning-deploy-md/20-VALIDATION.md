---
phase: 20
slug: user-provisioning-deploy-md
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-10
---

# Phase 20 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | bash script syntax check + file existence + content grep |
| **Config file** | `scripts/provision-users.sh`, `DEPLOY.md` |
| **Quick run command** | `bash -n scripts/provision-users.sh && echo OK` |
| **Full suite command** | `bash -n scripts/provision-users.sh && test -f DEPLOY.md && grep -c 'two-phase\|certbot\|provision' DEPLOY.md` |
| **Estimated runtime** | ~2 seconds |

---

## Sampling Rate

- **After every task commit:** Run `bash -n scripts/provision-users.sh 2>&1` (syntax check)
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must pass
- **Max feedback latency:** ~2 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 20-01-01 | 01 | 1 | USER-01 | syntax | `bash -n scripts/provision-users.sh && test -f scripts/users.example.txt && echo PASS` | ❌ W0 | ⬜ pending |
| 20-01-02 | 01 | 1 | DOCS-01, DOCS-02 | smoke | `test -f DEPLOY.md && grep -q 'two-phase' DEPLOY.md && grep -q 'backup' DEPLOY.md && echo PASS` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `scripts/provision-users.sh` — created by Task 1 (does not exist yet)
- [ ] `scripts/users.example.txt` — created by Task 1
- [ ] `DEPLOY.md` — created by Task 2

*All files are created during execution. No pre-existing test infrastructure needed.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| provision-users.sh creates Matrix accounts in bulk | USER-01 | Requires running Synapse + registration_shared_secret | Run against staging stack: `bash scripts/provision-users.sh scripts/users.txt` |
| DEPLOY.md leads deployer to working production instance | DOCS-01 | Requires fresh Hetzner server | Follow DEPLOY.md on a CX22 from scratch |
| Hetzner automated backup procedure works | DOCS-02 | Requires Hetzner console access | Enable backups per DEPLOY.md instructions, verify snapshot visible in console |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 5s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
