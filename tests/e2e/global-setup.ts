import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { USERS, SMOKE_ROOM, FORUM_ROOM, SHEET_SERVICE_URL, HOMESERVER_URL, type TestUser } from './config'
import {
  login,
  createPublicRoom,
  joinRoom,
  resolveAlias,
  sendText,
  setStateEvent,
  seedCharacterSheet,
  waitForHomeserver,
  type Session,
} from './helpers/matrix-api'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '../..')

/**
 * Global setup: make sure the local Matrix stack is running, then seed the
 * deterministic users and the smoke room. Idempotent — safe to re-run across
 * test invocations without resetting Synapse.
 */
export default async function globalSetup() {
  await ensureStackUp()
  await seedFixtures()
}

async function ensureStackUp() {
  if (await waitForHomeserver(3000)) {
    console.log(`[e2e] Synapse reachable at ${HOMESERVER_URL}`)
    return
  }

  console.log('[e2e] Synapse not reachable — starting stack via ./dev-server.sh start')
  const result = spawnSync('./dev-server.sh', ['start'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    encoding: 'utf-8',
  })
  if (result.status !== 0) {
    throw new Error(`dev-server.sh start exited with code ${result.status}`)
  }

  if (!(await waitForHomeserver(120_000))) {
    throw new Error(
      `Synapse did not become reachable at ${HOMESERVER_URL} within timeout`
    )
  }
  console.log('[e2e] Synapse is up')
}

/**
 * Register a user via dev-server.sh (which uses the Synapse shared-secret
 * registration tool). Idempotent — ignores "user already exists" failures and
 * proceeds to log in to obtain a session.
 *
 * We use this instead of the CS API /register because open registration is
 * intentionally disabled on the dev Synapse; the shared-secret path is always
 * available regardless of that flag.
 */
async function ensureUser(user: TestUser): Promise<Session> {
  const result = spawnSync(
    './dev-server.sh',
    ['register', user.username, user.password],
    { cwd: REPO_ROOT, encoding: 'utf-8', stdio: 'pipe' }
  )
  // Non-zero exit usually means "user already exists" — treat as success.
  if (result.status !== 0 && !result.stderr?.includes('already taken')) {
    const combined = (result.stdout ?? '') + (result.stderr ?? '')
    // If the error is about the user being taken, that's fine.
    if (!combined.includes('User ID already taken') && !combined.includes('already in use')) {
      console.warn(
        `[e2e] dev-server.sh register exited ${result.status} for ${user.username} — attempting login anyway`
      )
    }
  }
  return login(user.username, user.password)
}

async function seedFixtures() {
  const runner = await ensureUser(USERS.runner)
  const gm = await ensureUser(USERS.gm)
  console.log(`[e2e] seeded users: ${runner.userId}, ${gm.userId}`)

  // Ensure the smoke room exists (created by the GM, who becomes power level 100).
  let roomId = await resolveAlias(SMOKE_ROOM.alias)
  const freshlyCreated = roomId === null
  if (!roomId) {
    roomId = await createPublicRoom(gm, SMOKE_ROOM.name, SMOKE_ROOM.aliasLocalpart)
    console.log(`[e2e] created room ${SMOKE_ROOM.alias} -> ${roomId}`)
  }

  // The runner must be *joined* — loadRooms() only surfaces joined rooms.
  await joinRoom(runner, SMOKE_ROOM.alias)

  // Seed one message in brand-new rooms so the timeline is never empty.
  if (freshlyCreated) {
    await sendText(gm, roomId, SMOKE_ROOM.seedMessage)
  }

  // Seed a forum room for forum.spec.ts tests.
  let forumRoomId = await resolveAlias(FORUM_ROOM.alias)
  if (!forumRoomId) {
    forumRoomId = await createPublicRoom(gm, FORUM_ROOM.name, FORUM_ROOM.aliasLocalpart)
    await setStateEvent(gm, forumRoomId, 'net.shadowrun.room_type', { type: 'forum' })
    console.log(`[e2e] created forum room ${FORUM_ROOM.alias} -> ${forumRoomId}`)
  }
  await joinRoom(runner, FORUM_ROOM.alias)

  // Seed a minimal character sheet for e2e-runner so dice.spec.ts can open the
  // sheet panel and trigger a dice roll. Sheet-service validates the token against
  // Synapse, so we use the runner's session.
  await seedCharacterSheet(runner, SHEET_SERVICE_URL, runner.userId, {
    attributes: {
      BOD: 4, AGI: 5, REA: 4, STR: 3,
      WIL: 3, LOG: 4, INT: 4, CHA: 3,
      EDG: 2, ESS: 6,
    },
    skills: [{ name: 'Pistols', rating: 5, linked_attr: 'AGI' }],
    gear: [],
  })
  console.log('[e2e] character sheet seeded for', runner.userId)

  console.log('[e2e] fixtures ready')
}
