/**
 * Shared constants for the e2e suite: backend endpoints and the deterministic
 * fixtures (users + room) that global-setup seeds before any test runs.
 */

export const HOMESERVER_URL =
  process.env.E2E_HOMESERVER_URL ?? 'http://localhost:8008'

export const SHEET_SERVICE_URL =
  process.env.E2E_SHEET_SERVICE_URL ?? 'http://localhost:8080'

/** Synapse server_name configured by dev-server.sh (SYNAPSE_SERVER_NAME=localhost). */
export const SERVER_NAME = process.env.E2E_SERVER_NAME ?? 'localhost'

export interface TestUser {
  username: string
  password: string
  /** Fully-qualified Matrix user id, e.g. @e2e-runner:localhost */
  userId: string
}

function user(username: string, password: string): TestUser {
  return { username, password, userId: `@${username}:${SERVER_NAME}` }
}

export const USERS = {
  /** Plain runner — the primary login subject for most specs. */
  runner: user('e2e-runner', 'shadowrun-e2e-pass'),
  /** Room creator; gets power level 100 and acts as GM in seeded rooms. */
  gm: user('e2e-gm', 'shadowrun-e2e-pass'),
} satisfies Record<string, TestUser>

export const FORUM_ROOM = {
  aliasLocalpart: 'e2e-forum',
  alias: `#e2e-forum:${SERVER_NAME}`,
  name: 'SMOKE-FORUM-CHANNEL',
}

export const SMOKE_ROOM = {
  /** Local part of the room alias (#e2e-smoke:localhost). */
  aliasLocalpart: 'e2e-smoke',
  alias: `#e2e-smoke:${SERVER_NAME}`,
  name: 'SMOKE-TEST-CHANNEL',
  /** Seeded message every fresh room starts with. */
  seedMessage: '>> CHANNEL SECURED // seed message from e2e fixtures',
}
