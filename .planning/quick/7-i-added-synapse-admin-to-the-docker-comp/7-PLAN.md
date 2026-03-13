---
phase: quick-7
plan: 7
type: execute
wave: 1
depends_on: []
files_modified:
  - nginx.conf
  - docker-compose.yml
autonomous: true
requirements: [QUICK-7]

must_haves:
  truths:
    - "synapse-admin SPA loads fully at /admin/ including all JS/CSS assets"
    - "The React app at / is unaffected by synapse-admin routing"
    - "/_matrix and /_synapse API paths continue to proxy to synapse correctly"
  artifacts:
    - path: "nginx.conf"
      provides: "Correct prefix location block for /admin/ with sub-path asset coverage"
    - path: "docker-compose.yml"
      provides: "synapse-admin service with depends_on: synapse"
  key_links:
    - from: "nginx /admin/"
      to: "synapse-admin:80/"
      via: "proxy_pass with trailing slash (strips /admin prefix)"
      pattern: "location /admin/"
---

<objective>
Fix the synapse-admin routing in nginx so the admin SPA is fully accessible at /admin/,
diagnose the path conflict with the React app, and wire the depends_on correctly.

Purpose: The current `location = /admin` (exact match) only matches the bare path — the
synapse-admin SPA's JS/CSS assets (/static/js/*, /static/css/*) and all sub-routes
(/admin/login, /admin/users, etc.) fall through to the React SPA catch-all and serve
the wrong app. The admin UI breaks immediately after the first page load.

Output: Working nginx routing for synapse-admin, documented trade-offs, and
synapse-admin service wired to depend on synapse being healthy.
</objective>

<execution_context>
@/home/reset/.claude/get-shit-done/workflows/execute-plan.md
@/home/reset/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@nginx.conf
@docker-compose.yml
</context>

<tasks>

<task type="auto">
  <name>Task 1: Diagnose and document the routing conflicts</name>
  <files>nginx.conf</files>
  <action>
Analyze the three routing issues and add inline comments to nginx.conf explaining them
before fixing in Task 2. Do NOT change any routing logic in this task — analysis only,
expressed as comments.

Issues to document as comments above the /admin block:

1. EXACT MATCH BUG: `location = /admin` matches only the literal string "/admin".
   synapse-admin is a React SPA — it requests assets at paths like /static/js/main.js,
   /static/css/main.css, /manifest.json, /favicon.ico (relative to its served root).
   When nginx proxy_passes /admin to synapse-admin:80, the SPA's HTML is returned with
   script src="/static/js/..." — these asset requests hit nginx at /static/js/... which
   has NO matching location block and falls through to `location /` → try_files →
   serves index.html of the React app. The admin SPA breaks on first asset load.

2. SUB-PATH ROUTING BUG: Any navigation within synapse-admin (/admin/login, /admin/users)
   is not matched by `location = /admin` and falls through to `location /` →
   try_files → serves the React app's index.html instead.

3. PROXY_PASS STRIPPING: To fix sub-path routing, `location /admin/` with
   `proxy_pass http://synapse-admin:80/` (trailing slash on both) is needed.
   nginx strips the matched prefix (/admin/) before forwarding to the upstream,
   so synapse-admin:80 receives / instead of /admin/ — the SPA serves its assets
   at /static/... which nginx must also forward to synapse-admin under the /admin/ block.
   This works because the SPA's asset paths are absolute from its own root (/).

Add these as a comment block above the location = /admin line. Keep the existing
broken location = /admin in place; Task 2 replaces it.
  </action>
  <verify>grep -n "EXACT MATCH BUG\|SUB-PATH ROUTING BUG\|PROXY_PASS STRIPPING" /home/reset/Coding/ShadowrunMatrixClient/nginx.conf | wc -l | grep -q "^3$" && echo "PASS" || echo "FAIL"</verify>
  <done>Three diagnostic comment blocks appear above the /admin location block in nginx.conf</done>
</task>

<task type="auto">
  <name>Task 2: Fix nginx /admin routing and wire synapse-admin depends_on</name>
  <files>nginx.conf, docker-compose.yml</files>
  <action>
**nginx.conf fix:**

Replace the broken `location = /admin` block (lines 99-104) with the following.
The key changes:
- Use prefix match `location /admin/` (not exact `= /admin`)
- Add `proxy_pass http://synapse-admin:80/` WITH trailing slash on both sides —
  nginx strips the /admin/ prefix before forwarding; synapse-admin receives requests
  at its own root as expected
- Add a redirect from `/admin` → `/admin/` so bare /admin still works
- Keep proxy headers identical to the other blocks

```nginx
    # ADMIN-01: synapse-admin SPA
    # Exact match (= /admin) is intentionally NOT used — the SPA requests assets at
    # /static/js/*, /static/css/*, etc. relative to its root. We need prefix match
    # so all sub-paths (/admin/login, /admin/users) and asset requests stay in this block.
    # Trailing slash on proxy_pass strips the /admin/ prefix before forwarding;
    # synapse-admin:80 receives / and serves its SPA correctly.
    # NOTE: synapse-admin is a private admin tool — consider firewall rules or
    # basic auth if this path is exposed on a public IP.
    location = /admin {
        return 301 $scheme://$host/admin/;
    }

    location /admin/ {
        proxy_pass http://synapse-admin:80/;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
```

This does NOT conflict with `/_synapse/admin` — that path starts with `/_synapse`
and is caught by the `location ~ ^(/_matrix|/_synapse)` regex block which has higher
specificity than a prefix match. The regex block is evaluated first by nginx's
location selection algorithm.

**docker-compose.yml fix:**

Add `depends_on` to the synapse-admin service so it starts after synapse is healthy:

```yaml
  synapse-admin:
    container_name: synapse-admin
    image: docker.io/awesometechnologies/synapse-admin:0.10.3
    ports:
      - "127.0.0.1:8081:80"
    restart: unless-stopped
    depends_on:
      synapse:
        condition: service_healthy
```

**Verify nginx config is valid after edits:**
Run: `docker run --rm -v $(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro nginx:alpine nginx -t`
(or podman equivalent). If nginx -t fails, fix syntax before finishing.
  </action>
  <verify>
    <automated>
      # Check the 301 redirect block is present
      grep -q "return 301.*admin/" /home/reset/Coding/ShadowrunMatrixClient/nginx.conf && \
      # Check the prefix location block with trailing slash proxy_pass
      grep -q "location /admin/" /home/reset/Coding/ShadowrunMatrixClient/nginx.conf && \
      grep -q "proxy_pass http://synapse-admin:80/;" /home/reset/Coding/ShadowrunMatrixClient/nginx.conf && \
      # Check depends_on was added in docker-compose.yml
      grep -A5 "synapse-admin:" /home/reset/Coding/ShadowrunMatrixClient/docker-compose.yml | grep -q "depends_on" && \
      echo "PASS" || echo "FAIL"
    </automated>
  </verify>
  <done>
    - /admin redirects to /admin/ (301)
    - /admin/* proxies to synapse-admin:80/ with prefix stripped
    - synapse-admin depends_on synapse (service_healthy)
    - No conflict with /_synapse/admin API paths
    - nginx -t reports syntax OK
  </done>
</task>

</tasks>

<verification>
Manual smoke test after `docker compose up -d`:
1. Visit https://YOUR_DOMAIN/admin — should redirect to /admin/
2. Visit https://YOUR_DOMAIN/admin/ — synapse-admin login page loads with styles/JS
3. Visit https://YOUR_DOMAIN/ — React SPA loads normally (not synapse-admin)
4. Visit https://YOUR_DOMAIN/_matrix/client/versions — returns JSON from synapse (not broken)
5. In synapse-admin, enter homeserver URL `https://YOUR_DOMAIN` and log in with admin credentials
</verification>

<success_criteria>
- synapse-admin SPA loads completely at /admin/ (login form visible, no 404 on assets)
- React app at / unaffected
- /_matrix and /_synapse API calls still work
- nginx -t passes with no errors
</success_criteria>

<output>
After completion, create `.planning/quick/7-i-added-synapse-admin-to-the-docker-comp/7-SUMMARY.md`
</output>
