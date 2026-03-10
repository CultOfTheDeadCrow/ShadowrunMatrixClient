---
phase: 20-user-provisioning-deploy-md
verified: 2026-03-10T12:00:00Z
status: passed
score: 16/16 must-haves verified
re_verification: false
gaps: []
human_verification:
  - test: "Run bash scripts/provision-users.sh with a populated scripts/users.txt against a live Synapse container"
    expected: "Each username:password entry creates a Matrix account; blank lines and # comments are skipped; script prints 'Provisioning user: <name>' per valid entry and 'Done.' at the end"
    why_human: "Requires a running docker compose stack with Synapse; cannot invoke register_new_matrix_user in a static code review"
  - test: "Follow DEPLOY.md from Section 1 through Section 12 on a fresh Hetzner CX22"
    expected: "Server reaches production state with all verification curl commands passing (Section 11)"
    why_human: "End-to-end deployment requires live infrastructure; DEPLOY.md correctness is verifiable in code but operator experience requires human execution"
---

# Phase 20: User Provisioning and DEPLOY.md Verification Report

**Phase Goal:** Deliver the bulk user provisioning script and the complete first-deploy guide (DEPLOY.md) so the production instance can be staffed and reproduced by anyone from scratch.
**Verified:** 2026-03-10T12:00:00Z
**Status:** passed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| #  | Truth | Status | Evidence |
|----|-------|--------|----------|
| 1  | `scripts/provision-users.sh` exists and is executable | VERIFIED | File present; `test -x` passes |
| 2  | `bash -n scripts/provision-users.sh` passes syntax check with no errors | VERIFIED | `bash -n` exits 0 |
| 3  | Script reads `scripts/users.txt` and calls `register_new_matrix_user` once per user entry | VERIFIED | Line 4 derives `USERS_FILE`; line 11 `while IFS=: read` loop; line 16 calls `register_new_matrix_user` |
| 4  | Script skips blank lines and comment lines (`#` prefix) | VERIFIED | Lines 12-14: `case "$username" in ''|\#*) continue ;; esac` |
| 5  | Script exits with clear error if `users.txt` not found | VERIFIED | Lines 6-9: `if [ ! -f "$USERS_FILE" ]`; prints to stderr; `exit 1` |
| 6  | `scripts/users.example.txt` exists showing `username:password` format with a comment | VERIFIED | File present; line 1: `# Format: username:password (one per line)` with two example entries |
| 7  | `DEPLOY.md` exists at the repo root | VERIFIED | File present (450 lines) |
| 8  | DEPLOY.md covers Hetzner CX22 provisioning, Cloud Firewall setup (ports 22/80/443), Docker Engine install | VERIFIED | Section 1 (CX22), Section 2 (Firewall, ports 22/80/443), Section 3 (Docker Engine full APT sequence) |
| 9  | DEPLOY.md documents DNS A record requirement and propagation wait before cert issuance | VERIFIED | Section 4 with WARNING callout: DNS must resolve before certbot |
| 10 | DEPLOY.md covers all `secrets/` file population and every `YOUR_*` placeholder in homeserver.yaml.template | VERIFIED | Section 6 (secrets/); Section 8 table covers all 4 YOUR_* placeholders including `signing_key_path`/`log_config` appearances |
| 11 | DEPLOY.md documents the two-phase cert bootstrap in correct order (HTTP-only first, TLS second) | VERIFIED | Section 10: Phase A (HTTP-only + certbot certonly) precedes Phase B (restore TLS + docker compose up) |
| 12 | DEPLOY.md documents `docker compose build` (with env vars) and `docker compose up` | VERIFIED | Section 10 Phase B Step B2: `docker compose build --build-arg ...` then `docker compose up -d` |
| 13 | DEPLOY.md documents user provisioning using `provision-users.sh` | VERIFIED | Section 12: `bash scripts/provision-users.sh` with admin variant |
| 14 | DEPLOY.md contains a verification checklist with curl commands | VERIFIED | Section 11: 8 curl commands covering Synapse, TLS, HTTP redirect, certbot dry-run, .well-known client, .well-known server, sheet service |
| 15 | DEPLOY.md contains a backup section covering Hetzner automated backups and manual snapshots | VERIFIED | Section 13: `### Automated Backups (Hetzner)` and `### Manual Snapshot Before Upgrades` subsections |
| 16 | All critical pitfalls are surfaced as explicit WARNING callouts | VERIFIED | 8 WARNING callouts present: Docker/UFW bypass (§2), DNS propagation (§4), pg_password before first start (§6), ALLOWED_ORIGIN no-trailing-slash (§7), server_name PERMANENT (§8), homeserver.yaml copy before start (§8), LE rate limit/staging (§10), registration_shared_secret placeholder (§12) |

**Score:** 16/16 truths verified

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `scripts/provision-users.sh` | Bulk Matrix user provisioning script using `register_new_matrix_user` | VERIFIED | 24 lines, POSIX sh, executable, full implementation |
| `scripts/users.example.txt` | Format template for `scripts/users.txt` | VERIFIED | 6 lines with format comment and 2 example entries |
| `DEPLOY.md` | Complete first-deploy guide from zero to production | VERIFIED | 450 lines, 13 numbered sections + Prerequisites + Troubleshooting |
| `.gitignore` (modification) | `scripts/users.txt` entry added | VERIFIED | Line 33: `scripts/users.txt` present; `scripts/users.txt` does not exist in working tree |

All artifacts pass all three levels: exists, substantive (not a stub), wired.

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `scripts/provision-users.sh` | `docker compose exec synapse register_new_matrix_user` | shell invocation | WIRED | Line 16: `docker compose exec synapse register_new_matrix_user --config /data/homeserver.yaml --user "$username" --password "$password" --no-admin` |
| `scripts/provision-users.sh` | `scripts/users.txt` | `while IFS=: read` | WIRED | Line 4 derives path; line 11 opens with `done < "$USERS_FILE"`; line 6 checks existence |
| `DEPLOY.md` | `synapse/homeserver.yaml.template` | `YOUR_*` placeholder replacement instructions | WIRED | Section 8 table enumerates all 4 YOUR_* placeholders; signing_key_path and log_config appearances also noted |
| `DEPLOY.md` | `scripts/provision-users.sh` | user provisioning step | WIRED | Section 12: `bash scripts/provision-users.sh` with instructions to copy from users.example.txt |
| `DEPLOY.md` | certbot cert issuance command | two-phase bootstrap | WIRED | Section 10 Phase A Step A2: `certbot certonly --webroot` staging and production variants |

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| USER-01 | 20-01-PLAN | `scripts/provision-users.sh` bulk-creates Matrix accounts via `register_new_matrix_user`; reads from `scripts/users.txt` (gitignored); `scripts/users.example.txt` committed as template | SATISFIED | Script exists, is executable, reads users.txt, calls register_new_matrix_user, example template committed, users.txt gitignored |
| DOCS-01 | 20-02-PLAN | DEPLOY.md step-by-step first-deploy guide covering: Hetzner Cloud Firewall, Docker Engine, DNS, secrets, two-phase cert bootstrap, docker compose build/up, user provisioning, verification checklist | SATISFIED | DEPLOY.md present with all 13 sections; all required topics covered per verification of truths 8-14 above |
| DOCS-02 | 20-02-PLAN | DEPLOY.md includes backup documentation (Hetzner automated backups, manual snapshot before upgrades) | SATISFIED | Section 13 covers both Hetzner Automated Backups and Manual Snapshot Before Upgrades subsections |

No orphaned requirements detected. All three requirement IDs (USER-01, DOCS-01, DOCS-02) are claimed by plans and verified as satisfied.

REQUIREMENTS.md traceability table confirms USER-01, DOCS-01, DOCS-02 mapped to Phase 20 with status Complete.

---

### Anti-Patterns Found

No anti-patterns found in any phase-20 artifacts.

| File | Pattern searched | Result |
|------|-----------------|--------|
| `scripts/provision-users.sh` | TODO/FIXME/HACK/placeholder, `return null`, empty functions | None found |
| `DEPLOY.md` | TODO/FIXME/HACK/coming soon | None found |
| `scripts/provision-users.sh` | console.log-only implementations | Not applicable (shell) |
| `DEPLOY.md` | `docker-compose` (hyphen, v1 syntax) | None found — all commands use `docker compose` v2 |

---

### Human Verification Required

#### 1. Provision-users.sh live execution

**Test:** Create `scripts/users.txt` with 2-3 test entries and 1 comment line. Run `bash scripts/provision-users.sh` against a running `docker compose up` stack.
**Expected:** Each valid user entry produces `Provisioning user: <name>` output; `register_new_matrix_user` creates the account in Synapse; blank lines and `#` comment lines are silently skipped; script exits with `Done.`
**Why human:** Requires a live Synapse container accessible via `docker compose exec synapse`. Cannot verify `register_new_matrix_user` invocation against a real Synapse instance without running infrastructure.

#### 2. DEPLOY.md end-to-end deploy walkthrough

**Test:** Follow DEPLOY.md sequentially on a fresh Hetzner CX22 (Ubuntu 24.04). Execute every command block in order from Section 1 through Section 12.
**Expected:** After Section 12, all Section 11 verification checks pass: `docker compose ps` shows healthy services, all 8 curl commands return expected results (Synapse JSON, valid TLS, HTTP redirect, certbot dry-run, well-known endpoints, sheet service 200).
**Why human:** Live infrastructure required. Two-phase TLS bootstrap, DNS propagation timing, and Let's Encrypt ACME challenge cannot be replicated in static analysis.

---

### Commits Verified

| Commit | Message | Status |
|--------|---------|--------|
| `8d8ee31` | `feat(20-01): add bulk Matrix user provisioning script` | EXISTS in git log |
| `e58b207` | `docs(20-02): write DEPLOY.md first-deploy guide` | EXISTS in git log |

---

## Summary

Phase 20 goal is fully achieved. All 16 must-have truths are verified against the actual codebase:

- `scripts/provision-users.sh` is a complete, executable POSIX sh implementation — no stubs, no placeholders. It correctly reads `users.txt` line-by-line via `IFS=: read`, skips blank and comment lines via a `case` statement, invokes `register_new_matrix_user` with the correct flags, and exits with a clear error if `users.txt` is missing.
- `scripts/users.example.txt` is committed with the correct format header and two example entries.
- `scripts/users.txt` is properly gitignored and not present in the working tree.
- `DEPLOY.md` is a substantive 450-line deployment guide covering all required sections in the specified order. All 8 critical pitfalls from STATE.md appear as explicit `> **WARNING:**` callouts. All 4 `YOUR_*` placeholders from `homeserver.yaml.template` are documented. The two-phase TLS bootstrap is presented in correct order. The verification checklist contains 8 curl commands. The backup section covers both Hetzner automated backups and manual pre-upgrade snapshots.
- All three requirement IDs (USER-01, DOCS-01, DOCS-02) are satisfied with implementation evidence.

Two items are flagged for human verification — both require live infrastructure and cannot be resolved through static analysis. The automated checks give high confidence the implementation is correct.

---

_Verified: 2026-03-10T12:00:00Z_
_Verifier: Claude (gsd-verifier)_
