---
phase: 01-foundation-authentication
plan: 01
subsystem: core-infrastructure
tags: [scaffold, matrix-sdk, auth, persistence, multi-tab]
dependency_graph:
  requires: []
  provides:
    - matrix-client-singleton
    - password-authentication
    - auth-persistence
    - sync-state-tracking
    - multi-tab-detection
  affects:
    - all-future-plans
tech_stack:
  added:
    - vite: "^7.3.1"
    - react: "^19.2.4"
    - typescript: "^5.9.3"
    - matrix-js-sdk: "^41.0.0-rc.0"
    - zustand: "^5.0.11"
    - react-type-animation: "^3.2.0"
  patterns:
    - singleton-pattern: "Matrix client module-level singleton"
    - zustand-persist: "localStorage persistence with createJSONStorage"
    - broadcast-channel: "Multi-tab session detection"
key_files:
  created:
    - package.json: "Project dependencies and scripts"
    - tsconfig.json: "TypeScript project references"
    - tsconfig.app.json: "App TypeScript configuration with path aliases"
    - vite.config.ts: "Vite bundler config with @ alias"
    - src/lib/matrix/client.ts: "Matrix client singleton management"
    - src/lib/matrix/auth.ts: "Password authentication and logout"
    - src/lib/matrix/sync.ts: "Sync state management"
    - src/stores/auth-store.ts: "Zustand auth store with persistence"
    - src/stores/connection-store.ts: "Connection and sync state tracking"
    - src/hooks/useMatrixClient.ts: "Client lifecycle hook"
    - src/hooks/useSyncState.ts: "Sync event subscription hook"
    - src/hooks/useMultiTabDetection.ts: "BroadcastChannel duplicate session detection"
    - src/types/matrix.d.ts: "Core Matrix type definitions"
  modified: []
decisions:
  - decision: "Use module-level singleton for Matrix client instead of React context"
    rationale: "Simpler lifecycle management, avoids React render cycles for SDK operations"
    alternatives: ["React Context with Provider", "Zustand store for client instance"]
  - decision: "Map matrix-js-sdk SyncState to custom SyncStatus type"
    rationale: "Provides type safety and allows future SDK version changes without breaking UI"
    alternatives: ["Use SDK SyncState directly"]
  - decision: "Persist isAuthenticated boolean alongside credentials"
    rationale: "Faster authentication checks without computing from four null checks"
    alternatives: ["Compute isAuthenticated as derived selector"]
  - decision: "Gracefully degrade multi-tab detection when BroadcastChannel unavailable"
    rationale: "Ensures app works in all browsers, accepts limitation per research"
    alternatives: ["Block app in unsupported browsers", "Use localStorage polling fallback"]
metrics:
  duration_minutes: 3
  tasks_completed: 2
  files_created: 22
  commits: 2
  lines_added: 2573
  completed_at: "2026-02-21T15:44:16Z"
---

# Phase 01 Plan 01: Project Scaffold & Core Matrix Services Summary

**One-liner:** Vite + React + TypeScript project with matrix-js-sdk integration, Zustand auth persistence, sync state management, and BroadcastChannel multi-tab detection.

## Objective

Scaffold the entire project foundation and implement all core Matrix SDK services — client singleton, password authentication, Zustand stores with localStorage persistence, sync state management, and multi-tab session detection.

**Purpose:** Establishes the complete backend-services layer that every subsequent plan builds on. No UI components — pure logic, stores, and hooks.

## What Was Built

### Task 1: Project Scaffold (Commit: 5046795)

- Initialized Vite + React + TypeScript project from scratch
- Installed dependencies: matrix-js-sdk, zustand, react-type-animation, @types/node
- Configured TypeScript with project references and path aliases (@/ → src/)
- Created environment configuration (env.ts) with homeserver URL from .env
- Defined core types: MatrixSessionData, SyncStatus, RoomType
- Set up comprehensive .gitignore (node_modules, dist, .env)
- Created minimal React app placeholder (App.tsx with "ShadowNet" text)

### Task 2: Matrix Services & Stores (Commit: 8a55bf3)

**Matrix Client Layer:**
- `client.ts`: Singleton pattern with create/get/destroy lifecycle
- `auth.ts`: Password login via loginRequest with m.login.password type
- `sync.ts`: Sync management with state mapping and event handling

**State Management:**
- `auth-store.ts`: Zustand store with localStorage persistence (key: shadowrun-auth-storage)
- `connection-store.ts`: Transient sync state tracking (not persisted)

**React Hooks:**
- `useMatrixClient`: Lifecycle hook that creates client, starts sync, handles cleanup
- `useSyncState`: Subscribes to ClientEvent.Sync and updates connection store
- `useMultiTabDetection`: BroadcastChannel-based duplicate session detection with graceful degradation

## Verification Results

All verification criteria passed:

1. ✅ `npx tsc --noEmit` — Zero TypeScript errors
2. ✅ Matrix client singleton pattern works (create/get/destroy)
3. ✅ Auth store structure ready for persistence (shadowrun-auth-storage key)
4. ✅ All exports match specified signatures
5. ✅ Project structure follows plan exactly

## Deviations from Plan

None — plan executed exactly as written. No bugs discovered, no missing functionality, no blocking issues.

## Key Implementation Details

**Authentication Flow:**
1. `loginWithPassword` creates temporary client for auth
2. Extracts well_known homeserver URL from response (falls back to provided URL)
3. Returns MatrixSessionData with all required fields
4. Auth store persists session to localStorage
5. useMatrixClient creates singleton client from persisted credentials

**Sync State Management:**
1. SDK emits ClientEvent.Sync with SyncState enum
2. Mapped to custom SyncStatus type for stability
3. Connection store tracks: syncState, isInitialSync, isConnected, retryCountdown
4. isConnected computed from syncState (SYNCING or PREPARED)
5. isInitialSync cleared on first PREPARED/SYNCING state

**Multi-Tab Detection:**
1. Each tab generates UUID via crypto.randomUUID()
2. Posts TAB_ACTIVE message on mount with userId + tabId
3. Listens for other tabs' TAB_ACTIVE with same userId but different tabId
4. Sets isDuplicate = true when detected
5. Posts TAB_CLOSED on unmount
6. Gracefully degrades when BroadcastChannel unavailable (returns false)

## Outstanding Issues

None. All functionality implemented and verified.

## Next Steps

Plan 02 will build on this foundation to create:
- Login UI component with homeserver, username, password fields
- Integration with auth store via loginWithPassword
- Multi-tab warning UI
- Error handling and loading states

Plan 03 will add:
- Main app layout with connection status
- Room list with Matrix sync integration
- Message view components

## Dependencies Satisfied

This plan provides the foundation for:
- AUTH-01: Matrix client authentication ✅
- AUTH-02: Credential persistence ✅
- AUTH-03: Multi-tab detection ✅

All future plans depend on these core services.

## Commits

| Task | Commit  | Description                                      |
| ---- | ------- | ------------------------------------------------ |
| 1    | 5046795 | Scaffold Vite project, install deps, config env |
| 2    | 8a55bf3 | Create Matrix services, stores, and hooks        |

## Self-Check

Verifying all claimed artifacts exist:

**Files:**
- ✓ package.json
- ✓ tsconfig.json
- ✓ tsconfig.app.json
- ✓ vite.config.ts
- ✓ src/lib/matrix/client.ts
- ✓ src/lib/matrix/auth.ts
- ✓ src/lib/matrix/sync.ts
- ✓ src/stores/auth-store.ts
- ✓ src/stores/connection-store.ts
- ✓ src/hooks/useMatrixClient.ts
- ✓ src/hooks/useSyncState.ts
- ✓ src/hooks/useMultiTabDetection.ts
- ✓ src/types/matrix.d.ts

**Commits:**
- ✓ 5046795 (Task 1)
- ✓ 8a55bf3 (Task 2)

**Result:** PASSED — All files and commits verified.
