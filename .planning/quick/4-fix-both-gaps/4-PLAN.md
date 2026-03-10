---
phase: quick-4
plan: 4
type: execute
wave: 1
depends_on: []
files_modified:
  - scripts/provision-users.sh
  - DEPLOY.md
  - .env.example
  - .gitignore
autonomous: true
requirements: [USER-01, DOCS-01, STACK-03]

must_haves:
  truths:
    - "provision-users.sh line 16 calls podman compose, not docker compose"
    - "DEPLOY.md contains zero occurrences of nginx/nginx.conf"
    - ".env.example VITE_SHEET_SERVICE_URL value is https://YOUR_DOMAIN/sheets"
    - "synapse/homeserver.yaml is listed in .gitignore"
  artifacts:
    - path: "scripts/provision-users.sh"
      provides: "User provisioning script"
      contains: "podman compose exec"
    - path: "DEPLOY.md"
      provides: "Deployment documentation"
    - path: ".env.example"
      provides: "Environment variable template"
      contains: "YOUR_DOMAIN/sheets"
    - path: ".gitignore"
      provides: "Git ignore rules"
      contains: "synapse/homeserver.yaml"
  key_links:
    - from: "scripts/provision-users.sh"
      to: "podman compose"
      via: "line 16 exec call"
      pattern: "podman compose exec synapse"
    - from: "DEPLOY.md"
      to: "nginx.conf"
      via: "sed commands and config references"
      pattern: "nginx\\.conf"
---

<objective>
Fix two deploy-blocking gaps and two advisory items identified in the v1.3 milestone audit.

Purpose: Both critical gaps cause runtime failures on the production host (podman-only, no docker binary; wrong nginx.conf path causing sed to fail and placeholders to remain). The advisory items are low-effort and prevent credential exposure + deployer misconfiguration.
Output: Four files patched; all audit gaps closed; v1.3 milestone at 19/19 requirements satisfied.
</objective>

<execution_context>
@/home/reset/.claude/get-shit-done/workflows/execute-plan.md
@/home/reset/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/STATE.md
@.planning/v1.3-MILESTONE-AUDIT.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Fix deploy-blocking gaps (GAP-01 and GAP-02)</name>
  <files>scripts/provision-users.sh, DEPLOY.md</files>
  <action>
    GAP-01 — scripts/provision-users.sh line 16:
    Change `docker compose exec synapse register_new_matrix_user \` to `podman compose exec synapse register_new_matrix_user \`
    This is a single-token change on one line. The rest of the script is correct.

    GAP-02 — DEPLOY.md has 5 occurrences of `nginx/nginx.conf`. The actual file is `nginx.conf` at repo root.
    Replace all 5 occurrences of `nginx/nginx.conf` with `nginx.conf` throughout DEPLOY.md.
    Do not change any other text. The sections affected are: section 9 (sed command), sections 10-A1 and 10-B1 (sed commands), and the troubleshooting table.
  </action>
  <verify>
    <automated>grep -n "docker compose" /home/reset/Dev/Repos/ShadowrunMatrixClient/scripts/provision-users.sh && echo "FAIL: docker still present" || echo "PASS: no docker compose"; grep -c "nginx/nginx.conf" /home/reset/Dev/Repos/ShadowrunMatrixClient/DEPLOY.md && echo "FAIL: old path still present" || echo "PASS: no nginx/nginx.conf"</automated>
  </verify>
  <done>
    - provision-users.sh contains `podman compose exec` at line 16; zero occurrences of `docker compose`
    - DEPLOY.md contains zero occurrences of `nginx/nginx.conf`; all 5 former occurrences now read `nginx.conf`
  </done>
</task>

<task type="auto">
  <name>Task 2: Fix advisory items (ADVISORY-01 and ADVISORY-02)</name>
  <files>.env.example, .gitignore</files>
  <action>
    ADVISORY-01 — .env.example line 15:
    Change `VITE_SHEET_SERVICE_URL=https://sheets.example.com` to `VITE_SHEET_SERVICE_URL=https://YOUR_DOMAIN/sheets`
    Also update the comment directly above the line from:
    `# Format: https://your-domain.com/sheets (no trailing slash)`
    to remain accurate — the format comment is already correct, only the example value needs updating.

    ADVISORY-02 — .gitignore:
    Add `synapse/homeserver.yaml` as a new line in the gitignore file, in the "Environment" or secrets section.
    Add it after the existing `# Secrets` block comment area, with a short inline comment:
    `# Synapse config — filled from template with plaintext credentials; must not be committed`
    `synapse/homeserver.yaml`
  </action>
  <verify>
    <automated>grep "VITE_SHEET_SERVICE_URL" /home/reset/Dev/Repos/ShadowrunMatrixClient/.env.example; grep "synapse/homeserver.yaml" /home/reset/Dev/Repos/ShadowrunMatrixClient/.gitignore</automated>
  </verify>
  <done>
    - .env.example VITE_SHEET_SERVICE_URL value is `https://YOUR_DOMAIN/sheets`
    - .gitignore contains `synapse/homeserver.yaml` entry
  </done>
</task>

</tasks>

<verification>
After both tasks:

1. `grep -n "docker" scripts/provision-users.sh` — no matches
2. `grep -c "nginx/nginx.conf" DEPLOY.md` — outputs 0
3. `grep "VITE_SHEET_SERVICE_URL" .env.example` — shows `https://YOUR_DOMAIN/sheets`
4. `grep "synapse/homeserver.yaml" .gitignore` — shows the entry

All four audit findings closed.
</verification>

<success_criteria>
- GAP-01 closed: provision-users.sh uses `podman compose` (USER-01 fully satisfied)
- GAP-02 closed: DEPLOY.md references `nginx.conf` at repo root everywhere (DOCS-01, TLS-01, PROXY-03 unblocked)
- ADVISORY-01 closed: .env.example VITE_SHEET_SERVICE_URL uses `YOUR_DOMAIN/sheets` format (STACK-03 accurate)
- ADVISORY-02 closed: synapse/homeserver.yaml gitignored (credential exposure prevented)
- v1.3 milestone audit score: 19/19 requirements satisfied
</success_criteria>

<output>
After completion, create `.planning/quick/4-fix-both-gaps/4-SUMMARY.md`
</output>
