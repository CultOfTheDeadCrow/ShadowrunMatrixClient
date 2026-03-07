---
phase: 11
slug: sheet-backend-service
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-07
---

# Phase 11 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | curl + bash (integration tests against running service) |
| **Config file** | `sheet-service/test.sh` — Wave 0 creates this |
| **Quick run command** | `bash sheet-service/test.sh` |
| **Full suite command** | `bash sheet-service/test.sh` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `bash sheet-service/test.sh`
- **After every plan wave:** Run `bash sheet-service/test.sh`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 11-01-01 | 01 | 1 | INFRA | integration | `bash sheet-service/test.sh health` | ❌ W0 | ⬜ pending |
| 11-01-02 | 01 | 1 | INFRA | integration | `bash sheet-service/test.sh network` | ❌ W0 | ⬜ pending |
| 11-02-01 | 02 | 1 | AUTH | integration | `bash sheet-service/test.sh auth` | ❌ W0 | ⬜ pending |
| 11-02-02 | 02 | 1 | API | integration | `bash sheet-service/test.sh crud` | ❌ W0 | ⬜ pending |
| 11-03-01 | 03 | 2 | INFRA | integration | `bash sheet-service/test.sh devserver` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `sheet-service/test.sh` — bash test runner with subcommands: health, network, auth, crud, devserver
- [ ] Requires: service running on localhost:8080, CouchDB on localhost:5984

*All phase behaviors verified via HTTP integration tests — no unit test framework needed for this service.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Podman containers start cleanly in dev-server.sh | INFRA | Requires interactive shell + Podman daemon | Run `bash dev-server.sh` and confirm all 3 containers start without errors |
| Token cache TTL expiry | AUTH | Requires waiting 60s | Set cache TTL to 5s, issue request, wait, verify re-validation occurs |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
