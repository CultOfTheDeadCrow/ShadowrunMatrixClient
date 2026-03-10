# Phase 20: User Provisioning + DEPLOY.md - Research

**Researched:** 2026-03-10
**Domain:** Shell scripting (Matrix user provisioning), deployment documentation, Hetzner Cloud operations
**Confidence:** HIGH

---

## Summary

Phase 20 has two deliverables: a bulk user provisioning shell script (`scripts/provision-users.sh`) and a comprehensive first-deploy guide (`DEPLOY.md`). Both are pure documentation and scripting work — no new services, no compose changes.

The provisioning script wraps `register_new_matrix_user`, a CLI tool shipped inside the Synapse container. It reads a `scripts/users.txt` file (one username per line) and calls the tool for each entry using the `registration_shared_secret` already present in `homeserver.yaml`. The script is the only mechanism for creating accounts since `enable_registration: false` is locked.

DEPLOY.md must capture every manual step a fresh deployer takes — from Hetzner CX22 provisioning through firewall, Docker install, DNS, secrets population, two-phase cert bootstrap, compose build+up, user provisioning, and verification. It must also cover backup procedures. All critical pitfalls discovered in Phases 16–19 (the proxy_pass no-trailing-slash rule, server_name permanence, POSTGRES_INITDB_ARGS locale, Let's Encrypt rate limit, two-phase bootstrap deadlock) must be surfaced as explicit warnings. The nginx.conf and homeserver.yaml.template already contain `YOUR_DOMAIN` and `YOUR_*` placeholder comments pointing to DEPLOY.md — this phase fulfills that promise.

**Primary recommendation:** Write DEPLOY.md as a single sequential checklist (not narrative prose). Use numbered steps, `code blocks` for every command, and bold WARNING callouts for the permanent/irreversible operations. Write provision-users.sh as a POSIX sh script (not bash) using `register_new_matrix_user` with the `--config` flag pointing to the Synapse container's homeserver.yaml.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| USER-01 | `scripts/provision-users.sh` bulk-creates Matrix accounts via `register_new_matrix_user`; reads from `scripts/users.txt` (gitignored); `scripts/users.example.txt` committed as template showing format | `register_new_matrix_user` ships in the Synapse container; uses `registration_shared_secret` from homeserver.yaml; docker exec pattern established |
| DOCS-01 | `DEPLOY.md` step-by-step first-deploy guide covering: Hetzner Cloud Firewall setup (ports 22/80/443 only), Docker Engine install, DNS A record, `secrets/` population, two-phase cert bootstrap, `docker compose build` with env vars, `docker compose up`, user provisioning, verification checklist | All steps reverse-engineered from Phases 16–19 artifacts; all placeholders and pitfalls documented in STATE.md |
| DOCS-02 | DEPLOY.md includes backup documentation: enable Hetzner automated backups, manual snapshot procedure before upgrades | Hetzner Cloud Console procedure is standard; documented as supplementary section in DEPLOY.md |
</phase_requirements>

---

## Standard Stack

### Core
| Tool | Version | Purpose | Why Standard |
|------|---------|---------|--------------|
| `register_new_matrix_user` | ships with `matrixdotorg/synapse:v1.146.0` | Create Matrix accounts without open registration | Only supported method when `enable_registration: false`; avoids Admin API token complexity |
| POSIX sh | any | provision-users.sh scripting language | Ships on all Linux distros; compatible with busybox inside Alpine containers |
| Docker Engine | latest stable | Container runtime on Hetzner CX22 | Confirmed target per project decisions |
| Hetzner Cloud Firewall | — | Network-level port filtering | Chosen over UFW; Docker bypasses UFW iptables chains |

### Supporting
| Tool | Version | Purpose | When to Use |
|------|---------|---------|-------------|
| `docker exec` | — | Run `register_new_matrix_user` inside Synapse container | Script calls this; Synapse container has the binary |
| `docker compose exec` | — | Alternative to `docker exec` using service name | Preferred in DEPLOY.md for readability; same result |
| Let's Encrypt staging API | — | Test cert issuance without consuming rate limit | Use for all test runs before issuing real cert |
| `certbot certonly --webroot` | latest (certbot/certbot:latest in compose) | Initial cert issuance (one-time manual step) | Two-phase bootstrap — not the renewal loop command |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `register_new_matrix_user` | Synapse Admin API (`POST /_synapse/admin/v1/register`) | Admin API requires a valid admin token — circular chicken-and-egg for first provisioning; `register_new_matrix_user` uses shared secret directly |
| File-per-user provisioning | Synapse SSO / identity provider | Overkill for 8 users; explicitly out of scope |

**Installation:** No new packages. `register_new_matrix_user` is already in the Synapse image.

---

## Architecture Patterns

### Recommended Project Structure

Files created in this phase:
```
scripts/
├── provision-users.sh      # New — bulk provisioning script (gitignored users.txt)
├── users.example.txt       # New — committed template for users.txt format
├── couchdb-entrypoint.sh   # Existing (Phase 16)
└── 99-autoreload.sh        # Existing (Phase 19)
DEPLOY.md                   # New — root of repo
```

### Pattern 1: register_new_matrix_user via docker exec

**What:** Execute the Synapse-bundled registration tool inside the running container, passing the homeserver.yaml config path and reading the `registration_shared_secret`.

**When to use:** Any time a new Matrix account needs creating; the script loops over users.txt entries.

**Command form (called per user by the script):**
```sh
# Source: Synapse docs — register_new_matrix_user usage
docker compose exec synapse register_new_matrix_user \
  --config /data/homeserver.yaml \
  --user "$username" \
  --password "$password" \
  --no-admin
```

The `--config` flag points to the mounted `synapse_data` volume path where the deployer copied homeserver.yaml. The tool reads `registration_shared_secret` from that file automatically.

### Pattern 2: users.txt Format

**What:** One user definition per line; tab or colon separated username and password.

**Example (scripts/users.example.txt):**
```
# Format: username:password (one per line; blank lines and # comments ignored)
shadowrunner:ChangeMe123!
gamemaster:ChangeMe123!
```

The script reads this file, splits each line on `:`, and calls `register_new_matrix_user` once per user. Lines starting with `#` and blank lines are skipped.

### Pattern 3: Two-Phase Cert Bootstrap Sequence

**What:** nginx cannot start without TLS certificates, and certbot cannot issue certificates without nginx serving port 80. Broken by using a temporary HTTP-only nginx config for the first start.

**Exact sequence (must be documented verbatim in DEPLOY.md):**

Phase A — Get the cert:
1. In nginx.conf: comment out the `listen 443 ssl` server block entirely (or use the Phase 18 HTTP-only config as a temporary overlay)
2. `docker compose up -d frontend` — nginx starts on port 80 only
3. Run certbot one-time issuance manually from the certbot container:
   ```sh
   docker compose run --rm certbot certonly --webroot \
     --webroot-path /var/www/certbot \
     -d YOUR_DOMAIN \
     --email YOUR_EMAIL \
     --agree-tos \
     --non-interactive
   ```
   Use `--staging` flag for all test runs.
4. Cert is written to the `letsencrypt` named volume.

Phase B — Enable TLS:
5. Confirm cert exists: `docker compose run --rm certbot ls /etc/letsencrypt/live/YOUR_DOMAIN/`
6. Ensure YOUR_DOMAIN is replaced in nginx.conf (server_name, ssl_certificate paths, well-known JSON)
7. `docker compose build frontend` (bakes current nginx.conf into the image)
8. `docker compose up -d` — full stack starts with TLS

**Critical:** The certbot service renewal loop (already in compose) takes over after initial issuance. Never re-run certbot certonly manually after initial bootstrap.

### Pattern 4: DEPLOY.md Section Order

Deploy docs must follow the actual dependency order of operations:

1. Server provisioning (Hetzner CX22, SSH key)
2. Hetzner Cloud Firewall (ports 22, 80, 443 — before Docker install so Docker doesn't bypass it)
3. Docker Engine install
4. DNS A record (must resolve before cert issuance; propagation wait)
5. Clone repo
6. Populate secrets/ files (couch_user.txt, couch_pw.txt, pg_password.txt)
7. Copy .env.example to .env, fill in VITE_HOMESERVER_URL, VITE_SHEET_SERVICE_URL, ALLOWED_ORIGIN
8. Copy synapse/homeserver.yaml.template, fill in all YOUR_* placeholders
9. Copy homeserver.yaml to the Docker volume mount path
10. Replace YOUR_DOMAIN in nginx.conf
11. Two-phase cert bootstrap (Phase A then Phase B)
12. docker compose build (with env vars) + docker compose up
13. Synapse signing key generation (first start generates automatically — document where it appears)
14. User provisioning (provision-users.sh)
15. Verification checklist
16. Backup documentation

### Anti-Patterns to Avoid

- **Writing DEPLOY.md as prose paragraphs:** Deployers scan; use numbered steps and code blocks.
- **Omitting `--staging` warning for cert issuance:** The 5 certs/domain/week hard limit is a real operational risk. Every cert issuance example must include a staging note.
- **Not warning about server_name permanence:** This is the single most catastrophic misconfiguration — must be a bold WARNING in the homeserver.yaml section.
- **Assuming users.txt format is obvious:** Document the exact format in users.example.txt; the script must silently skip comment lines (common user error is forgetting to strip example lines).
- **Using bash-specific syntax in provision-users.sh:** The script runs via `docker exec` against a busybox/Alpine environment; stick to POSIX sh (`while read` not `for` loops with arrays).
- **Forgetting `--no-admin` flag:** `register_new_matrix_user` defaults differ; explicitly passing `--no-admin` for regular users is safer. Admin users should be a separate explicit step.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Matrix account creation | Custom Admin API token auth flow | `register_new_matrix_user` + `registration_shared_secret` | Shared secret is already configured; Admin API requires an existing admin account to bootstrap |
| Cert issuance | Custom ACME client | certbot (already in compose) | Already wired in Phase 19; webroot challenge fully configured |
| Nginx TLS config | Custom TLS directives from scratch | Copy from existing nginx.conf | TLS config is already correct from Phase 19; DEPLOY.md documents how to fill placeholders, not how to write TLS config |

**Key insight:** All infrastructure already exists from Phases 16–19. Phase 20 is documentation and a thin wrapper script. Nothing should be rebuilt.

---

## Common Pitfalls

### Pitfall 1: server_name permanence not emphasized strongly enough
**What goes wrong:** Deployer uses a test domain, completes setup, then wants to change the domain — requires full data wipe (all users, rooms, messages lost).
**Why it happens:** The restriction is not obvious from the nginx.conf placeholder. homeserver.yaml is the authoritative source of this constraint.
**How to avoid:** DEPLOY.md must have a `> WARNING: PERMANENT` callout immediately before the homeserver.yaml configuration step.
**Warning signs:** Deployer asking "can I change server_name later?" — if they're asking, they haven't been warned clearly enough.

### Pitfall 2: Let's Encrypt rate limit exhaustion
**What goes wrong:** Deployer tests cert issuance multiple times (real cert) and hits the 5 certs/domain/week limit. Production deployment blocked for up to a week.
**Why it happens:** The staging/production distinction is not obvious to newcomers; `--staging` produces a "fake" cert that causes browser warnings so deployers skip it.
**How to avoid:** Document that `--staging` is mandatory for test runs. DEPLOY.md should show the staging command with a note, then show the production command as a separate final step with explicit "only run this once" language.

### Pitfall 3: homeserver.yaml not copied to the volume before first start
**What goes wrong:** Synapse starts with no config or auto-generates a minimal config missing production settings. PostgreSQL config block is absent, Synapse uses SQLite.
**Why it happens:** The template is in the repo but must be manually copied to the Docker volume mount point before first `docker compose up`. This is a non-obvious out-of-band step.
**How to avoid:** DEPLOY.md step must show the exact volume path command. The volume path on a standard Docker install is `/var/lib/docker/volumes/<project>_synapse_data/_data/homeserver.yaml` — document this exact path.

### Pitfall 4: registration_shared_secret not set before user provisioning
**What goes wrong:** `register_new_matrix_user` fails with authentication error.
**Why it happens:** The placeholder `YOUR_REGISTRATION_SHARED_SECRET` in homeserver.yaml.template is sometimes missed because deployers focus on server_name and the database block.
**How to avoid:** DEPLOY.md secrets checklist must list all YOUR_* placeholders explicitly, including `registration_shared_secret`.

### Pitfall 5: postgres data volume initialized before locale flags set
**What goes wrong:** If postgres_data volume has any data from a previous start, `POSTGRES_INITDB_ARGS` are ignored — only used at init. If init happened without correct locale, Synapse refuses to start with a locale error.
**Why it happens:** Developer tested with docker compose up before setting the correct INITDB_ARGS.
**How to avoid:** DEPLOY.md must document that if Synapse fails to start with a locale error, the postgres_data volume must be destroyed and recreated: `docker compose down -v` then re-provision.

### Pitfall 6: ALLOWED_ORIGIN mismatch on sheet-service
**What goes wrong:** Browser console shows CORS errors on sheet API calls; character sheets don't load.
**Why it happens:** `ALLOWED_ORIGIN` in .env must exactly match the frontend origin (protocol + domain, no trailing slash). Common mistake is using `https://YOUR_DOMAIN/` with trailing slash.
**How to avoid:** DEPLOY.md must document the exact format and show a correct example next to an incorrect one.

### Pitfall 7: Two-phase bootstrap order reversed
**What goes wrong:** Deployer runs `docker compose up` before issuing the cert — nginx fails to start because ssl_certificate path doesn't exist in the letsencrypt volume.
**Why it happens:** The two-phase sequence is non-obvious from the nginx.conf alone; the cert paths reference a volume that starts empty.
**How to avoid:** Phase A (issue cert) must come before Phase B (start full stack with TLS) in DEPLOY.md. The section header should call this out explicitly.

---

## Code Examples

Verified patterns from project artifacts:

### provision-users.sh Core Loop
```sh
# Source: Synapse register_new_matrix_user docs + project STATE.md decisions
#!/bin/sh
set -e

USERS_FILE="$(dirname "$0")/users.txt"

if [ ! -f "$USERS_FILE" ]; then
  echo "ERROR: $USERS_FILE not found. Copy users.example.txt to users.txt and populate it." >&2
  exit 1
fi

while IFS=: read -r username password; do
  # Skip blank lines and comments
  case "$username" in
    ''|\#*) continue ;;
  esac
  echo "Provisioning user: $username"
  docker compose exec synapse register_new_matrix_user \
    --config /data/homeserver.yaml \
    --user "$username" \
    --password "$password" \
    --no-admin
done < "$USERS_FILE"

echo "Done."
```

### Verification Commands for DEPLOY.md Checklist
```sh
# Verify stack is healthy
docker compose ps

# Verify Synapse is responding
curl -sf https://YOUR_DOMAIN/_matrix/client/versions | head -c 100

# Verify TLS cert is valid
curl -sI https://YOUR_DOMAIN | grep -i 'HTTP/'

# Verify HTTP redirects to HTTPS
curl -sI http://YOUR_DOMAIN | grep -i 'location'

# Verify certbot dry-run succeeds
docker compose exec certbot certbot renew --dry-run

# Verify .well-known endpoints
curl -sf https://YOUR_DOMAIN/.well-known/matrix/client
curl -sf https://YOUR_DOMAIN/.well-known/matrix/server

# Verify sheet-service is reachable
curl -sf https://YOUR_DOMAIN/sheets/ -o /dev/null -w "%{http_code}"
```

### homeserver.yaml Placeholder Checklist for DEPLOY.md
All `YOUR_*` placeholders in `synapse/homeserver.yaml.template` that must be replaced:
```
YOUR_SERVER_NAME         → your domain (e.g., matrix.example.com) — PERMANENT
YOUR_PUBLIC_BASEURL      → same domain (e.g., matrix.example.com) — PERMANENT
YOUR_PG_PASSWORD         → must match contents of secrets/pg_password.txt
YOUR_REGISTRATION_SHARED_SECRET → strong random string (openssl rand -hex 32)
```
The `YOUR_SERVER_NAME` placeholder also appears in:
- `signing_key_path: "/data/YOUR_SERVER_NAME.signing.key"`
- `log_config: "/data/YOUR_SERVER_NAME.log.config"`

### Hetzner Cloud Firewall Rules
```
Inbound rules:
  TCP  22   (SSH)    — source: 0.0.0.0/0
  TCP  80   (HTTP)   — source: 0.0.0.0/0
  TCP  443  (HTTPS)  — source: 0.0.0.0/0
```
All other inbound blocked by default. Note: Hetzner Cloud Firewall applies at the hypervisor level — Docker cannot bypass it (unlike UFW which Docker's iptables rules bypass).

### Docker Engine Install (Hetzner Ubuntu 22.04/24.04)
```sh
# Remove conflicts
apt-get remove -y docker.io docker-compose docker-doc podman-docker containerd runc 2>/dev/null || true
# Add Docker's official APT repo
apt-get install -y ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `docker-compose` (v1, separate binary) | `docker compose` (v2, plugin) | Docker Engine 20.10+ | DEPLOY.md uses `docker compose` (no hyphen) |
| UFW for port filtering | Hetzner Cloud Firewall | Phase 16 decision | Docker bypasses UFW; cloud firewall is the correct level |
| Synapse SQLite | PostgreSQL | Phase 17 decision | Locale init args required; volume destruction recovery documented |
| `external: true` secrets | `file: ./secrets/name.txt` | Phase 16 decision | No Swarm requirement; works on plain Docker host |
| OCSP stapling | Omit `ssl_stapling` | 2025 (LE discontinued OCSP) | Phase 19 decision; do not add to DEPLOY.md examples |

**Deprecated/outdated:**
- `http2` on nginx `listen` line: deprecated nginx 1.25+; nginx:alpine ships 1.27+; HTTP/2 auto-enabled where supported
- `docker-compose.yml` v2/v3 `version:` key: obsolete in Compose Specification; compose files in this project correctly omit it

---

## Open Questions

1. **homeserver.yaml copy command path on Hetzner**
   - What we know: Docker volume path is `/var/lib/docker/volumes/<project>_synapse_data/_data/` on standard Docker installs; project name defaults to directory name
   - What's unclear: What the deployer will name their clone directory; the project name used in volume name varies
   - Recommendation: DEPLOY.md should show how to find the volume path with `docker volume inspect <project>_synapse_data` and provide the template fill command with a variable substitution example; alternatively, use `docker compose cp` if available

2. **First admin user**
   - What we know: provision-users.sh uses `--no-admin` for all users; homeserver.yaml has no initial admin
   - What's unclear: Whether DEPLOY.md should document creating the first admin user (needed for the Admin Dashboard, Phase 10)
   - Recommendation: Document admin user creation as a separate step after provisioning: run provision-users.sh once, then re-run for the admin user omitting `--no-admin` (or add a `--admin` flag path in the script for one user)

3. **Synapse signing key and log config auto-generation**
   - What we know: On first start Synapse generates `YOUR_SERVER_NAME.signing.key` and `YOUR_SERVER_NAME.log.config` in the data volume automatically
   - What's unclear: Whether the deployer needs to take any action (they don't) or whether the generated filenames cause confusion if placeholders weren't replaced
   - Recommendation: Document as a note in DEPLOY.md — "Synapse auto-generates these files on first start. If your server_name is set correctly, no action needed."

---

## Validation Architecture

> `workflow.nyquist_validation` is not set in .planning/config.json — key is absent, treating as enabled.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None detected (shell scripts only; no test framework in project) |
| Config file | none — not applicable |
| Quick run command | `bash -n scripts/provision-users.sh` (syntax check only) |
| Full suite command | Manual end-to-end test against staging stack |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| USER-01 | provision-users.sh runs without error when users.txt populated | manual | `bash -n scripts/provision-users.sh && echo SYNTAX OK` | Wave 0 (file does not exist yet) |
| USER-01 | users.example.txt shows correct format | manual | `test -f scripts/users.example.txt && echo FOUND` | Wave 0 |
| DOCS-01 | DEPLOY.md exists and covers all required sections | manual | `test -f DEPLOY.md && echo FOUND` | Wave 0 |
| DOCS-02 | DEPLOY.md includes backup section | manual | `grep -q "backup" DEPLOY.md && echo FOUND` | Wave 0 |

### Sampling Rate
- **Per task commit:** `bash -n scripts/provision-users.sh` (syntax check) + `test -f DEPLOY.md`
- **Per wave merge:** All file existence checks above
- **Phase gate:** Manual review of DEPLOY.md completeness before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `scripts/provision-users.sh` — Wave 0 artifact; does not exist yet
- [ ] `scripts/users.example.txt` — Wave 0 artifact; does not exist yet
- [ ] `DEPLOY.md` — Wave 0 artifact; does not exist yet

---

## Sources

### Primary (HIGH confidence)
- Project source files: `docker-compose.yml`, `nginx.conf`, `synapse/homeserver.yaml.template`, `Containerfile`, `scripts/99-autoreload.sh`, `scripts/couchdb-entrypoint.sh`, `secrets/*.txt.example`, `.env.example` — current state of all infrastructure after Phases 16–19
- `.planning/STATE.md` — all locked decisions, critical pitfalls, and phase ordering rationale
- `.planning/REQUIREMENTS.md` — exact requirement text for USER-01, DOCS-01, DOCS-02
- `.planning/phases/19-lets-encrypt-bootstrap-renewal/19-01-PLAN.md` — exact two-phase bootstrap sequence
- `.planning/phases/19-lets-encrypt-bootstrap-renewal/19-01-SUMMARY.md` — confirmed decisions from Phase 19 execution

### Secondary (MEDIUM confidence)
- Synapse documentation pattern for `register_new_matrix_user` — standard Synapse provisioning approach, verified against existing `homeserver.yaml.template` which already has `registration_shared_secret` and `enable_registration: false`
- Docker Engine install procedure — standard Ubuntu procedure from official Docker docs pattern; current as of 2026

### Tertiary (LOW confidence)
- Hetzner Cloud Console backup/snapshot procedure — well-known Hetzner feature; described from general knowledge; planner should verify exact console navigation in Hetzner docs if step-by-step detail needed

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all tooling confirmed present in existing project artifacts
- Architecture: HIGH — all patterns derived from already-executed Phase 16–19 plans
- Pitfalls: HIGH — all pitfalls documented in STATE.md from live execution experience
- Hetzner backup procedure: LOW — general knowledge, not verified against current Hetzner console UI

**Research date:** 2026-03-10
**Valid until:** 2026-06-10 (stable — shell scripting + Docker/nginx patterns; only Let's Encrypt API changes could invalidate)
