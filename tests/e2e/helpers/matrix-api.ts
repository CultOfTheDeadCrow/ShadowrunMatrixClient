/**
 * Minimal Matrix Client-Server API helpers used for seeding test data.
 *
 * We talk to the CS API with plain fetch rather than matrix-js-sdk: seeding only
 * needs register / login / createRoom / join / send, and raw HTTP avoids pulling
 * the full SDK (and its browser-oriented init) into the Node setup context.
 */
import { HOMESERVER_URL } from '../config'

const CS = `${HOMESERVER_URL}/_matrix/client/v3`

export interface Session {
  userId: string
  accessToken: string
  deviceId: string
}

interface MatrixError {
  errcode?: string
  error?: string
  // UIA fields
  session?: string
  flows?: unknown
}

async function readJson(res: Response): Promise<any> {
  const text = await res.text()
  return text ? JSON.parse(text) : {}
}

/**
 * Register a user via the m.login.dummy UIA flow. Idempotent: an already-existing
 * user (M_USER_IN_USE) is treated as success and the existing session is returned
 * by logging in.
 */
export async function ensureUser(
  username: string,
  password: string
): Promise<Session> {
  // Step 1: kick off UIA to obtain a session token.
  const start = await fetch(`${CS}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })

  if (start.status === 200) {
    const body = await readJson(start)
    return toSession(body)
  }

  const startBody: MatrixError = await readJson(start)

  if (startBody.errcode === 'M_USER_IN_USE') {
    return login(username, password)
  }

  if (start.status !== 401 || !startBody.session) {
    throw new Error(
      `register init failed for ${username}: ${start.status} ${JSON.stringify(startBody)}`
    )
  }

  // Step 2: complete the dummy stage with the issued session.
  const finish = await fetch(`${CS}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username,
      password,
      auth: { type: 'm.login.dummy', session: startBody.session },
    }),
  })

  if (finish.status === 200) {
    return toSession(await readJson(finish))
  }

  const finishBody: MatrixError = await readJson(finish)
  if (finishBody.errcode === 'M_USER_IN_USE') {
    return login(username, password)
  }

  throw new Error(
    `register completion failed for ${username}: ${finish.status} ${JSON.stringify(finishBody)}`
  )
}

export async function login(
  username: string,
  password: string
): Promise<Session> {
  // Retry up to 5 times, honouring Synapse's retry_after_ms on 429.
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${CS}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'm.login.password',
        identifier: { type: 'm.id.user', user: username },
        password,
      }),
    })

    if (res.status === 200) return toSession(await readJson(res))

    if (res.status === 429) {
      const body = await readJson(res)
      const retryMs: number = body.retry_after_ms ?? 5000
      await sleep(retryMs + 200)
      continue
    }

    throw new Error(
      `login failed for ${username}: ${res.status} ${await res.text()}`
    )
  }
  throw new Error(`login for ${username} failed after retries`)
}

function toSession(body: any): Session {
  return {
    userId: body.user_id,
    accessToken: body.access_token,
    deviceId: body.device_id,
  }
}

/** Resolve a room alias to its id, or null if the alias does not exist. */
export async function resolveAlias(alias: string): Promise<string | null> {
  const res = await fetch(
    `${CS}/directory/room/${encodeURIComponent(alias)}`
  )
  if (res.status === 200) {
    return (await readJson(res)).room_id ?? null
  }
  if (res.status === 404) return null
  throw new Error(`resolveAlias(${alias}) failed: ${res.status}`)
}

/** Create a public chat room with the given alias localpart. Returns the room id. */
export async function createPublicRoom(
  session: Session,
  name: string,
  aliasLocalpart: string
): Promise<string> {
  const res = await fetch(`${CS}/createRoom`, {
    method: 'POST',
    headers: authHeaders(session),
    body: JSON.stringify({
      name,
      room_alias_name: aliasLocalpart,
      preset: 'public_chat',
      visibility: 'public',
    }),
  })

  if (res.status !== 200) {
    throw new Error(`createRoom(${name}) failed: ${res.status} ${await res.text()}`)
  }
  return (await readJson(res)).room_id
}

/** Join a room by id or alias. Idempotent — already-joined returns 200. */
export async function joinRoom(
  session: Session,
  roomIdOrAlias: string
): Promise<string> {
  const res = await fetch(
    `${CS}/join/${encodeURIComponent(roomIdOrAlias)}`,
    { method: 'POST', headers: authHeaders(session), body: '{}' }
  )
  if (res.status !== 200) {
    throw new Error(`join(${roomIdOrAlias}) failed: ${res.status} ${await res.text()}`)
  }
  return (await readJson(res)).room_id
}

/** Send a plain text message. Returns the event id. */
export async function sendText(
  session: Session,
  roomId: string,
  body: string
): Promise<string> {
  // A stable-ish txn id without Date.now(); uniqueness only matters within a session.
  const txnId = `e2e-${session.deviceId}-${cryptoRandom()}`
  const res = await fetch(
    `${CS}/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${txnId}`,
    {
      method: 'PUT',
      headers: authHeaders(session),
      body: JSON.stringify({ msgtype: 'm.text', body }),
    }
  )
  if (res.status !== 200) {
    throw new Error(`sendText failed: ${res.status} ${await res.text()}`)
  }
  return (await readJson(res)).event_id
}

function authHeaders(session: Session): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.accessToken}`,
  }
}

function cryptoRandom(): string {
  // Node 20+ exposes Web Crypto globally.
  return globalThis.crypto.randomUUID()
}

/** Set a room state event. Idempotent — sending same content twice is fine. */
export async function setStateEvent(
  session: Session,
  roomId: string,
  eventType: string,
  content: Record<string, unknown>,
  stateKey = ''
): Promise<void> {
  const res = await fetch(
    `${CS}/rooms/${encodeURIComponent(roomId)}/state/${encodeURIComponent(eventType)}/${encodeURIComponent(stateKey)}`,
    { method: 'PUT', headers: authHeaders(session), body: JSON.stringify(content) }
  )
  if (res.status !== 200) {
    throw new Error(`setStateEvent(${eventType}) failed: ${res.status} ${await res.text()}`)
  }
}

/** Seed a character sheet via the sheet-service PUT endpoint. */
export async function seedCharacterSheet(
  session: Session,
  sheetServiceUrl: string,
  userId: string,
  sheet: unknown
): Promise<void> {
  const res = await fetch(`${sheetServiceUrl}/sheets/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.accessToken}`,
    },
    body: JSON.stringify(sheet),
  })
  if (!res.ok) {
    throw new Error(`seedCharacterSheet failed: ${res.status} ${await res.text()}`)
  }
}

/** Poll the CS versions endpoint until the homeserver answers or the deadline passes. */
export async function waitForHomeserver(timeoutMs = 120_000): Promise<boolean> {
  const deadline = performance.now() + timeoutMs
  while (performance.now() < deadline) {
    try {
      const res = await fetch(`${HOMESERVER_URL}/_matrix/client/versions`)
      if (res.ok) return true
    } catch {
      // not up yet
    }
    await sleep(2000)
  }
  return false
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
