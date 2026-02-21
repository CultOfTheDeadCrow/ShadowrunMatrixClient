import { getMatrixClient } from '@/lib/matrix/client'
import type { DisplayMessage } from '@/types/matrix'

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

      return {
        id: event.getId() || `temp_${Date.now()}`,
        body: event.getContent().body || '',
        formattedBody: event.getContent().formatted_body,
        sender,
        senderName,
        timestamp: event.getTs(),
        status: 'sent' as const,
        isOptimistic: false,
      }
    })

  return messages
}
