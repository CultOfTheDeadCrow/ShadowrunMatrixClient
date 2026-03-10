# Phase 17: Synapse & PostgreSQL in Compose - Research

**Researched:** 2026-03-10
**Domain:** Synapse Matrix homeserver Docker configuration, PostgreSQL Compose integration, homeserver.yaml production settings
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| SYN-01 | Synapse added to `docker-compose.yml` (`matrixdotorg/synapse:v1.146.0`) with persistent `synapse_data` named volume and no host port binding | Confirmed: official Docker image uses named volume at `/data`; `SYNAPSE_CONFIG_PATH=/data/homeserver.yaml` is standard; no host port needed because nginx (Phase 18) proxies internally |
| SYN-02 | PostgreSQL added with `POSTGRES_INITDB_ARGS: "--encoding=UTF8 --lc-collate=C --lc-ctype=C"` | Confirmed: official postgres image supports `POSTGRES_INITDB_ARGS`; Synapse docs explicitly require C locale or startup fails; `POSTGRES_PASSWORD_FILE` is supported natively |
| SYN-03 | `homeserver.yaml.template` committed with all production settings | Confirmed: template must live inside the `synapse_data` volume at `/data/homeserver.yaml` on first start; required fields documented from official Synapse config reference |
| SYN-04 | Synapse healthcheck configured (`/_matrix/client/versions` endpoint) | Confirmed: Synapse has both `/health` (simpler, recommended) and `/_matrix/client/versions` (Matrix client API endpoint); success criteria explicitly requires `/_matrix/client/versions` |
| SYN-05 | `SYNAPSE_INTERNAL_URL` env var wired to sheet-service | Confirmed from source: `sheet-service/src/auth.js` reads `process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008'`; needs `http://synapse:8008` as compose service name |

</phase_requirements>

---

## Summary

Phase 17 adds two new services to `docker-compose.yml` — Synapse (Matrix homeserver) and PostgreSQL — and commits a `homeserver.yaml.template` that captures all production settings before first deploy. The phase is largely declarative: write compose YAML and a config template file. The biggest risk area is the first-run bootstrapping of `homeserver.yaml` into the `synapse_data` volume, and the permanent nature of `server_name` and `public_baseurl`.

The `homeserver.yaml.template` is a repo-committed file with placeholder values (e.g. `YOUR_SERVER_NAME`, `YOUR_PUBLIC_BASEURL`) that a deployer must copy into the `synapse_data` volume and fill in before the first `podman compose up`. The template itself does not use `envsubst` or any runtime substitution — it is a static template that documents every required setting, and the deployer fills it in manually as part of the DEPLOY.md procedure (Phase 20). This approach avoids entrypoint complexity and keeps secrets out of env vars.

PostgreSQL is configured with the mandatory C locale (`--lc-collate=C --lc-ctype=C --encoding=UTF8`) via `POSTGRES_INITDB_ARGS`. The PostgreSQL password is already pre-provisioned via the `pg_password` secret declared in Phase 16. Both the `postgres` service and the `synapse` service's `homeserver.yaml` database block reference this password. The `POSTGRES_PASSWORD_FILE` env var on the postgres container, and the plain password in the Synapse `homeserver.yaml` (which lives in the gitignored named volume) is the correct pattern.

**Primary recommendation:** Add `synapse` and `postgres` services to compose; store `homeserver.yaml.template` in the repo at `./synapse/homeserver.yaml.template`; deploy instructions (Phase 20) handle copying it into the volume. Wire `SYNAPSE_INTERNAL_URL: http://synapse:8008` into sheet-service.

---

## Standard Stack

### Core
| Library/Tool | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrixdotorg/synapse | v1.146.0 | Matrix homeserver | Pinned in requirements SYN-01 |
| postgres | 16-alpine | Relational DB for Synapse | Official Synapse recommendation; alpine for size; 16 is current LTS |
| psycopg2 | (bundled in Synapse image) | Python PostgreSQL driver | Required by Synapse for PostgreSQL connections; already in official image |

### Supporting
| Library/Tool | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| curl | (in Synapse image) | Healthcheck command | Already bundled in matrixdotorg/synapse image for healthcheck use |
| pg_isready | (in postgres image) | PostgreSQL healthcheck | Built into official postgres images; more reliable than curl for DB readiness |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `postgres:16-alpine` | `postgres:15-alpine` | Either works; 16 is current LTS; no Synapse version-specific requirement |
| Named volume `synapse_data` | Bind mount `./synapse/data` | Named volume is standard Docker pattern; bind mount is easier to inspect but needs correct permissions on Podman SELinux host |
| `POSTGRES_PASSWORD_FILE` | `POSTGRES_PASSWORD: ${PG_PASSWORD}` in env | `_FILE` variant is cleaner; keeps password out of `podman inspect` env; PostgreSQL official image supports it natively (confirmed) |
| `/_matrix/client/versions` healthcheck | `/health` healthcheck | `/health` is simpler and debug-logged (less noise); but success criteria specifies `/_matrix/client/versions`; use what success criteria says |

**Installation:** No new packages. Compose services only.

---

## Architecture Patterns

### Recommended Project Structure After Phase 17

```
docker-compose.yml         # + synapse and postgres services
synapse/
└── homeserver.yaml.template  # committed; deployer copies to synapse_data volume
secrets/
├── pg_password.txt.example   # already exists (Phase 16)
└── pg_password.txt           # gitignored, real value for local use
```

### Pattern 1: Synapse Service Definition (No Host Port)

**What:** Synapse container reads config from named volume; no port exposed to host since nginx proxies internally in Phase 18.
**When to use:** All Phase 17 Synapse wiring.

```yaml
# Source: Official Synapse docker README + contrib/docker/docker-compose.yml
synapse:
  image: matrixdotorg/synapse:v1.146.0
  restart: unless-stopped
  environment:
    SYNAPSE_CONFIG_PATH: /data/homeserver.yaml
  volumes:
    - synapse_data:/data
  depends_on:
    postgres:
      condition: service_healthy
  healthcheck:
    test: ["CMD", "curl", "-fSs", "http://localhost:8008/_matrix/client/versions"]
    interval: 30s
    timeout: 10s
    retries: 5
    start_period: 60s
```

Key points:
- No `ports:` block — Synapse is internal only; nginx proxies to it in Phase 18
- `depends_on: postgres: condition: service_healthy` ensures PostgreSQL is ready before Synapse starts (Synapse does NOT retry on DB connection failure)
- `start_period: 60s` is important — Synapse takes longer than 5s to initialize on first run while it creates DB tables
- `:Z` SELinux flag is NOT needed on named volumes (only bind mounts need `:Z` on Podman/SELinux)

### Pattern 2: PostgreSQL Service Definition

**What:** PostgreSQL with correct Synapse-required locale via POSTGRES_INITDB_ARGS, password from file-based secret.
**When to use:** Phase 17 PostgreSQL addition.

```yaml
# Source: Official postgres Docker image docs + Synapse postgres.html
postgres:
  image: postgres:16-alpine
  restart: unless-stopped
  environment:
    POSTGRES_USER: synapse
    POSTGRES_DB: synapse
    POSTGRES_PASSWORD_FILE: /run/secrets/pg_password
    POSTGRES_INITDB_ARGS: "--encoding=UTF8 --lc-collate=C --lc-ctype=C"
  volumes:
    - postgres_data:/var/lib/postgresql/data
  secrets:
    - pg_password
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U synapse"]
    interval: 10s
    timeout: 5s
    retries: 10
```

Key points:
- `POSTGRES_INITDB_ARGS` is applied only on **first init** (when data volume is empty). If the volume already exists with wrong locale, you must wipe it.
- `POSTGRES_PASSWORD_FILE: /run/secrets/pg_password` — official postgres image natively supports `_FILE` suffix for POSTGRES_PASSWORD (confirmed from docker-library docs)
- `pg_isready -U synapse` healthcheck is reliable and built in; no curl needed
- No `ports:` — PostgreSQL is internal only; no external access needed

### Pattern 3: homeserver.yaml.template Structure

**What:** A static YAML template committed to the repo. Deployer fills in placeholders before copying into the `synapse_data` volume.
**When to use:** As the only runtime config mechanism — no envsubst, no entrypoint script.

```yaml
# Source: Synapse config documentation + STATE.md decisions
# See: https://matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html

server_name: "YOUR_SERVER_NAME"
public_baseurl: "https://YOUR_PUBLIC_BASEURL/"

pid_file: /data/homeserver.pid

listeners:
  - port: 8008
    tls: false
    type: http
    x_forwarded: true
    bind_addresses: ['::']
    resources:
      - names: [client, federation]
        compress: false

database:
  name: psycopg2
  args:
    user: synapse
    password: "YOUR_PG_PASSWORD"
    database: synapse
    host: postgres
    port: 5432
    cp_min: 5
    cp_max: 10

media_store_path: /data/media_store
signing_key_path: /data/YOUR_SERVER_NAME.signing.key
log_config: /data/YOUR_SERVER_NAME.log.config

enable_registration: false
registration_shared_secret: "YOUR_REGISTRATION_SHARED_SECRET"

rc_message:
  per_second: 100
  burst_count: 500

max_upload_size: 50M

report_stats: false
```

Critical template points:
- `server_name` and `public_baseurl` are permanent — must match the production domain before very first start
- `x_forwarded: true` on the listener is mandatory (without it, all clients share the nginx container IP for rate limiting)
- `host: postgres` references the compose service name, not an IP
- `signing_key_path` must include `server_name` as part of the filename — this is how Synapse generates it; the placeholder must match `server_name`
- `log_config` same — includes `server_name` in filename
- `YOUR_PG_PASSWORD` must match the content of `secrets/pg_password.txt`
- Template lives in repo at `./synapse/homeserver.yaml.template`; deployer copies it to the synapse_data volume location

### Pattern 4: sheet-service SYNAPSE_INTERNAL_URL Wiring

**What:** Add `SYNAPSE_INTERNAL_URL` env var to sheet-service compose definition.
**When to use:** SYN-05 requirement.

```yaml
sheet-service:
  # ... existing build, ports, restart ...
  environment:
    COUCHDB_USER_FILE: /run/secrets/couch_user
    COUCHDB_PASSWORD_FILE: /run/secrets/couch_pw
    COUCHDB_URL: http://couchdb:5984
    ALLOWED_ORIGIN: ${ALLOWED_ORIGIN:-http://localhost}
    SYNAPSE_INTERNAL_URL: http://synapse:8008   # NEW
  secrets:
    - couch_user
    - couch_pw
  depends_on:
    couchdb:
      condition: service_healthy
    synapse:                                    # NEW
      condition: service_healthy
```

Source confirmed from `sheet-service/src/auth.js` line 3:
```javascript
const SYNAPSE_INTERNAL_URL = process.env.SYNAPSE_INTERNAL_URL || 'http://localhost:8008';
```
The env var name is exactly `SYNAPSE_INTERNAL_URL`. No code changes needed — only compose wiring.

### Anti-Patterns to Avoid

- **Host-binding Synapse port:** `ports: - "8008:8008"` exposes Synapse to internet; nginx handles external access in Phase 18
- **No `start_period` on Synapse healthcheck:** Synapse takes 30-60s to initialize DB tables on first run; without `start_period` the healthcheck fails immediately, compose restarts Synapse, and you get a restart loop
- **Wrong POSTGRES_INITDB_ARGS encoding:** `--encoding=UTF-8` (with hyphen) may not work; use `--encoding=UTF8` (no hyphen) as shown in Synapse docs
- **`depends_on` without `condition: service_healthy`:** Without the condition, Synapse starts before PostgreSQL is ready; Synapse will fail and not retry the DB connection
- **Placing `server_name` with trailing domain path:** `server_name` must be just the domain (`matrix.example.com`) not a URL — no `https://`, no path
- **`public_baseurl` without trailing slash:** Synapse appends paths to it; missing trailing slash causes malformed URLs
- **Storing homeserver.yaml in the repo's synapse/ dir and mounting directly:** Tempting but risky — if you mount `./synapse/homeserver.yaml` directly as a bind mount, the file is editable in the container; the named volume pattern keeps data separate from config template

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| PostgreSQL locale config | Custom DB init script | `POSTGRES_INITDB_ARGS` env var | Official postgres image runs initdb with these args on first init; no init script needed |
| Waiting for PostgreSQL ready | `sleep 10` in entrypoint | `depends_on: condition: service_healthy` with `pg_isready` healthcheck | Compose handles readiness natively; sleep is fragile |
| Synapse config from env vars | Custom entrypoint with envsubst | Static `homeserver.yaml` in volume | Simpler and audit-friendly; template approach keeps all settings visible in repo |
| PostgreSQL password in compose env | `POSTGRES_PASSWORD: ${PG_PASSWORD}` | `POSTGRES_PASSWORD_FILE: /run/secrets/pg_password` | Official postgres image supports `_FILE` natively; no custom wrappers needed |

**Key insight:** PostgreSQL's official Docker image natively supports `POSTGRES_PASSWORD_FILE`, unlike CouchDB. No custom entrypoint script is needed for PostgreSQL credential injection.

---

## Common Pitfalls

### Pitfall 1: POSTGRES_INITDB_ARGS Locale — Synapse Startup Failure
**What goes wrong:** Synapse refuses to start with error like "Database is not correctly configured — encoding is not UTF8" or "LC_COLLATE is not C".
**Why it happens:** `POSTGRES_INITDB_ARGS` is only applied on **first initialization** when the PostgreSQL data volume is empty. If the volume was previously created with wrong locale (even from a test run), the locale cannot be changed without wiping the volume.
**How to avoid:** Use exactly `"--encoding=UTF8 --lc-collate=C --lc-ctype=C"` (no hyphen in UTF8). On first deploy, ensure `postgres_data` volume does not already exist. If redeploying: `podman volume rm <project>_postgres_data` before `podman compose up`.
**Warning signs:** Synapse log shows "Database is not correctly configured" on startup.

### Pitfall 2: server_name Permanence — Data Wipe Required to Change
**What goes wrong:** User starts Synapse with placeholder `server_name: "YOUR_SERVER_NAME"`, creates some data, then changes it to the real domain. All existing data (user IDs, room IDs, event IDs) is invalidated — requires a full data wipe.
**Why it happens:** `server_name` is embedded in every Matrix ID. Changing it is not supported.
**How to avoid:** The `homeserver.yaml.template` must document clearly that `server_name` must be set to the REAL production domain before the very first `podman compose up`. Deploy instructions (Phase 20 DEPLOY.md) must enforce this.
**Warning signs:** User IDs with wrong domain; room join failures.

### Pitfall 3: Synapse Healthcheck Restart Loop
**What goes wrong:** Synapse container enters a restart loop immediately after first start; logs show healthy startup but healthcheck marks it unhealthy.
**Why it happens:** On first start, Synapse initializes DB schema and generates signing keys — this takes 30-60 seconds. Without `start_period: 60s`, the healthcheck fires before Synapse is ready and compose restarts it.
**How to avoid:** Always set `start_period: 60s` (or longer) on the Synapse healthcheck.
**Warning signs:** Container restarts multiple times in the first minute; `podman ps` shows "Restarting" status for synapse.

### Pitfall 4: Synapse Does Not Retry Database Connection
**What goes wrong:** Synapse starts, PostgreSQL is not yet ready, Synapse exits with "could not connect to database".
**Why it happens:** Unlike many services, Synapse does not retry the DB connection on startup — it exits immediately if PostgreSQL is unavailable.
**How to avoid:** The `depends_on: postgres: condition: service_healthy` with a proper `pg_isready` healthcheck on postgres ensures PostgreSQL is accepting connections before Synapse starts.
**Warning signs:** Synapse container exits immediately on first `podman compose up`; logs show DB connection refused.

### Pitfall 5: x_forwarded Missing — Rate Limiting Collapses
**What goes wrong:** All clients appear to come from the nginx container's IP; per-user rate limiting treats all 8 users as one IP bucket.
**Why it happens:** Without `x_forwarded: true` on the listener, Synapse ignores the `X-Forwarded-For` header from nginx and uses the source IP of the TCP connection (the nginx container IP).
**How to avoid:** `x_forwarded: true` must be in the listener block for the HTTP port (8008). This is already documented in STATE.md and captured in the homeserver.yaml.template.
**Warning signs:** Multiple users getting rate-limited simultaneously; all rate limit errors happen at the same time.

### Pitfall 6: POSTGRES_PASSWORD Newline in Secret File
**What goes wrong:** Authentication fails with "password authentication failed" even with correct password.
**Why it happens:** The file `secrets/pg_password.txt` may contain a trailing newline. The official postgres image strips trailing newlines from `_FILE` values (confirmed behavior), but if a custom workaround is used, the newline causes auth failures.
**How to avoid:** Use `POSTGRES_PASSWORD_FILE` with the official postgres image — it handles newlines correctly. Do not use the `pg_password` secret with a custom wrapper that reads it via `$(cat ...)` without `tr -d '\n'`.
**Warning signs:** `podman logs postgres` shows "password authentication failed for user 'synapse'".

### Pitfall 7: signing_key_path Filename Mismatch
**What goes wrong:** Synapse fails to start with "Error reading signing key" or generates a new key on every restart.
**Why it happens:** The `signing_key_path` in homeserver.yaml should use the `server_name` in its filename (e.g. `/data/matrix.example.com.signing.key`). If the template uses a generic placeholder that doesn't match, Synapse may fail to find or persist the key.
**How to avoid:** The template should use `YOUR_SERVER_NAME` consistently as the placeholder in `signing_key_path` and `log_config` filenames, so the deployer knows to replace it everywhere.

---

## Code Examples

### Complete compose additions (synapse + postgres services)

```yaml
# Source: Official Synapse contrib/docker/docker-compose.yml + Synapse postgres docs
synapse:
  image: matrixdotorg/synapse:v1.146.0
  restart: unless-stopped
  environment:
    SYNAPSE_CONFIG_PATH: /data/homeserver.yaml
  volumes:
    - synapse_data:/data
  depends_on:
    postgres:
      condition: service_healthy
  healthcheck:
    test: ["CMD", "curl", "-fSs", "http://localhost:8008/_matrix/client/versions"]
    interval: 30s
    timeout: 10s
    retries: 5
    start_period: 60s

postgres:
  image: postgres:16-alpine
  restart: unless-stopped
  environment:
    POSTGRES_USER: synapse
    POSTGRES_DB: synapse
    POSTGRES_PASSWORD_FILE: /run/secrets/pg_password
    POSTGRES_INITDB_ARGS: "--encoding=UTF8 --lc-collate=C --lc-ctype=C"
  volumes:
    - postgres_data:/var/lib/postgresql/data
  secrets:
    - pg_password
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U synapse"]
    interval: 10s
    timeout: 5s
    retries: 10
```

New volumes to add to the `volumes:` block:
```yaml
volumes:
  couchdb_data:      # existing
  synapse_data:      # new
  postgres_data:     # new
```

`pg_password` secret is already declared in top-level `secrets:` block from Phase 16. No changes needed there.

### homeserver.yaml.template (full)

```yaml
# homeserver.yaml.template — Production settings for ShadowrunMatrixClient Synapse
# INSTRUCTIONS: Copy this file to the synapse_data volume location and fill in all
# YOUR_* placeholders before the first `podman compose up`.
#
# WARNING: server_name and public_baseurl are PERMANENT. Set them to your real
# production domain before first start. Changing them later requires a full data wipe.
#
# Source: https://matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html

server_name: "YOUR_SERVER_NAME"
public_baseurl: "https://YOUR_PUBLIC_BASEURL/"

pid_file: /data/homeserver.pid

listeners:
  - port: 8008
    tls: false
    type: http
    x_forwarded: true
    bind_addresses: ['::']
    resources:
      - names: [client, federation]
        compress: false

database:
  name: psycopg2
  args:
    user: synapse
    password: "YOUR_PG_PASSWORD"
    database: synapse
    host: postgres
    port: 5432
    cp_min: 5
    cp_max: 10

media_store_path: /data/media_store

signing_key_path: "/data/YOUR_SERVER_NAME.signing.key"

log_config: "/data/YOUR_SERVER_NAME.log.config"

enable_registration: false

registration_shared_secret: "YOUR_REGISTRATION_SHARED_SECRET"

rc_message:
  per_second: 100
  burst_count: 500

max_upload_size: 50M

report_stats: false
```

### sheet-service with SYNAPSE_INTERNAL_URL added

```yaml
# Source: sheet-service/src/auth.js reads process.env.SYNAPSE_INTERNAL_URL
sheet-service:
  build:
    context: ./sheet-service
    dockerfile: Containerfile
  ports:
    - "127.0.0.1:8080:8080"
  environment:
    COUCHDB_USER_FILE: /run/secrets/couch_user
    COUCHDB_PASSWORD_FILE: /run/secrets/couch_pw
    COUCHDB_URL: http://couchdb:5984
    ALLOWED_ORIGIN: ${ALLOWED_ORIGIN:-http://localhost}
    SYNAPSE_INTERNAL_URL: http://synapse:8008
  secrets:
    - couch_user
    - couch_pw
  restart: unless-stopped
  depends_on:
    couchdb:
      condition: service_healthy
    synapse:
      condition: service_healthy
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| SQLite for Synapse | PostgreSQL required | Synapse docs (permanent recommendation) | No concurrent write contention; required for >1 user in practice |
| `POSTGRES_PASSWORD` in env | `POSTGRES_PASSWORD_FILE` with compose secrets | Docker secrets pattern | Password not visible in `podman inspect` output |
| Synapse config generated via `docker run generate` | Static `homeserver.yaml.template` in repo | Project decision | Full production settings auditable in repo; deployer fills in placeholders once |
| No `start_period` in healthcheck | `start_period: 60s` for Synapse | Docker Compose spec | Prevents restart loop during slow first-init |

**Deprecated/outdated:**
- SQLite for Synapse: Still works but not for production with concurrent users — all Synapse docs say use PostgreSQL
- `depends_on` without `condition: service_healthy`: Old pattern that doesn't actually wait for service readiness

---

## Open Questions

1. **homeserver.yaml.template deploy mechanism**
   - What we know: Template needs to be copied to the `synapse_data` volume at `/data/homeserver.yaml` before first start; that volume path is `/var/lib/containers/storage/volumes/<project>_synapse_data/_data/` on Podman
   - What's unclear: Whether the planner should include a helper script (`scripts/init-synapse-config.sh`) in this phase or defer it entirely to Phase 20 DEPLOY.md
   - Recommendation: The template file itself is Phase 17's deliverable. The copy mechanism (instructions or script) belongs in Phase 20. Phase 17 plan should create the template and document its purpose clearly.

2. **`log_config` file — generated or committed**
   - What we know: Synapse expects a log config file at the path specified in `log_config`. If the file doesn't exist, Synapse may fail to start or use a default.
   - What's unclear: Whether the log config file needs to be present in the volume before first start, or if Synapse generates it from defaults.
   - Recommendation: The official Synapse Docker image generates a default log config if it doesn't exist when the `generate` command is run. Since we're not using `generate`, include a minimal `log_config` section inline in `homeserver.yaml` or commit a `synapse/log_config.yaml.template`. The simpler approach: omit `log_config` from the template and let Synapse use its internal default, or set it to a simple inline config. Flag this for the planner to decide.

3. **`start_period` timing**
   - What we know: 60s `start_period` is a conservative estimate for first-run DB table creation
   - What's unclear: Whether `v1.146.0` takes longer or shorter than average on a 4GB RAM VPS
   - Recommendation: Use `start_period: 60s` — it has no negative impact (containers are usable; compose just doesn't mark them healthy during the period); increase to 90s if needed.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected (Podman compose dry-run only) |
| Config file | none |
| Quick run command | `podman-compose config 2>&1` |
| Full suite command | `podman-compose config 2>&1 && ls synapse/homeserver.yaml.template` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SYN-01 | Synapse service in compose with synapse_data volume, no host port | smoke | `grep -A2 'synapse:' docker-compose.yml \| grep 'matrixdotorg'` | ❌ Wave 0: add service |
| SYN-02 | PostgreSQL service with correct INITDB_ARGS | smoke | `grep 'POSTGRES_INITDB_ARGS' docker-compose.yml` | ❌ Wave 0: add service |
| SYN-03 | homeserver.yaml.template exists with all required fields | smoke | `grep -c 'server_name\|enable_registration\|x_forwarded\|psycopg2\|rc_message\|max_upload_size' synapse/homeserver.yaml.template` | ❌ Wave 0: create file |
| SYN-04 | Synapse healthcheck configured in compose | smoke | `grep '_matrix/client/versions' docker-compose.yml` | ❌ Wave 0: add healthcheck |
| SYN-05 | SYNAPSE_INTERNAL_URL in sheet-service environment | smoke | `grep 'SYNAPSE_INTERNAL_URL' docker-compose.yml` | ❌ Wave 0: add env var |

### Sampling Rate
- **Per task commit:** `podman-compose config` (validates compose YAML parses)
- **Per wave merge:** `podman-compose config && ls synapse/homeserver.yaml.template`
- **Phase gate:** Full compose config passes + template file present + all required fields in template verified with grep

### Wave 0 Gaps
- [ ] `synapse/homeserver.yaml.template` — must be created (Phase 17 deliverable)
- [ ] `synapse_data` and `postgres_data` named volumes — auto-created by compose on first up; no manual action needed
- [ ] `secrets/pg_password.txt` — must exist (already created as part of Phase 16 local setup)

---

## Sources

### Primary (HIGH confidence)
- [Synapse Config Documentation](https://matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html) — rc_message, max_upload_size, x_forwarded, enable_registration, server_name, public_baseurl, database block fields
- [Synapse PostgreSQL docs](https://matrix-org.github.io/synapse/latest/postgres.html) — psycopg2 database block format, locale requirements
- [element-hq/synapse docker/README.md](https://raw.githubusercontent.com/element-hq/synapse/develop/docker/README.md) — environment variables, volume layout, generate mode, SYNAPSE_CONFIG_PATH
- [Official Synapse contrib docker-compose.yml](https://raw.githubusercontent.com/element-hq/synapse/develop/contrib/docker/docker-compose.yml) — service definitions pattern
- `sheet-service/src/auth.js` line 3 — confirms exact env var name `SYNAPSE_INTERNAL_URL`
- `.planning/STATE.md` — locked decisions: `POSTGRES_INITDB_ARGS` locale, `x_forwarded: true`, `server_name` permanence, `rc_message` raised limits, `enable_registration: false`

### Secondary (MEDIUM confidence)
- [docker-library/docs postgres README](https://raw.githubusercontent.com/docker-library/docs/master/postgres/README.md) — `POSTGRES_PASSWORD_FILE` support confirmed; `_FILE` suffix supported for POSTGRES_PASSWORD, POSTGRES_USER, POSTGRES_DB, POSTGRES_INITDB_ARGS
- [Synapse /health endpoint PR #8048](https://github.com/matrix-org/synapse/pull/8048) — `/health` vs `/_matrix/client/versions` distinction; `/health` is lighter-weight but success criteria specifies `/_matrix/client/versions`

### Tertiary (LOW confidence)
- Multiple blog posts and community Docker Compose examples confirming `start_period` necessity for Synapse (unverified against official docs but consistent across multiple sources)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Synapse version pinned in requirements; PostgreSQL 16-alpine is standard; confirmed from official docs
- homeserver.yaml fields: HIGH — verified from official Synapse config documentation
- PostgreSQL POSTGRES_PASSWORD_FILE support: HIGH — confirmed from docker-library docs
- POSTGRES_INITDB_ARGS locale requirement: HIGH — confirmed from Synapse PostgreSQL docs and STATE.md decisions
- Architecture (start_period timing, log_config behavior): MEDIUM — consistent with community reports but not pinned to official docs
- Pitfalls: HIGH — derived from STATE.md accumulated decisions and official Synapse documentation

**Research date:** 2026-03-10
**Valid until:** 2026-06-10 (Synapse version pinned; PostgreSQL stable; core patterns unlikely to change)
