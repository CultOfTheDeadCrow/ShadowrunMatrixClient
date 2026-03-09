import { getMatrixClient } from '@/lib/matrix/client'
import type { DisplayMessage, MessageType } from '@/types/matrix'

/**
 * Send a text message to a Matrix room
 *
 * @param roomId - Target room ID
 * @param body - Message text content
 * @returns Promise resolving to event_id of sent message
 * @throws Error if client not initialized or send fails
 */
export async function sendTextMessage(
  roomId: string,
  body: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) {
    throw new Error('Matrix client not initialized')
  }

  const result = await client.sendEvent(roomId, 'm.room.message', {
    body,
    msgtype: 'm.text',
  })

  return result
}

/**
 * Load initial timeline messages for a room
 *
 * Reads the live timeline from the Matrix SDK and converts events
 * to DisplayMessage format for the message store.
 *
 * @param roomId - Room to load messages from
 * @returns Array of DisplayMessage objects (empty if room not found)
 */
export function loadInitialTimeline(roomId: string): DisplayMessage[] {
  const client = getMatrixClient()
  if (!client) {
    return []
  }

  const room = client.getRoom(roomId)
  if (!room) {
    return []
  }

  // Get events from live timeline
  const timeline = room.getLiveTimeline()
  const events = timeline.getEvents()

  // Filter to message events and map to DisplayMessage
  const messages: DisplayMessage[] = events
    .filter((event) => event.getType() === 'm.room.message')
    .map((event) => {
      const sender = event.getSender() || 'Unknown'
      const member = room.getMember(sender)
      const senderName = member?.name || sender
      const content = event.getContent()
      const msgtype = content.msgtype as MessageType | undefined

      const base: DisplayMessage = {
        id: event.getId() || `temp_${Date.now()}`,
        body: content.body || '',
        formattedBody: content.formatted_body,
        sender,
        senderName,
        timestamp: event.getTs(),
        status: 'sent' as const,
        isOptimistic: false,
        msgtype: msgtype ?? 'm.text',
      }

      // Check for redacted events. Two signals needed:
      // 1. event.isRedacted() — set when SDK has processed the redaction event in memory
      // 2. event.getUnsigned()?.redacted_because — set by the server on the stripped event
      //    even when the redaction event itself is outside the current sync window.
      //    This covers admin-redacted events from other users where the SDK may not
      //    have the redaction event in its local timeline but the server has flagged it.
      const isEventRedacted = event.isRedacted() || Boolean(event.getUnsigned()?.['redacted_because'])
      if (isEventRedacted) {
        base.isRedacted = true
        base.body = '[message deleted]'
        base.isEdited = false   // deleted trumps edited
      } else if (event.replacingEvent()) {
        // SDK aggregates edit content — getContent() already returns the latest body
        // when a replacing event exists in the synced timeline
        base.isEdited = true
        base.body = event.getContent().body || base.body
      }

      if (msgtype === 'm.image' || msgtype === 'm.file') {
        return {
          ...base,
          mediaUrl: content.url as string | undefined,
          mediaInfo: content.info as DisplayMessage['mediaInfo'],
          fileName: content.body,
        }
      }
      return base
    })

  return messages
}

/**
 * Send an edit to a previously sent message.
 * Creates an m.replace relationship event per Matrix Client-Server spec v1.9.
 *
 * @param roomId - Room containing the original message
 * @param originalEventId - Event ID of the message being edited
 * @param newBody - New plaintext body to replace the original
 */
export async function sendEditMessage(
  roomId: string,
  originalEventId: string,
  newBody: string
): Promise<{ event_id: string }> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  return await client.sendEvent(roomId, 'm.room.message', {
    msgtype: 'm.text',
    body: `* ${newBody}`,        // fallback body for clients that don't support edits
    'm.new_content': {
      msgtype: 'm.text',
      body: newBody,
    },
    'm.relates_to': {
      rel_type: 'm.replace',
      event_id: originalEventId,
    },
  })
}

/**
 * Redact (delete) a message event.
 * Uses the Matrix spec redaction mechanism — server removes content server-side.
 * Do NOT use custom state events for deletion; this is the correct spec mechanism.
 *
 * @param roomId - Room containing the message
 * @param eventId - Event ID to redact
 */
export async function sendRedaction(
  roomId: string,
  eventId: string
): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  await client.redactEvent(roomId, eventId)
}

/**
 * Check if the local user has admin power level (>= 100) in a specific room.
 * Power levels are room-scoped — this is per-room, not global.
 *
 * @param roomId - Room to check power level in
 * @returns true if local user's power level in the room is >= 100
 */
export function isRoomAdmin(roomId: string): boolean {
  const client = getMatrixClient()
  if (!client) return false
  const room = client.getRoom(roomId)
  const userId = client.getUserId()
  if (!room || !userId) return false
  return (room.getMember(userId)?.powerLevel ?? 0) >= 100
}
