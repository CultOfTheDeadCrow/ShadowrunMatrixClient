---
phase: 19
slug: lets-encrypt-bootstrap-renewal
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-10
---

# Phase 19 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | grep-based smoke tests + docker compose config validation |
| **Config file** | `docker-compose.yml`, `nginx.conf` |
| **Quick run command** | `grep 'certbot' docker-compose.yml && grep 'letsencrypt' docker-compose.yml` |
| **Full suite command** | `docker compose config 2>&1 \| tail -5` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `docker compose config 2>&1 | grep -E 'error|Error' | head -5` (config validation)
- **After every plan wave:** Run `docker compose config 2>&1 | tail -5`
- **Before `/gsd:verify-work`:** Full suite must produce no errors
- **Max feedback latency:** ~5 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 19-01-01 | 01 | 1 | TLS-03 | smoke | `grep 'certbot/certbot' docker-compose.yml && grep 'letsencrypt' docker-compose.yml && grep 'acme_webroot' docker-compose.yml` | ✅ exists | ⬜ pending |
| 19-01-02 | 01 | 1 | TLS-01, TLS-02 | smoke | `grep 'listen 443' nginx.conf && grep 'ssl_certificate' nginx.conf && grep '301' nginx.conf` | ✅ exists | ⬜ pending |
| 19-01-03 | 01 | 1 | TLS-01–03 (syntax) | build | `docker compose config 2>&1 \| tail -5` | ✅ exists | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

None — `docker-compose.yml` and `nginx.conf` already exist. Phase 19 edits existing files. No new test infrastructure needed before implementation begins.

*Existing infrastructure covers all phase requirements.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| HTTPS accessible with valid cert (no browser warning) | TLS-01 | Requires real domain + running compose stack + issued cert | `curl -v https://YOUR_DOMAIN` shows valid cert chain |
| HTTP 301 redirect to HTTPS | TLS-02 | Requires running compose stack | `curl -I http://YOUR_DOMAIN` → `301 Moved Permanently` + `Location: https://...` |
| certbot renew dry-run succeeds | TLS-03 | Requires issued cert in volume | `docker compose run --rm certbot renew --dry-run` |
| nginx autoreload after renewal | TLS-03 | Requires observing renewal cycle | Check nginx logs after `certbot renew` — should see `reload` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
