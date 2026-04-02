---
phase: quick
plan: 260402-c7k
subsystem: frontend
tags: [dependencies, npm, maintenance]
dependency_graph:
  requires: []
  provides: [updated-deps]
  affects: [package.json, package-lock.json]
tech_stack:
  added: []
  patterns: [one-package-at-a-time update with test gating]
key_files:
  created: []
  modified:
    - package.json
    - package-lock.json
decisions:
  - "Updated vite before @vitejs/plugin-react major because plugin-react 6 has peer dep vite@^8.0.0"
  - "matrix-js-sdk 41.3.0-rc.0 intentionally skipped — release candidate, 41.2.0 is current stable"
metrics:
  duration: ~1200s
  completed: "2026-04-02T07:35:38Z"
  tasks: 2
  files: 2
---

# Quick Task 260402-c7k: Dependency Updates (Step-by-step with test gating) Summary

**One-liner:** All 10 outdated npm packages updated atomically with test+build gating — 4 semver-compatible, 4 major bumps (jsdom 29, TypeScript 6, vite 8, @vitejs/plugin-react 6), all 150 tests green.

## Packages Updated

| Package | From | To | Type | Result |
|---|---|---|---|---|
| @types/node | 25.3.0 | 25.5.0 | semver | committed f0c7361 |
| zustand | 5.0.11 | 5.0.12 | semver | committed 2bdaa72 |
| react-router | 7.13.1 | 7.13.2 | semver | committed 391a5ff |
| matrix-js-sdk | 41.0.0-rc.0 | 41.2.0 | semver | committed 8c07747 |
| vitest | 4.0.18 | 4.1.2 | semver | committed 1e74290 |
| @vitest/ui | 4.0.18 | 4.1.2 | semver | committed cc2c53a |
| @vitejs/plugin-react | 5.1.4 | 5.2.0 | semver | committed 562a2be |
| jsdom | 28.1.0 | 29.0.1 | major | committed ab0a6b1 |
| typescript | 5.9.3 | 6.0.2 | major | committed defc010 |
| vite | 7.3.1 | 8.0.3 | major | committed 9009483 |
| @vitejs/plugin-react | 5.2.0 | 6.0.1 | major | committed 7b451a0 |

**Skipped:** matrix-js-sdk 41.3.0-rc.0 — release candidate, not stable.

## Final Verification

- `npm test`: 26 test files, 150 tests, all passing
- `npm run build`: built in ~570ms, no errors
- `git status`: clean working tree
- `npm outdated`: only matrix-js-sdk 41.3.0-rc.0 (intentional skip — RC)

## Deviations from Plan

### Auto-handled Issues

**1. [Rule 3 - Blocking] @vitejs/plugin-react 6.0.1 peer dependency on vite@^8.0.0**
- **Found during:** Group B, @vitejs/plugin-react major attempt
- **Issue:** npm refused to install @vitejs/plugin-react@6.0.1 because it requires peer `vite@^8.0.0` but vite 7.3.1 was installed
- **Fix:** Updated vite to 8.0.3 first, then successfully installed @vitejs/plugin-react 6.0.1
- **Files modified:** package.json, package-lock.json
- **Commits:** 9009483 (vite), 7b451a0 (plugin-react)

## Known Stubs

None.

## Self-Check: PASSED

- All 11 commits verified in git log: f0c7361, 2bdaa72, 391a5ff, 8c07747, 1e74290, cc2c53a, 562a2be, ab0a6b1, defc010, 9009483, 7b451a0
- package.json exists and reflects final versions
- package-lock.json exists and is committed
- Working tree clean
