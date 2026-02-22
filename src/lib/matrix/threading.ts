import type { Thread } from 'matrix-js-sdk'
import { getMatrixClient } from './client'

export interface ThreadSummary {
  threadId: string
  title: string
  author: string
  replyCount: number
  lastActivityTs: number
  hasUnread: boolean
}

function buildThreadSummary(thread: Thread, roomId: string): ThreadSummary {
  const client = getMatrixClient()
  const rootEvent = thread.rootEvent
  const body = rootEvent?.getContent().body ?? ''
  const title = body.split('\n')[0] || '(no title)'

  const sender = rootEvent?.getSender() ?? 'Unknown'
  const room = client?.getRoom(roomId)
  const senderName = room?.getMember(sender)?.name ?? sender

  const lastReply = thread.lastReply()
  const lastActivityTs = lastReply?.getTs() ?? rootEvent?.getTs() ?? 0

  return {
    threadId: thread.id,
    title,
    author: senderName,
    replyCount: thread.length,
    lastActivityTs,
    hasUnread: false,
  }
}

/**
 * Load threads for a forum room. Always awaits fetchRoomThreads() before
 * calling getThreads(). Returns threads sorted by lastActivityTs descending.
 */
export async function loadThreadsForRoom(roomId: string): Promise<ThreadSummary[]> {
  const client = getMatrixClient()
  if (!client) return []

  const room = client.getRoom(roomId)
  if (!room) return []

  await room.fetchRoomThreads()

  const threads = room.getThreads()

  const summaries = threads.map((thread) => buildThreadSummary(thread, roomId))

  summaries.sort((a, b) => b.lastActivityTs - a.lastActivityTs)

  return summaries
}

/**
 * Send a reply to an existing thread using the SDK 4-arg sendEvent with threadId.
 * The SDK automatically injects m.relates_to with rel_type: 'm.thread'.
 */
export async function sendThreadReply(
  roomId: string,
  threadId: string,
  body: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  return client.sendEvent(roomId, threadId, 'm.room.message', {
    body,
    msgtype: 'm.text',
  })
}

/**
 * Create a new thread root. Sends a plain m.room.message with no m.relates_to.
 * The SDK creates a Thread object from it automatically when threadSupport: true.
 */
export async function sendNewThread(
  roomId: string,
  body: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  return client.sendEvent(roomId, 'm.room.message', {
    body,
    msgtype: 'm.text',
  })
}

/**
 * Get a single Thread object by ID (used by ThreadView to access thread.events).
 * Returns null if room or thread not found.
 */
export function getThread(roomId: string, threadId: string): Thread | null {
  const client = getMatrixClient()
  if (!client) return null

  return client.getRoom(roomId)?.getThread(threadId) ?? null
}

/**
 * Paginate thread timeline to populate thread.events (lazy-loaded by SDK).
 * Call this when opening a thread view if thread.events.length === 0.
 */
export async function ensureThreadEventsLoaded(
  roomId: string,
  threadId: string
): Promise<void> {
  const client = getMatrixClient()
  if (!client) return

  const thread = getThread(roomId, threadId)
  if (!thread) return

  if (thread.events.length === 0) {
    await client.paginateEventTimeline(thread.liveTimeline, { backwards: false })
  }
}
