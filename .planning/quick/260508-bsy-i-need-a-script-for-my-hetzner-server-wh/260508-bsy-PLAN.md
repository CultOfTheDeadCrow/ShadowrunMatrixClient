---
phase: quick
plan: 260508-bsy
type: execute
wave: 1
depends_on: []
files_modified:
  - scripts/update-server.sh
autonomous: true
requirements: []

must_haves:
  truths:
    - "Running the script on the Hetzner server updates all OS packages"
    - "Docker images (pull-able) are updated to latest matching tags"
    - "Locally-built images (frontend, sheet-service) are rebuilt from source"
    - "All compose services are restarted with the new images"
    - "Script exits non-zero and stops on any failure (no silent half-updates)"
    - "Script prints clear section headers so the operator can follow progress in a log"
    - "Optional --reboot flag triggers a controlled reboot after compose comes back healthy"
  artifacts:
    - path: "scripts/update-server.sh"
      provides: "Single-file update + restart script"
  key_links:
    - from: "scripts/update-server.sh"
      to: "docker-compose.yml"
      via: "docker compose pull + up --build -d"
      pattern: "docker compose"
---

<objective>
Create a production-safe server update script for the Hetzner VPS that runs
as a single command and handles the full maintenance sequence: OS package
upgrades, Docker image updates, compose service restart, and optional reboot.

Purpose: Operators need a one-shot script that can be run manually or wired
into a cron job / systemd timer without requiring operator judgement at each
step.

Output: scripts/update-server.sh — executable, POSIX-compatible shell script.
</objective>

<context>
Stack summary (from STATE.md decisions):
- Host OS: Debian/Ubuntu on Hetzner Cloud VPS
- Compose services: frontend (built), sheet-service (built), couchdb, postgres, synapse, certbot
- Secrets live in secrets/*.txt — never echoed, never logged
- Hetzner Cloud Firewall manages ports (not UFW)
- Compose project directory: wherever the repo is cloned on the server (script
  must cd to its own directory so it works regardless of cwd at invocation time)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Write scripts/update-server.sh</name>
  <files>scripts/update-server.sh</files>
  <action>
Create scripts/update-server.sh as an executable POSIX sh script (#!/bin/sh).
The script must use `set -eu` so any failure aborts immediately.

Script structure (in order):

1. Resolve project root
   Determine SCRIPT_DIR using `$(cd "$(dirname "$0")" && pwd)` then set
   PROJECT_DIR to the parent: `PROJECT_DIR="$(dirname "$SCRIPT_DIR")"`.
   cd into PROJECT_DIR at the start so all docker compose commands find the
   correct docker-compose.yml and secrets/ directory.

2. Section helper
   Define a `section()` function that prints a separator line and timestamp:
   === [2026-05-08 14:32:01] OS Package Update ===

3. Parse flags
   Support one optional flag: --reboot. If passed, set REBOOT=1 (default 0).
   Any unrecognised flag prints usage and exits 1.

4. Step 1 — OS package update
   apt-get update -qq
   DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
   apt-get autoremove -y
   apt-get autoclean -y
   Print a note after: "OS packages updated."

5. Step 2 — Pull updated upstream Docker images
   docker compose pull
   This pulls couchdb:3, postgres:16-alpine, matrixdotorg/synapse:v1.146.0,
   certbot/certbot:latest. Locally-built services (frontend, sheet-service)
   are excluded automatically by compose pull.

6. Step 3 — Rebuild locally-built images and restart all services
   docker compose up --build -d --remove-orphans
   --build triggers rebuild of frontend and sheet-service Containerfiles.
   --remove-orphans cleans up any containers from removed services.
   -d leaves services running in the background.

7. Step 4 — Wait for healthchecks
   Poll until all services with healthchecks report healthy or until a 120s
   timeout expires. Exit non-zero if any service reports unhealthy.

8. Step 5 — Optional reboot
   If REBOOT=1, print notice, sleep 10, then reboot.

9. Final banner: "Update complete." and exit 0.

After writing the file, make it executable: chmod +x scripts/update-server.sh

Do not log any secret values. Do not use bash-specific syntax (no [[, no
$'...', no `local` in functions) — pure POSIX sh for broadest Debian
compatibility.
  </action>
  <verify>
    <automated>sh -n scripts/update-server.sh && echo "syntax OK"</automated>
  </verify>
  <done>
    scripts/update-server.sh exists, passes `sh -n` syntax check, is executable
    (chmod +x), contains all five steps (apt-get upgrade, docker compose pull,
    docker compose up --build, health poll, optional reboot), and accepts
    --reboot flag.
  </done>
</task>

</tasks>

<success_criteria>
- scripts/update-server.sh is a valid POSIX sh script (`sh -n` passes)
- Running it on the Hetzner server with sudo completes all five steps without operator input
- Any failure in any step aborts the script with a non-zero exit code
- --reboot flag causes a reboot after services are confirmed healthy
- No secret values are printed to stdout or stderr
</success_criteria>

<output>
After completion, create .planning/quick/260508-bsy-i-need-a-script-for-my-hetzner-server-wh/260508-bsy-SUMMARY.md
</output>
