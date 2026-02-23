import { useEffect } from 'react'
import { RoomEvent, type MatrixEvent, type Room } from 'matrix-js-sdk'
import { getMatrixClient } from '@/lib/matrix/client'
import { useMessageStore } from '@/stores/message-store'
import type { DisplayMessage, MessageType } from '@/types/matrix'

/**
 * Subscribe to real-time timeline events for a Matrix room
 *
 * Loads initial timeline on mount and subscribes to RoomEvent.Timeline
 * for live message delivery. Automatically cleans up listener on unmount.
 *
 * @param roomId - Room to subscribe to (null to unsubscribe)
 */
export function useRoomTimeline(roomId: string | null) {
  const loadRoomMessages = useMessageStore((s) => s.loadRoomMessages)
  const addMessage = useMessageStore((s) => s.addMessage)

  useEffect(() => {
    if (!roomId) return

    // Load initial timeline on room change
    loadRoomMessages(roomId)

    const client = getMatrixClient()
    if (!client) return

    const userId = client.getUserId()

    const handleTimeline = (
      event: MatrixEvent,
      room: Room | undefined,
      toStartOfTimeline: boolean | undefined
    ) => {
      // Only process events for active room
      if (room?.roomId !== roomId) return

      // Ignore paginated (backward) results — handled by scroll pagination
      if (toStartOfTimeline) return

      // Only process message events
      if (event.getType() !== 'm.room.message') return

      const eventId = event.getId()
      if (!eventId) return

      // Convert MatrixEvent to DisplayMessage
      const r = client.getRoom(roomId)
      const sender = event.getSender() || 'Unknown'
      const senderName = r?.getMember(sender)?.name || sender
      const msgtype = event.getContent().msgtype as MessageType | undefined

      // Skip own text messages — already shown optimistically via sendMessage.
      // Media events (m.image, m.file) have no optimistic counterpart so must
      // come through here to appear in the timeline.
      if (event.getSender() === userId && (!msgtype || msgtype === 'm.text')) return

      const msg: DisplayMessage = {
        id: eventId,
        body: event.getContent().body || '',
        formattedBody: event.getContent().formatted_body,
        sender,
        senderName,
        timestamp: event.getTs(),
        status: 'sent',
        isOptimistic: false,
        msgtype: msgtype ?? 'm.text',
        ...(msgtype === 'm.image' || msgtype === 'm.file'
          ? {
              mediaUrl: event.getContent().url as string | undefined,
              mediaInfo: event.getContent().info as DisplayMessage['mediaInfo'],
              fileName: event.getContent().body,
            }
          : {}),
      }

      addMessage(roomId, msg)
    }

    // Subscribe to timeline events
    client.on(RoomEvent.Timeline, handleTimeline)

    // CRITICAL: Clean up listener to prevent memory leaks
    return () => {
      client.off(RoomEvent.Timeline, handleTimeline)
    }
  }, [roomId, loadRoomMessages, addMessage])
}
