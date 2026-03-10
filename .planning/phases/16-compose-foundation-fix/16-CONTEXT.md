# Phase 16: Compose Foundation Fix - Context

**Gathered:** 2026-03-10
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix `docker-compose.yml` so it works on a plain Podman/Docker host without Swarm mode. Migrate all `external: true` secrets to file-based (`file: ./secrets/name.txt`). Add `secrets/` directory with placeholder `.example` files. Document all env vars in a commented `.env.example`. No new services added (that's Phase 17+).

</domain>

<decisions>
## Implementation Decisions

### Runtime environment
- Project uses **Podman, not Docker** — `podman compose` is the target runtime
- `:Z` volume flag (already present on `couchdb_data`) is Podman SELinux relabeling — keep it
- File-based secrets (`file: ./secrets/name.txt`) are compatible with Podman Compose

### CouchDB credentials
- Migrate CouchDB to file-based secrets — switch from `COUCHDB_USER`/`COUCHDB_PASSWORD` env vars to `COUCHDB_USER_FILE`/`COUCHDB_PASSWORD_FILE`
- CouchDB's official image supports the `_FILE` variant natively
- Removes COUCHDB_USER and COUCHDB_PASSWORD from `.env` entirely — credentials never appear in env vars or `podman inspect`
- Result: all container credential reads go through `/run/secrets/` uniformly (sheet-service already does this)

### What stays in .env
- `VITE_HOMESERVER_URL` and `VITE_SHEET_SERVICE_URL` — baked into React bundle at build time, not secrets, stay as build args
- `ALLOWED_ORIGIN` — config value (not a secret), used by sheet-service for CORS, stays in `.env`

### Placeholder file strategy
- Pattern: `.example` suffix — commit `secrets/*.txt.example`, gitignore `secrets/*.txt`
- Three files: `couch_user.txt.example`, `couch_pw.txt.example`, `pg_password.txt.example`
- `pg_password.txt.example` committed now even though PostgreSQL is added in Phase 17 (better to have it ready)
- Content format: one comment line above the placeholder value explaining what it is
- No `secrets/README.md` — DEPLOY.md and `.env.example` cover the full picture

### .env.example format
- Commented template — each var has a comment above explaining what it is and what format it expects
- Add a note at the top referencing `secrets/` (e.g. "CouchDB/PostgreSQL credentials are in secrets/ — see secrets/*.txt.example") to prevent confusion for deployers who remember the old env-var pattern
- Remove COUCHDB_USER and COUCHDB_PASSWORD entries (they've moved to secrets/)
- Final vars documented: VITE_HOMESERVER_URL, VITE_SHEET_SERVICE_URL, ALLOWED_ORIGIN

### Claude's Discretion
- Exact wording of comment text in `.example` files and `.env.example`
- Whether `.gitignore` uses `secrets/*.txt` or `secrets/` directory-level ignore (choose what's clearest)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `docker-compose.yml` already has `secrets:` block and sheet-service using `COUCHDB_USER_FILE`/`COUCHDB_PASSWORD_FILE` — the pattern exists, just needs `external: true` replaced with `file:` and CouchDB wired up the same way

### Established Patterns
- `:Z` volume flag on `couchdb_data:/opt/couchdb/data:Z` — Podman SELinux relabeling, must be preserved
- `sheet-service` reads credentials via `_FILE` env vars pointing to `/run/secrets/` — CouchDB should match this exactly

### Integration Points
- `secrets:` top-level block in compose: change `external: true` → `file: ./secrets/name.txt` for both `couch_user` and `couch_pw`; add `pg_password` entry for Phase 17
- `.gitignore` needs `secrets/*.txt` added
- `.env.example` replaces existing bare file — remove COUCHDB_USER/COUCHDB_PASSWORD, add comments

</code_context>

<specifics>
## Specific Ideas

- The blocking bug: `docker compose config` (or `podman compose config`) fails with "secret not found" when `external: true` is set on a non-Swarm host — the fix is the `file:` pattern
- `pg_password.txt.example` committed now as prep for Phase 17 (PostgreSQL) — avoids a partial secrets/ state when Phase 17 adds Postgres

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 16-compose-foundation-fix*
*Context gathered: 2026-03-10*
