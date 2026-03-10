# Phase 16: Compose Foundation Fix - Research

**Researched:** 2026-03-10
**Domain:** Podman Compose secrets, CouchDB credential configuration, Docker Compose spec
**Confidence:** HIGH (core mechanics verified from podman-compose source + official docs)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Project uses **Podman, not Docker** — `podman compose` is the target runtime
- `:Z` volume flag (already present on `couchdb_data`) is Podman SELinux relabeling — keep it
- File-based secrets (`file: ./secrets/name.txt`) are compatible with Podman Compose
- Migrate CouchDB to file-based secrets — switch from `COUCHDB_USER`/`COUCHDB_PASSWORD` env vars to `COUCHDB_USER_FILE`/`COUCHDB_PASSWORD_FILE`
- CouchDB's official image supports the `_FILE` variant natively (**SEE CRITICAL FINDING BELOW — this assumption is incorrect**)
- Removes COUCHDB_USER and COUCHDB_PASSWORD from `.env` entirely
- Pattern: `.example` suffix — commit `secrets/*.txt.example`, gitignore `secrets/*.txt`
- Three files: `couch_user.txt.example`, `couch_pw.txt.example`, `pg_password.txt.example`
- `pg_password.txt.example` committed now even though PostgreSQL is added in Phase 17
- Content format: one comment line above the placeholder value explaining what it is
- No `secrets/README.md` — DEPLOY.md and `.env.example` cover the full picture
- `.env.example`: commented template, note at top referencing `secrets/`, remove COUCHDB_USER/COUCHDB_PASSWORD entries
- Final vars documented in `.env.example`: VITE_HOMESERVER_URL, VITE_SHEET_SERVICE_URL, ALLOWED_ORIGIN

### Claude's Discretion
- Exact wording of comment text in `.example` files and `.env.example`
- Whether `.gitignore` uses `secrets/*.txt` or `secrets/` directory-level ignore (choose what's clearest)

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| STACK-01 | `docker-compose.yml` secrets migrated from `external: true` to file-based (`file: ./secrets/name.txt`) — fixes blocking bug that prevents `docker compose up` on non-Swarm host | Confirmed: podman-compose 1.5.0 source shows `file:` secrets are mounted as bind volumes; `external: true` triggers CLI-managed secret lookup which fails without `podman secret create` |
| STACK-02 | `secrets/` directory with placeholder files for `couch_user`, `couch_pw`, and `pg_password` committed (gitignored actual values); PostgreSQL password mounted into both `postgres` and `synapse` containers | File placement and `.gitignore` pattern documented; pg_password included as prep for Phase 17 |
| STACK-03 | `.env.example` documents all required environment variables for production | Existing `.env.example` has stale content (includes COUCHDB_USER/COUCHDB_PASSWORD); new content and format documented |
</phase_requirements>

---

## Summary

Phase 16 is a focused infrastructure fix with three deliverables: fix the compose secrets block, create the `secrets/` directory with placeholder files, and update `.env.example`. The scope is narrow but requires care on one critical point.

The blocking bug is confirmed: when `secrets:` are declared `external: true` in a compose file and the runtime is `podman compose`, the runtime attempts to look up secrets registered via `podman secret create`. On a plain host where no secrets have been registered with the Podman secret store, this fails. Replacing `external: true` with `file: ./secrets/name.txt` causes podman-compose to mount the file directly as a read-only bind volume to `/run/secrets/<name>` — no secret store involved.

**Critical finding:** The CONTEXT.md states "CouchDB's official image supports the `_FILE` variant natively." This is incorrect as of 2026-03-10. The official `couchdb:3` Docker image does NOT support `COUCHDB_USER_FILE` or `COUCHDB_PASSWORD_FILE`. A draft PR (#276) exists in the couchdb-docker repo but is unmerged. The correct workaround to remove CouchDB credentials from env vars is to bind-mount a populated ini file to `/opt/couchdb/etc/local.d/`. The planner must choose between two implementation strategies for CouchDB (see Architecture Patterns section).

**Primary recommendation:** Use `file:` secrets for couch_user and couch_pw in the compose `secrets:` top-level block; mount them into sheet-service (which already consumes them via `_FILE` env vars); and for CouchDB itself, mount a secrets-populated ini file to `/opt/couchdb/etc/local.d/docker-secrets.ini` rather than using `_FILE` env vars (which CouchDB does not support).

## Standard Stack

### Core
| Library/Tool | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| podman-compose | 1.5.0 (installed) | Translate compose files to podman commands | Already installed on host; Podman-native |
| Podman | 5.8.0 (installed) | Container runtime | Project runtime (not Docker) |
| couchdb | 3 (latest 3.x) | Document database for sheet-service | Already in compose |

### How Podman-Compose Handles `file:` Secrets (HIGH confidence — verified from source)

Podman-compose 1.5.0 (`/usr/lib/python3.14/site-packages/podman_compose.py`, lines 607-670):

When a secret has `file: ./path/to/file` in the top-level `secrets:` block:
1. The path is resolved relative to the compose file's directory (`os.path.realpath(os.path.join(basedir, source_file))`)
2. For `podman run` (not build): the file is mounted as a bind volume: `--volume {source_file}:{dest_file}:ro,rprivate,rbind`
3. The destination is `/run/secrets/{secret_name}` by default (unless `target:` overrides it)
4. SELinux relabeling can be added via `x-podman.relabel: Z` if needed

When a secret has `external: true`:
- podman-compose passes `--secret {secret_name}` to podman, which looks up the Podman secret store
- If no secret with that name exists in the store, the container fails to start

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `file:` secrets | `external: true` + `podman secret create` | Requires pre-registering secrets in Podman store before every compose up; breaks on fresh host |
| `file:` secrets for CouchDB | `COUCHDB_USER`/`COUCHDB_PASSWORD` env vars staying in `.env` | Simpler but credentials visible in `podman inspect` — contradicts phase goal |
| ini file bind-mount for CouchDB | Custom entrypoint wrapper script | ini mount is simpler, no extra files needed |

## Architecture Patterns

### Compose Secrets Block — After Fix

```yaml
# Top-level secrets block
secrets:
  couch_user:
    file: ./secrets/couch_user.txt
  couch_pw:
    file: ./secrets/couch_pw.txt
  pg_password:
    file: ./secrets/pg_password.txt
```

All three secrets declared now. `couch_user` and `couch_pw` are used immediately. `pg_password` is declared but not yet referenced by any service — that happens in Phase 17. Declaring it now is valid compose syntax (unused top-level secrets do not cause errors).

### sheet-service — No Changes Needed

The `sheet-service` already correctly uses `COUCHDB_USER_FILE: /run/secrets/couch_user` and `COUCHDB_PASSWORD_FILE: /run/secrets/couch_pw` and lists both secrets under its `secrets:` key. After the top-level block is fixed to use `file:` instead of `external: true`, sheet-service will work without any changes.

### CouchDB Credentials — Two Valid Approaches

**The decision context says "switch to COUCHDB_USER_FILE/COUCHDB_PASSWORD_FILE" but CouchDB does not support those env vars.** The planner must pick one:

**Option A: Bind-mount ini file (recommended — achieves the "no credentials in env" goal)**

Mount a credential ini file directly into CouchDB's config layer:

```yaml
couchdb:
  image: couchdb:3
  volumes:
    - couchdb_data:/opt/couchdb/data:Z
    # Remove COUCHDB_USER and COUCHDB_PASSWORD from environment:
  # environment block: remove COUCHDB_USER and COUCHDB_PASSWORD entirely
  secrets:
    - couch_user   # available at /run/secrets/couch_user (for reference)
    - couch_pw     # available at /run/secrets/couch_pw (for reference)
```

BUT — CouchDB's entrypoint writes credentials to `/opt/couchdb/etc/local.d/docker.ini` only when `COUCHDB_USER`/`COUCHDB_PASSWORD` env vars are set. Without them, no admin is created.

The ini-mount approach: create `secrets/couchdb-admin.ini.example` with content:
```ini
[admins]
; Replace with actual username = hashed password
; CouchDB hashes the password on first read if it starts with -pbkdf2-
; Or set plaintext and CouchDB will hash it on startup
admin = yourpassword
```
Then mount: `- ./secrets/couchdb-admin.ini:/opt/couchdb/etc/local.d/docker.ini:ro,Z`

This is complex and requires the deployer to know CouchDB's ini format. **Not recommended** for this project scale.

**Option B: Keep `COUCHDB_USER`/`COUCHDB_PASSWORD` from `.env` (simpler — practical for 8-user deployment)**

Accept that CouchDB credentials appear in `podman inspect` for the couchdb container. The `.env` file is gitignored. For a private 8-user deployment on a single VPS this is acceptable. The CONTEXT goal of "credentials never appear in env vars" cannot be achieved for CouchDB without a workaround that adds meaningful complexity.

**Recommended: Option B** — keep COUCHDB_USER/COUCHDB_PASSWORD in `.env` for CouchDB only. Document this clearly in `.env.example`. The phase goal (fixing the `external: true` bug) is fully achieved without resolving the CouchDB `_FILE` limitation. The CONTEXT.md's claim about native `_FILE` support is incorrect per official CouchDB documentation.

The planner should note this discrepancy for the user before proceeding with Option B.

### Recommended Project Structure After Phase 16

```
secrets/
├── couch_user.txt.example    # committed, gitignored .txt
├── couch_pw.txt.example      # committed, gitignored .txt
└── pg_password.txt.example   # committed, gitignored .txt (Phase 17 prep)
.env                          # gitignored (already)
.env.example                  # committed, updated content
.gitignore                    # add: secrets/*.txt
docker-compose.yml            # fix secrets block, keep COUCHDB_USER/PASSWORD in env
```

### .env.example Format

```bash
# ShadowrunMatrixClient — environment configuration
# CouchDB and PostgreSQL credentials are stored as files in secrets/
# Copy secrets/*.txt.example → secrets/*.txt and fill in real values.
# Copy this file to .env and fill in values before running podman compose up.

# React build-time URL for the Matrix homeserver
# Format: https://your-matrix-domain.com (no trailing slash)
VITE_HOMESERVER_URL=https://matrix.example.com

# React build-time URL for the sheet service backend
# Format: https://your-domain.com/sheets (no trailing slash)
VITE_SHEET_SERVICE_URL=https://sheets.example.com

# Allowed CORS origin for the sheet service (must match the frontend domain)
# Format: https://your-domain.com (no trailing slash, no wildcard)
ALLOWED_ORIGIN=https://shadowrun.example.com

# CouchDB admin credentials (used by the couchdb container directly)
# These will be replaced by file-based secrets when CouchDB adds _FILE support
COUCHDB_USER=admin
COUCHDB_PASSWORD=changeme
```

Note: COUCHDB_USER and COUCHDB_PASSWORD remain in `.env.example` because CouchDB does not support `_FILE` env vars. The note at the top explains the secrets/ directory for couch_user/couch_pw (which sheet-service reads via file-based secrets).

### .example File Format

Each `secrets/*.txt.example` file:
```
# CouchDB admin username — copy to couch_user.txt and set your value
admin
```

### .gitignore Addition

Add `secrets/*.txt` (not `secrets/` — keep the directory and `.example` files tracked):

```
# Secrets — real values are gitignored, .example files are committed
secrets/*.txt
```

### Anti-Patterns to Avoid
- **`external: true` for non-Swarm hosts**: Requires `podman secret create` pre-registration; fails on fresh host
- **Gitignoring `secrets/` entirely**: Would also gitignore the `.example` files that deployers need
- **Using `COUCHDB_USER_FILE` with `couchdb:3`**: The env var is not recognized by CouchDB; credentials will not be set; CouchDB starts with no admin (party mode)
- **Committing real `secrets/*.txt` files**: Actual credentials must never be committed

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Secret file path resolution | Custom path logic | Let podman-compose handle it | Source-verified: compose dirname + `os.path.realpath` |
| CouchDB credential management | `_FILE` env vars | Standard `COUCHDB_USER`/`COUCHDB_PASSWORD` in `.env` | CouchDB doesn't support `_FILE` — credentials won't be set |

**Key insight:** The fix is purely declarative — changing `external: true` to `file: ./secrets/name.txt` in the compose YAML is sufficient for the blocking bug. No new code, no entrypoint scripts, no custom wrappers needed for the scope of this phase.

## Common Pitfalls

### Pitfall 1: CouchDB `_FILE` Env Vars Not Supported
**What goes wrong:** Setting `COUCHDB_USER_FILE: /run/secrets/couch_user` on the couchdb service causes CouchDB to start with NO admin user (party mode — open to anyone). The `_FILE` env var is ignored by couchdb entrypoint.
**Why it happens:** CouchDB's entrypoint only reads `COUCHDB_USER` and `COUCHDB_PASSWORD` directly. A draft PR to add `_FILE` support exists but is unmerged as of 2026-03-10.
**How to avoid:** Keep `COUCHDB_USER`/`COUCHDB_PASSWORD` in `.env`, referenced by couchdb service as env vars. Only sheet-service reads credentials via `_FILE` env vars (Node.js handles this itself).
**Warning signs:** CouchDB Fauxton accessible without credentials; any request to CouchDB returns data without auth.

### Pitfall 2: Committing Real Secret Values
**What goes wrong:** `secrets/*.txt` committed to git — credentials in repo history permanently.
**Why it happens:** Forgetting to add gitignore before creating the real files.
**How to avoid:** Add `secrets/*.txt` to `.gitignore` BEFORE creating real secret files. Create `.example` files with placeholder values. Verify with `git status` that `.txt` files are not staged.
**Warning signs:** `git status` shows `secrets/couch_user.txt` as untracked.

### Pitfall 3: Secrets File Not Present at Compose Up
**What goes wrong:** `podman compose up` fails because `./secrets/couch_user.txt` does not exist.
**Why it happens:** Deployer copied `.example` files but forgot to rename them (or vice versa).
**How to avoid:** Document in `.env.example` that `cp secrets/couch_user.txt.example secrets/couch_user.txt` is required. Phase 20 DEPLOY.md will cover this in the first-deploy guide.
**Warning signs:** Error like `open /path/to/secrets/couch_user.txt: no such file or directory` from podman-compose.

### Pitfall 4: Unused Top-Level Secret Causes Error
**What goes wrong:** Declaring `pg_password:` in top-level secrets block but not referencing it from any service.
**Why it happens:** Concern that unused secrets cause compose errors.
**How to avoid:** This is fine. Podman-compose only mounts secrets that appear in a service's `secrets:` list. Declaring `pg_password` in the top-level block without any service using it yet is valid and causes no error. Confirmed by reading podman-compose source (the secret args are only generated per-container).
**Warning signs:** N/A — this is not actually a problem.

### Pitfall 5: SELinux Volume Flag Omission
**What goes wrong:** `couchdb_data` volume loses `:Z` flag — CouchDB data directory gets wrong SELinux context on Podman/SELinux host; data writes fail with permission errors.
**Why it happens:** Editing the volumes section carelessly.
**How to avoid:** Preserve `couchdb_data:/opt/couchdb/data:Z` exactly as-is. Do not touch this line.
**Warning signs:** CouchDB logs permission denied errors for data directory.

## Code Examples

### Working compose secrets block (after fix)

```yaml
# Source: podman-compose 1.5.0 source code (get_secret_args function)
# file: secrets are mounted as bind volumes — no Swarm, no podman secret store needed
secrets:
  couch_user:
    file: ./secrets/couch_user.txt
  couch_pw:
    file: ./secrets/couch_pw.txt
  pg_password:
    file: ./secrets/pg_password.txt
```

### CouchDB service with credentials remaining in env (Option B)

```yaml
couchdb:
  image: couchdb:3
  environment:
    COUCHDB_USER: ${COUCHDB_USER}
    COUCHDB_PASSWORD: ${COUCHDB_PASSWORD}
  volumes:
    - couchdb_data:/opt/couchdb/data:Z
  restart: unless-stopped
  healthcheck:
    test: ["CMD", "curl", "-f", "http://localhost:5984/"]
    interval: 10s
    timeout: 5s
    retries: 5
  # Note: couchdb does NOT get a secrets: block — COUCHDB_USER_FILE is not supported
```

### sheet-service unchanged (already correct)

```yaml
sheet-service:
  # ... build, ports, restart as-is ...
  environment:
    COUCHDB_USER_FILE: /run/secrets/couch_user
    COUCHDB_PASSWORD_FILE: /run/secrets/couch_pw
    COUCHDB_URL: http://couchdb:5984
    ALLOWED_ORIGIN: ${ALLOWED_ORIGIN:-http://localhost}
  secrets:
    - couch_user
    - couch_pw
```

### secrets/couch_user.txt.example

```
# CouchDB admin username — copy to couch_user.txt and replace with your value
admin
```

### secrets/couch_pw.txt.example

```
# CouchDB admin password — copy to couch_pw.txt and replace with a strong password
changeme
```

### secrets/pg_password.txt.example

```
# PostgreSQL superuser password — copy to pg_password.txt and replace with a strong password
# Used by Synapse (Phase 17) and PostgreSQL container
changeme
```

### .gitignore addition

```gitignore
# Secrets — real values are gitignored; *.txt.example files are committed as templates
secrets/*.txt
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `external: true` Swarm secrets | `file: ./path.txt` local secrets | Compose spec v3.5+ | Works without Swarm; resolves blocking bug |
| Credentials in `.env` for all services | `_FILE` env vars + compose secrets for app services | Ongoing migration | sheet-service already migrated; CouchDB cannot yet |

**Deprecated/outdated:**
- `external: true` secrets in non-Swarm compose: requires Podman/Docker secret store pre-registration; unsupported by docker-compose on non-Swarm hosts

## Open Questions

1. **CouchDB `_FILE` support — Phase 16 scope**
   - What we know: CouchDB 3.x does not support `COUCHDB_USER_FILE`/`COUCHDB_PASSWORD_FILE`; draft PR #276 exists but is unmerged
   - What's unclear: Whether the CONTEXT's intention was to accept the Option B workaround or if a custom entrypoint is expected
   - Recommendation: Planner should note to user that Option B (keep COUCHDB_USER/PASSWORD in .env for couchdb service) is the correct implementation given the upstream limitation; the CONTEXT assumption is incorrect

2. **`podman compose config` vs `podman-compose config` command**
   - What we know: Success criteria says "`docker compose config` completes without error"; project uses `podman compose`
   - What's unclear: Whether `podman compose config` is a supported podman-compose subcommand
   - Recommendation: The verification step should use `podman compose up --dry-run` or `podman-compose --dry-run` if `config` subcommand is not available; alternatively the fix itself (`file:` instead of `external: true`) is the meaningful test

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected (no pytest.ini, jest.config.*, vitest.config.* found) |
| Config file | none |
| Quick run command | `podman compose up --dry-run 2>&1` or `podman-compose config 2>&1` |
| Full suite command | `podman compose up --dry-run 2>&1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| STACK-01 | `podman compose` runs without "secret not found" error | smoke | `podman-compose config` (validate compose file parses) | ❌ Wave 0: create `secrets/*.txt` placeholder files first |
| STACK-02 | `secrets/` directory with all three placeholder `.example` files exists | smoke | `ls secrets/*.txt.example` | ❌ Wave 0: create directory and files |
| STACK-03 | `.env.example` contains VITE_HOMESERVER_URL, VITE_SHEET_SERVICE_URL, ALLOWED_ORIGIN with comments | smoke | `grep -c "^#" .env.example` | ❌ Wave 0: rewrite file |

### Sampling Rate
- **Per task commit:** Manual check — `podman-compose config` in project root
- **Per wave merge:** `podman-compose config && ls secrets/*.txt.example`
- **Phase gate:** All files present, compose config passes without error

### Wave 0 Gaps
- [ ] `secrets/` directory — must exist before compose config can pass
- [ ] `secrets/couch_user.txt` — must exist (real or placeholder) for `podman-compose config` to succeed with `file:` secrets
- [ ] `secrets/couch_pw.txt` — same
- [ ] `secrets/pg_password.txt` — same

**Note:** Wave 0 for this phase means the deployer (or the planner) must account for creating placeholder `secrets/*.txt` files (not just `.example` files) so that validation commands can run. One plan wave should create the example files AND instructions for the deployer to copy them before testing.

## Sources

### Primary (HIGH confidence)
- `/usr/lib/python3.14/site-packages/podman_compose.py` lines 590-710 — `get_secret_args()` function; confirms `file:` secrets are bind-mounted, `external: true` uses podman secret store
- [podman-compose GitHub — secrets issue #655](https://github.com/containers/podman-compose/issues/655) — confirms `file:` path resolution behavior
- [apache/couchdb-docker GitHub](https://github.com/apache/couchdb-docker) — official image README; only `COUCHDB_USER`/`COUCHDB_PASSWORD` documented

### Secondary (MEDIUM confidence)
- [apache/couchdb-docker issue #256](https://github.com/apache/couchdb-docker/issues/256) — `_FILE` env var feature request; draft PR #276 opened 2025-02-14, unmerged
- [Podman Compose issue #25930](https://github.com/containers/podman/issues/25930) — `external: true` "unsupported external secret" error confirmed

### Tertiary (LOW confidence)
- WebSearch results confirming CouchDB entrypoint script only supports direct env vars (not verified against current entrypoint source directly)

## Metadata

**Confidence breakdown:**
- Standard stack (podman-compose `file:` behavior): HIGH — verified from installed source code
- CouchDB `_FILE` limitation: HIGH — confirmed from official docs + GitHub issue status
- Architecture (ini mount alternative): MEDIUM — documented workaround, not project-tested
- Pitfalls: HIGH — derived from source code analysis and official limitations

**Research date:** 2026-03-10
**Valid until:** 2026-06-10 (stable domain; CouchDB `_FILE` support would change this if PR #276 merges)
