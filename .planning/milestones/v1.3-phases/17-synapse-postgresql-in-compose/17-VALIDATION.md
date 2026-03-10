---
phase: 17
slug: synapse-postgresql-in-compose
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-10
---

# Phase 17 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | none — compose config validation only |
| **Config file** | docker-compose.yml |
| **Quick run command** | `podman-compose config --quiet` |
| **Full suite command** | `podman-compose config && cat synapse/homeserver.yaml.template` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `podman-compose config --quiet`
- **After every plan wave:** Run `podman-compose config && cat synapse/homeserver.yaml.template`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 17-01-01 | 01 | 1 | SYN-01 | config | `podman-compose config --quiet` | ✅ | ⬜ pending |
| 17-01-02 | 01 | 1 | SYN-02 | config | `podman-compose config --quiet` | ✅ | ⬜ pending |
| 17-01-03 | 01 | 1 | SYN-03 | file | `test -f synapse/homeserver.yaml.template` | ❌ W0 | ⬜ pending |
| 17-01-04 | 01 | 1 | SYN-04 | grep | `grep -c 'LC_COLLATE=C' docker-compose.yml` | ✅ | ⬜ pending |
| 17-01-05 | 01 | 1 | SYN-05 | grep | `grep -c 'SYNAPSE_INTERNAL_URL' docker-compose.yml` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `synapse/homeserver.yaml.template` — template file with YOUR_* placeholders for SYN-03

*If none: "Existing infrastructure covers all phase requirements."*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| `docker compose up` starts without errors and Synapse healthcheck passes | SYN-01 | Requires live containers and Docker daemon | Run `docker compose up -d`, wait 90s, check `curl http://localhost:8008/_matrix/client/versions` returns 200 |
| Synapse starts without PostgreSQL locale errors | SYN-04 | Requires live DB init | Run `docker compose logs postgres` — should have no locale/encoding errors |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
