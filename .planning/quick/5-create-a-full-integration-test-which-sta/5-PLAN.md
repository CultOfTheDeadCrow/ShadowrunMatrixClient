---
phase: quick-5
plan: 5
type: execute
wave: 1
depends_on: []
files_modified:
  - tests/integration/compose-stack.test.sh
  - tests/integration/docker-compose.test-override.yml
autonomous: true
requirements: []

must_haves:
  truths:
    - "Running ./tests/integration/compose-stack.test.sh exits 0 when podman is available"
    - "Test brings up CouchDB, PostgreSQL, and sheet-service using example credentials"
    - "Test verifies CouchDB responds 200, sheet-service responds 401 on unauthenticated request"
    - "Test tears down all containers even when assertions fail (cleanup always runs)"
    - "Test is self-contained — no manual pre-configuration required beyond podman being installed"
  artifacts:
    - path: "tests/integration/compose-stack.test.sh"
      provides: "End-to-end integration test script"
    - path: "tests/integration/docker-compose.test-override.yml"
      provides: "Compose override scoping the test to infra + sheet-service (excludes frontend/synapse/certbot)"
  key_links:
    - from: "tests/integration/compose-stack.test.sh"
      to: "docker-compose.yml"
      via: "podman compose -f docker-compose.yml -f tests/integration/docker-compose.test-override.yml"
      pattern: "podman compose.*test-override"
    - from: "tests/integration/docker-compose.test-override.yml"
      to: "docker-compose.yml"
      via: "compose override disabling frontend/synapse/certbot services"
      pattern: "profiles:"
---

<objective>
Create a self-contained shell integration test that starts the podman compose stack (CouchDB +
PostgreSQL + sheet-service) using example credentials, runs health assertions against live
containers, and tears down cleanly.

Purpose: Verify the compose stack wiring (file-based secrets, healthchecks, service dependencies)
actually works end-to-end without a production domain, TLS certs, or Synapse volume.

Output: tests/integration/compose-stack.test.sh (executable integration test) and
tests/integration/docker-compose.test-override.yml (compose override that excludes services
requiring production config).
</objective>

<execution_context>
@/home/reset/.claude/get-shit-done/workflows/execute-plan.md
@/home/reset/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md

<!-- Key decisions affecting this plan:
  - Secrets use file: ./secrets/name.txt pattern (not external: true)
  - secrets/*.txt.example files contain safe example credentials (admin/changeme/changeme)
  - CouchDB uses custom entrypoint script that bridges file secrets to COUCHDB_USER/COUCHDB_PASSWORD
  - synapse requires homeserver.yaml pre-loaded into a Docker volume — cannot start without it
  - frontend requires TLS certs and build args — cannot start in a local test
  - certbot depends_on frontend — excluded with frontend
  - sheet-service SYNAPSE_INTERNAL_URL points to http://synapse:8008; in test override
    point it to a dummy value or skip auth tests — sheet-service auth calls Synapse to validate tokens
  - CouchDB healthcheck: curl -f http://localhost:5984/
  - PostgreSQL healthcheck: pg_isready -U synapse
  - sheet-service health: GET /sheets/<anything> without auth returns 401
-->
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create compose test override</name>
  <files>tests/integration/docker-compose.test-override.yml</files>
  <action>
Create tests/integration/docker-compose.test-override.yml that overrides the production compose
to scope the test to only CouchDB, PostgreSQL, and sheet-service.

The override must:

1. Set sheet-service SYNAPSE_INTERNAL_URL to http://localhost:1 (unreachable stub) so the
   service starts without a real Synapse — auth tests will still return 401 because the service
   tries to validate the token and gets a connection error, which maps to 401 M_UNKNOWN_TOKEN.

2. Exclude frontend, synapse, certbot by giving them a profile that is never activated.
   Use the compose `profiles` key on each excluded service — services with profiles only start
   when that profile is explicitly activated.

3. Override the sheet-service ALLOWED_ORIGIN to http://localhost for local test runs.

4. Override depends_on for sheet-service to remove the synapse condition (synapse not starting).

Example override structure:
```yaml
services:
  frontend:
    profiles: [production]

  synapse:
    profiles: [production]

  certbot:
    profiles: [production]

  sheet-service:
    environment:
      SYNAPSE_INTERNAL_URL: http://localhost:1
      ALLOWED_ORIGIN: http://localhost
    depends_on:
      couchdb:
        condition: service_healthy
```

No volumes or secrets section needed — those are inherited from the base compose file.
  </action>
  <verify>docker compose -f /home/reset/Coding/ShadowrunMatrixClient/docker-compose.yml -f /home/reset/Coding/ShadowrunMatrixClient/tests/integration/docker-compose.test-override.yml config --services 2>/dev/null | sort</verify>
  <done>The merged config lists only: couchdb, postgres, sheet-service (frontend/synapse/certbot suppressed by profiles)</done>
</task>

<task type="auto">
  <name>Task 2: Create integration test script</name>
  <files>tests/integration/compose-stack.test.sh</files>
  <action>
Create tests/integration/compose-stack.test.sh — a POSIX sh script (#!/bin/sh, set -euo pipefail
not available in strict sh; use bash shebang #!/usr/bin/env bash with set -euo pipefail).

The script must be chmod +x. Structure:

### Setup phase (always runs first)
1. Determine PROJECT_ROOT as the directory two levels above the script (script lives in
   tests/integration/, so PROJECT_ROOT=$(cd "$(dirname "$0")/../.." && pwd)).
2. Copy secrets from examples if real files do not exist:
   - secrets/couch_user.txt from secrets/couch_user.txt.example (strip comment lines starting with #)
   - secrets/couch_pw.txt from secrets/couch_pw.txt.example (strip comment lines starting with #)
   - secrets/pg_password.txt from secrets/pg_password.txt.example (strip comment lines starting with #)
   Record which files were created so cleanup can remove them.
3. Create a .env file in PROJECT_ROOT with test values if it does not already exist:
   ```
   VITE_HOMESERVER_URL=http://localhost
   VITE_SHEET_SERVICE_URL=http://localhost/sheets
   ALLOWED_ORIGIN=http://localhost
   ```
   Record whether .env was created by this test.

### Compose lifecycle
4. Run: podman compose -f "$PROJECT_ROOT/docker-compose.yml" \
         -f "$PROJECT_ROOT/tests/integration/docker-compose.test-override.yml" \
         --project-name shadowrun-test \
         up -d --build
5. Register a trap that runs `podman compose --project-name shadowrun-test down -v` plus
   cleanup of any created secrets/env files on EXIT (so cleanup always runs even if assertions fail).

### Wait for health
6. Wait for CouchDB health (up to 60s):
   Loop every 3s calling `curl -sf http://localhost:5984/` until 200 or timeout.
   Print "[WAIT] CouchDB not ready yet..." each iteration.
7. Wait for sheet-service health (up to 30s):
   Loop every 2s calling `curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/sheets/x`
   until HTTP code is 401 (service up, no auth) or timeout.
   Print "[WAIT] sheet-service not ready yet..." each iteration.

### Assertions
Use a pass()/fail() pattern matching existing sheet-service/test.sh style.
Track PASS and FAIL counters. Exit 1 at end if FAIL > 0.

Assertions to make:

A1 — CouchDB root responds 200:
  curl -sf http://localhost:5984/ → HTTP 200

A2 — CouchDB _users system database exists:
  curl -sf http://localhost:5984/_users → HTTP 200

A3 — CouchDB authenticates with example credentials (admin/changeme):
  curl -sf -u admin:changeme http://localhost:5984/_session → HTTP 200 and body contains "userCtx"

A4 — PostgreSQL is ready (pg_isready via podman exec):
  podman exec shadowrun-test-postgres-1 pg_isready -U synapse → output contains "accepting connections"
  (Use --project-name=shadowrun-test, container name will be shadowrun-test-postgres-1)

A5 — sheet-service reachable: unauthenticated request returns 401:
  curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/sheets/@test:localhost → "401"

A6 — sheet-service returns M_UNKNOWN_TOKEN on invalid bearer:
  curl -s -H "Authorization: Bearer bogus" http://localhost:8080/sheets/@test:localhost →
  response body contains "M_UNKNOWN_TOKEN"

### Summary
Print final "Tests: N passed, N failed" and exit 1 if FAIL > 0.

### Cleanup note
The trap handles: podman compose down -v, removing created secret files, removing created .env.
Do NOT remove secret files that already existed before the test ran.

### Container naming
Podman compose with --project-name shadowrun-test names containers as:
  shadowrun-test-couchdb-1, shadowrun-test-postgres-1, shadowrun-test-sheet-service-1
Use this in A4 exec command.
  </action>
  <verify>bash -n /home/reset/Coding/ShadowrunMatrixClient/tests/integration/compose-stack.test.sh && echo "syntax ok" && test -x /home/reset/Coding/ShadowrunMatrixClient/tests/integration/compose-stack.test.sh && echo "executable ok"</verify>
  <done>Script passes bash syntax check, is executable, and is self-documenting with usage comment at top</done>
</task>

</tasks>

<verification>
After both tasks are complete:

1. Syntax check passes:
   bash -n tests/integration/compose-stack.test.sh

2. Compose config validates (services scoped correctly):
   podman compose -f docker-compose.yml -f tests/integration/docker-compose.test-override.yml config --services

3. Script is executable:
   test -x tests/integration/compose-stack.test.sh

4. (Optional live run if podman is available on the machine):
   cd /home/reset/Coding/ShadowrunMatrixClient && ./tests/integration/compose-stack.test.sh
</verification>

<success_criteria>
- tests/integration/docker-compose.test-override.yml exists and suppresses frontend/synapse/certbot via profiles
- tests/integration/compose-stack.test.sh exists, is executable, passes bash -n syntax check
- Script copies example secrets if missing, starts the stack, waits for health, runs 6 assertions, tears down
- No manual pre-configuration required to run the test (secret examples are sufficient)
</success_criteria>

<output>
After completion, create .planning/quick/5-create-a-full-integration-test-which-sta/5-SUMMARY.md
with standard quick task summary format.
</output>
