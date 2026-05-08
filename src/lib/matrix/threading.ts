import { getMatrixClient } from './client'
import type { MatrixEvent } from 'matrix-js-sdk'

export interface ThreadSummary {
  threadId: string
  title: string
  author: string
  replyCount: number
  lastActivityTs: number
  hasUnread: boolean
}

/**
 * Determine if a timeline event is a top-level forum thread root.
 * A root is an m.room.message with no m.relates_to (or no rel_type that
 * indicates it is a reply or thread-reply).
 */
function isThreadRoot(event: MatrixEvent): boolean {
  if (event.getType() !== 'm.room.message') return false

  const content = event.getContent()
  const relatesTo = content['m.relates_to']

  if (!relatesTo) return true

  const relType = relatesTo.rel_type
  // CR-07: Exclude thread replies, in-reply-to events, AND edits (m.replace).
  // Without excluding m.replace, an edit to a root message creates a duplicate
  // thread entry in the forum view.
  if (
    relType === 'm.thread' ||
    relType === 'm.in_reply_to' ||
    relType === 'm.replace'
  ) return false

  return true
}

/**
 * Build a ThreadSummary from a root MatrixEvent plus all reply events
 * already present in the room timeline.
 */
function buildThreadSummaryFromEvent(
  rootEvent: MatrixEvent,
  allEvents: MatrixEvent[],
  roomId: string
): ThreadSummary {
  const client = getMatrixClient()
  const room = client?.getRoom(roomId)

  const threadId = rootEvent.getId() ?? ''
  const content = rootEvent.getContent()

  // Title: prefer net.shadownet.thread_title, fall back to first line of body
  const rawTitle =
    (content['net.shadownet.thread_title'] as string | undefined) ??
    (content.body ?? '').split('\n')[0].slice(0, 100)
  const title: string = rawTitle || '(no title)'

  const sender = rootEvent.getSender() ?? 'Unknown'
  const author = room?.getMember(sender)?.name ?? sender

  // Replies: events in this thread (rel_type m.thread pointing at threadId)
  const replies = allEvents.filter((ev) => {
    const rel = ev.getContent()['m.relates_to']
    return rel?.rel_type === 'm.thread' && rel?.event_id === threadId
  })

  const replyCount = replies.length

  // Last activity: latest reply ts, or root ts if no replies
  const rootTs = rootEvent.getTs()
  const lastActivityTs =
    replies.length > 0
      ? Math.max(...replies.map((r) => r.getTs()))
      : rootTs

  return {
    threadId,
    title,
    author,
    replyCount,
    lastActivityTs,
    hasUnread: false,
  }
}

/**
 * Load threads for a forum room by reading the room's live timeline directly.
 * This works for threads with zero replies (which the SDK Thread API misses).
 * Returns threads sorted by lastActivityTs descending.
 */
export async function loadThreadsForRoom(roomId: string): Promise<ThreadSummary[]> {
  const client = getMatrixClient()
  if (!client) return []

  const room = client.getRoom(roomId)
  if (!room) return []

  const allEvents = room.getLiveTimeline().getEvents()

  const rootEvents = allEvents.filter(isThreadRoot)

  const summaries = rootEvents.map((ev) =>
    buildThreadSummaryFromEvent(ev, allEvents, roomId)
  )

  summaries.sort((a, b) => b.lastActivityTs - a.lastActivityTs)

  return summaries
}

/**
 * Get reply events for a thread from the room's live timeline.
 * Returns events with rel_type: 'm.thread' pointing at threadId, sorted by ts.
 */
export function getThreadReplies(roomId: string, threadId: string): MatrixEvent[] {
  const client = getMatrixClient()
  if (!client) return []

  const room = client.getRoom(roomId)
  if (!room) return []

  const allEvents = room.getLiveTimeline().getEvents()

  const replies = allEvents.filter((ev) => {
    const rel = ev.getContent()['m.relates_to']
    return rel?.rel_type === 'm.thread' && rel?.event_id === threadId
  })

  replies.sort((a, b) => a.getTs() - b.getTs())

  return replies
}

/**
 * Get the root event for a thread by event ID from the room timeline.
 */
export function getThreadRootEvent(roomId: string, threadId: string): MatrixEvent | null {
  const client = getMatrixClient()
  if (!client) return null

  const room = client.getRoom(roomId)
  if (!room) return null

  return room.findEventById(threadId) ?? null
}

/**
 * Send a reply to an existing thread using m.relates_to with rel_type: 'm.thread'.
 * Uses the SDK 4-arg sendEvent which handles thread-awareness automatically.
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
 * Stores an optional title in net.shadownet.thread_title so it can be recovered
 * from the event content when building ThreadSummary from the timeline.
 */
export async function sendNewThread(
  roomId: string,
  body: string,
  title?: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const content: Record<string, string> = {
    body,
    msgtype: 'm.text',
  }

  if (title) {
    content['net.shadownet.thread_title'] = title
  }

  return client.sendEvent(roomId, 'm.room.message', content)
}

/**
 * No-op shim — thread events are now loaded from the room live timeline,
 * not from the SDK Thread API. Kept for API compatibility.
 */
export async function ensureThreadEventsLoaded(
  _roomId: string,
  _threadId: string
): Promise<void> {
  // No-op: ThreadView reads from room.getLiveTimeline() directly
}
