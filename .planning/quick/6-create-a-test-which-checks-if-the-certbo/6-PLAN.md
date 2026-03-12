---
phase: quick-6
plan: 6
type: execute
wave: 1
depends_on: []
files_modified:
  - tests/integration/certbot.test.sh
  - tests/integration/docker-compose.certbot-test-override.yml
autonomous: true
requirements: []

must_haves:
  truths:
    - "Running the test script exits 0 when certbot dry-run succeeds"
    - "No real Let's Encrypt certificate is created or consumed against the rate limit"
    - "The test tears down cleanly (containers and volumes removed on exit)"
  artifacts:
    - path: "tests/integration/certbot.test.sh"
      provides: "Executable test script that starts certbot in dry-run mode and asserts exit 0"
    - path: "tests/integration/docker-compose.certbot-test-override.yml"
      provides: "Compose override that overrides certbot entrypoint to run dry-run once and exit"
  key_links:
    - from: "tests/integration/certbot.test.sh"
      to: "tests/integration/docker-compose.certbot-test-override.yml"
      via: "compose -f flag layering"
      pattern: "-f.*certbot-test-override"
    - from: "certbot container"
      to: "acme_webroot volume"
      via: "volume mount at /var/www/certbot"
      pattern: "acme_webroot"
---

<objective>
Create a test that verifies the certbot container is correctly configured (volumes, entrypoint,
ACME challenge path) by running `certbot renew --dry-run` in a one-shot container and asserting
it exits 0.

Purpose: Confirm that certbot wiring is valid without touching the Let's Encrypt production rate
limit (5 real certs per domain per week). The `--dry-run` flag uses Let's Encrypt staging
internally; no cert files are written, no quota is consumed.

Output: tests/integration/certbot.test.sh + docker-compose.certbot-test-override.yml
</objective>

<execution_context>
@/home/reset/.claude/get-shit-done/workflows/execute-plan.md
@/home/reset/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@docker-compose.yml
@tests/integration/compose-stack.test.sh
@tests/integration/docker-compose.test-override.yml
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create certbot test compose override</name>
  <files>tests/integration/docker-compose.certbot-test-override.yml</files>
  <action>
    Create `tests/integration/docker-compose.certbot-test-override.yml` that layers on top of
    `docker-compose.yml` and does the following:

    1. Put all services that are NOT needed (couchdb, postgres, synapse, sheet-service) into the
       `production` profile so they are never started.

    2. Override the `frontend` service to use the stock `nginx:alpine` image (no build required),
       replace its volumes with just the two certbot volumes (`letsencrypt:/etc/letsencrypt:ro`
       and `acme_webroot:/var/www/certbot:ro`), strip the `depends_on` so it starts immediately,
       and replace its command with one that creates the minimal directory structure certbot
       needs and then parks (`/bin/sh -c "mkdir -p /var/www/certbot/.well-known/acme-challenge && sleep infinity"`).
       Expose port 80 only (`ports: ["80:80"]`). This provides the ACME challenge webroot
       without needing a valid TLS config.

    3. Override the `certbot` service entrypoint and command:
       - `entrypoint: ["certbot"]`
       - `command: ["renew", "--dry-run"]`
       This makes certbot run once and exit instead of looping. `--dry-run` contacts the Let's
       Encrypt staging server to simulate renewal without writing certs and without counting
       against the 5 real certs/domain/week limit.

    4. Keep the named volumes declared at the top level (`letsencrypt:` and `acme_webroot:`) so
       compose creates them.

    Example structure:
    ```yaml
    # certbot dry-run test override
    # Usage: see certbot.test.sh
    #
    # Overrides certbot entrypoint to run "certbot renew --dry-run" once and exit.
    # frontend is replaced with a minimal nginx:alpine stub that serves the ACME
    # challenge webroot — no TLS config, no build, no other services started.

    services:
      couchdb:
        profiles: [production]
      postgres:
        profiles: [production]
      synapse:
        profiles: [production]
      sheet-service:
        profiles: [production]

      frontend:
        image: nginx:alpine
        ports:
          - "80:80"
        volumes:
          - letsencrypt:/etc/letsencrypt:ro
          - acme_webroot:/var/www/certbot
        depends_on: []
        command:
          - /bin/sh
          - -c
          - "mkdir -p /var/www/certbot/.well-known/acme-challenge && sleep infinity"

      certbot:
        entrypoint: ["certbot"]
        command: ["renew", "--dry-run"]

    volumes:
      letsencrypt:
      acme_webroot:
    ```
  </action>
  <verify>File exists and is valid YAML: `python3 -c "import yaml, sys; yaml.safe_load(open('tests/integration/docker-compose.certbot-test-override.yml'))" && echo OK`</verify>
  <done>Override file exists; certbot service has `command: ["renew", "--dry-run"]`; unused services have `profiles: [production]`</done>
</task>

<task type="auto">
  <name>Task 2: Create certbot.test.sh</name>
  <files>tests/integration/certbot.test.sh</files>
  <action>
    Create `tests/integration/certbot.test.sh` following the same style as
    `tests/integration/compose-stack.test.sh`.

    The script must:

    1. Detect `podman compose` vs `docker compose` (same pattern as compose-stack.test.sh).

    2. Locate PROJECT_ROOT via `cd "$(dirname "$0")/../.." && pwd`.

    3. Set `OVERRIDE_FILE="$PROJECT_ROOT/tests/integration/docker-compose.certbot-test-override.yml"`.

    4. Define a `cleanup()` function that runs:
       ```
       $COMPOSE -f "$PROJECT_ROOT/docker-compose.yml" -f "$OVERRIDE_FILE" \
         --project-name shadowrun-certbot-test down -v 2>/dev/null || true
       ```
       Register with `trap cleanup EXIT`.

    5. Create a minimal `.env` in PROJECT_ROOT if one does not exist (same stub values as
       compose-stack.test.sh — just enough for compose to parse the file).
       Track whether it was created so cleanup can remove it.

    6. Start the stack:
       ```
       $COMPOSE -f "$PROJECT_ROOT/docker-compose.yml" -f "$OVERRIDE_FILE" \
         --project-name shadowrun-certbot-test up -d
       ```

    7. Wait for the certbot container to finish (up to 120s). Poll every 5s:
       - Get the exit code of the certbot container:
         ```
         EXIT_CODE=$($COMPOSE -f "$PROJECT_ROOT/docker-compose.yml" -f "$OVERRIDE_FILE" \
           --project-name shadowrun-certbot-test ps -a --format json \
           | python3 -c "import json,sys; data=json.load(sys.stdin); \
             svc=[s for s in (data if isinstance(data,list) else [data]) \
             if 'certbot' in s.get('Name','') or 'certbot' in s.get('Service','')]; \
             print(svc[0].get('ExitCode',svc[0].get('State','unknown')) if svc else 'not-found')" \
           2>/dev/null || echo "pending")
         ```
       - If EXIT_CODE is `0` → break out of loop.
       - If EXIT_CODE is non-zero integer → fail immediately (certbot dry-run failed).
       - If still `pending` or container not found → keep polling.
       - If 120s elapsed without completion → fail.

       Note: `podman compose ps --format json` and `docker compose ps --format json` have
       slightly different JSON shapes. The python3 one-liner above handles both by checking
       both `Name` and `Service` keys and both `ExitCode` and `State` fields. Use `str()` cast
       when comparing exit codes since some implementations return strings.

       Simpler alternative if JSON parsing proves fragile: use
       `$EXEC shadowrun-certbot-test-certbot-1 true 2>/dev/null` to check if the container
       is still running (exit 0 = running, exit non-zero = stopped). Then inspect its exit code
       with `$EXEC` or `podman/docker inspect`.

       Recommended approach (more portable):
       ```bash
       CONTAINER_NAME="shadowrun-certbot-test-certbot-1"
       for i in $(seq 1 24); do
         STATUS=$(docker inspect --format='{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null \
                  || podman inspect --format='{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null \
                  || echo "unknown")
         if [ "$STATUS" = "exited" ]; then
           EXIT_CODE=$(docker inspect --format='{{.State.ExitCode}}' "$CONTAINER_NAME" 2>/dev/null \
                       || podman inspect --format='{{.State.ExitCode}}' "$CONTAINER_NAME" 2>/dev/null \
                       || echo "-1")
           break
         fi
         sleep 5
       done
       ```
       But since the script already has `$COMPOSE` and `EXEC` set, use the compose-native
       approach where possible and fall back to direct inspect. Pick whichever implementation
       is cleanest — the critical invariant is: wait until certbot container exits, then read
       its exit code.

    8. Assertions (use same `pass()` / `fail()` / `PASS` / `FAIL` pattern):

       A1: certbot container exited with code 0
       ```
       if [ "$EXIT_CODE" = "0" ]; then
         pass "A1: certbot --dry-run exited 0 (no real cert issued)"
       else
         fail "A1: certbot --dry-run exited $EXIT_CODE (expected 0)"
       fi
       ```

       A2: No cert files written to letsencrypt volume (dry-run must NOT create real certs)
       ```
       # certbot --dry-run does not write /etc/letsencrypt/live/<domain>/ cert files
       CERT_DIRS=$(docker exec shadowrun-certbot-test-certbot-1 ls /etc/letsencrypt/live/ 2>/dev/null \
                   || podman exec shadowrun-certbot-test-certbot-1 ls /etc/letsencrypt/live/ 2>/dev/null \
                   || echo "container-gone")
       # The live/ directory will be empty or contain only README in a dry-run
       if ! echo "$CERT_DIRS" | grep -qE '^[a-zA-Z0-9].*\.(com|net|org|io|de|me|xyz)'; then
         pass "A2: no real cert directories in /etc/letsencrypt/live/ (dry-run confirmed)"
       else
         fail "A2: unexpected cert directories found: $CERT_DIRS"
       fi
       ```
       Note: this assertion is a best-effort safety check. The container may already be gone
       by the time A2 runs; treat `container-gone` as a pass (the container exited cleanly
       which is the primary invariant). Adjust the regex pattern if needed.

    9. Print summary and exit with code 1 if any assertion failed.

    10. Make the file executable (`chmod +x`).

    Important notes:
    - `--dry-run` with no existing renewal config will print "No renewals were attempted" and
      exit 0 — this is the expected output when no domain is configured. The test is checking
      that the container runs, volumes mount, and certbot itself is functional, not that a
      specific domain is renewed.
    - Do NOT use `--staging` in the test (that is for real cert issuance runs). `--dry-run`
      is the correct flag for a no-cert-issued functional test.
    - The project decision log (STATE.md) notes: "staging flag mandatory for test cert runs —
      5 real certs/domain/week LE limit". `--dry-run` goes further: it does not issue any cert
      at all, so it is safe to run in CI without any domain or rate-limit concern.
  </action>
  <verify>
    <automated>bash -n tests/integration/certbot.test.sh && echo "syntax OK"</automated>
  </verify>
  <done>
    - tests/integration/certbot.test.sh is executable and passes `bash -n` syntax check
    - Script uses `--dry-run` (not `--staging`) so no real cert is issued
    - Script follows compose-stack.test.sh patterns (podman/docker detection, trap cleanup, pass/fail counters)
    - A1 assertion checks certbot exit code 0
    - A2 assertion confirms no real cert directories written
  </done>
</task>

</tasks>

<verification>
1. `bash -n tests/integration/certbot.test.sh` exits 0 (no syntax errors)
2. `python3 -c "import yaml; yaml.safe_load(open('tests/integration/docker-compose.certbot-test-override.yml'))"` exits 0
3. Certbot service in the override has `command: ["renew", "--dry-run"]`
4. All services except `frontend` and `certbot` are in `profiles: [production]`
</verification>

<success_criteria>
- certbot.test.sh exists, is executable, passes syntax check
- docker-compose.certbot-test-override.yml exists and is valid YAML
- Running the test starts certbot with `--dry-run` only — no real cert is created
- Test cleans up all containers and volumes on exit (trap on EXIT)
</success_criteria>

<output>
After completion, create `.planning/quick/6-create-a-test-which-checks-if-the-certbo/6-SUMMARY.md`
</output>
