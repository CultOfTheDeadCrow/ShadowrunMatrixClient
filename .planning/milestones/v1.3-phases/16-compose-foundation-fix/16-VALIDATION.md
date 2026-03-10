---
phase: 16
slug: compose-foundation-fix
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-03-10
---

# Phase 16 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | none — smoke tests via CLI commands |
| **Config file** | none |
| **Quick run command** | `podman-compose config` |
| **Full suite command** | `podman-compose config && ls secrets/*.txt.example && grep -c "^#" .env.example` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `podman-compose config`
- **After every plan wave:** Run full suite command above
- **Before `/gsd:verify-work`:** Full suite must be green (no errors, all files present)
- **Max feedback latency:** ~5 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 16-01-01 | 01 | 1 | STACK-02 | smoke | `ls secrets/*.txt.example` | ✅ Wave 0 | ⬜ pending |
| 16-01-02 | 01 | 1 | STACK-01 | smoke | `podman-compose config` | ✅ Wave 0 | ⬜ pending |
| 16-02-01 | 02 | 1 | STACK-03 | smoke | `grep -c "^#" .env.example` | ✅ Wave 0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `secrets/couch_user.txt` — created by Plan 16-01 Task 1 (local copy of .example)
- [x] `secrets/couch_pw.txt` — created by Plan 16-01 Task 1 (local copy of .example)
- [x] `secrets/pg_password.txt` — created by Plan 16-01 Task 1 (local copy of .example)

*Wave 0 resolved: Plan 16-01 Task 1 (secrets/ placeholder files) now runs before Task 2 (compose fix). The .txt files exist before `podman-compose config` is called in Task 2's verify.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| CouchDB entrypoint script reads `/run/secrets/couch_user` and sets COUCHDB_USER | STACK-01 | Cannot test without running container | `podman compose up couchdb` then `podman exec <couchdb_container> env \| grep COUCHDB_USER` |
| secrets/ mounts appear in container at `/run/secrets/` | STACK-02 | Requires running container | `podman compose up sheet-service` then `podman exec <sheet_container> ls /run/secrets/` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 10s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
