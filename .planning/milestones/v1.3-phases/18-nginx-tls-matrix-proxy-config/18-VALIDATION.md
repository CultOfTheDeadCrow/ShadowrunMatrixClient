---
phase: 18
slug: nginx-tls-matrix-proxy-config
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-10
---

# Phase 18 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | nginx config syntax test (nginx -t) + grep-based smoke tests |
| **Config file** | `nginx.conf` (project root) |
| **Quick run command** | `grep 'proxy_pass http://synapse:8008;' nginx.conf && grep 'client_max_body_size 50M' nginx.conf` |
| **Full suite command** | `docker compose build frontend 2>&1 && docker compose run --rm frontend nginx -t 2>&1` |
| **Estimated runtime** | ~30 seconds (build) + ~2 seconds (grep checks) |

---

## Sampling Rate

- **After every task commit:** Run `grep 'proxy_pass http://synapse:8008;' nginx.conf` (trailing-slash guard)
- **After every plan wave:** Run `docker compose build frontend 2>&1 | tail -5`
- **Before `/gsd:verify-work`:** Full suite must be green (`nginx -t` passes)
- **Max feedback latency:** ~30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 18-01-01 | 01 | 1 | PROXY-01, PROXY-02, PROXY-03, PROXY-04, PROXY-05 | smoke | `grep 'proxy_pass http://synapse:8008;' nginx.conf && grep 'client_max_body_size 50M' nginx.conf && grep -c 'well-known/matrix' nginx.conf && grep 'proxy_http_version 1.1' nginx.conf` | ✅ exists | ⬜ pending |
| 18-01-02 | 01 | 1 | PROXY-01–05 (syntax) | build | `docker compose build frontend 2>&1 \| tail -5` | ✅ exists | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

None — `nginx.conf` already exists at project root. Phase 18 is a rewrite of the existing file. No new test infrastructure needed before implementation begins.

*Existing infrastructure covers all phase requirements.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Matrix API requests actually reach Synapse | PROXY-01 | Requires running Synapse container | `curl http://localhost/_matrix/client/versions` after `docker compose up` |
| Sheet-service API requests actually route | PROXY-02 | Requires running sheet-service | `curl http://localhost/sheets/health` after `docker compose up` |
| WebSocket long-poll stays open | PROXY-05 | Requires Matrix client session | Connect Element/client, observe sync in network tab for >30s connection |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
