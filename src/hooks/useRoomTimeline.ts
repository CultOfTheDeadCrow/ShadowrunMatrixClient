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
  const applyEdit = useMessageStore((s) => s.applyEdit)
  const applyRedaction = useMessageStore((s) => s.applyRedaction)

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

      // Route m.replace (edit) events BEFORE the sender filter.
      // Own edit confirmations have msgtype 'm.text' and sender === userId,
      // so they would be silently dropped without this early check.
      const relatesToRelType = event.getContent()?.['m.relates_to']?.rel_type
      const relatesEventId = event.getContent()?.['m.relates_to']?.event_id
      if (relatesToRelType === 'm.replace' && relatesEventId) {
        const newBody = event.getContent()?.['m.new_content']?.body || ''
        applyEdit(roomId, relatesEventId, newBody)
        return
      }

      // Bug 2 fix: if the SDK already marks this event as redacted (e.g. during
      // SDK catchup / reconnect after a network gap), add it as a tombstone directly.
      // Without this check, the message lands in the store without isRedacted:true,
      // and RoomEvent.Redaction may not re-fire for already-processed redactions.
      if (event.isRedacted()) {
        addMessage(roomId, {
          id: eventId,
          body: '[message deleted]',
          sender,
          senderName,
          timestamp: event.getTs(),
          status: 'sent',
          isOptimistic: false,
          isRedacted: true,
          isEdited: false,
        })
        return
      }

      // Skip own text messages — already shown optimistically via sendMessage.
      // Media events (m.image, m.file) have no optimistic counterpart so must
      // come through here to appear in the timeline.
      const msgtype = event.getContent().msgtype as MessageType | undefined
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

    // Redaction events arrive on RoomEvent.Redaction — NOT on RoomEvent.Timeline.
    // Must have a dedicated listener with cleanup.
    const handleRedaction = (event: MatrixEvent, room: Room | undefined) => {
      if (room?.roomId !== roomId) return
      const redactedId = event.getAssociatedId()   // ID of the event being redacted
      if (redactedId) {
        applyRedaction(roomId, redactedId)
      }
    }
    client.on(RoomEvent.Redaction, handleRedaction)

    // Bug 1 fix: own edit events echo back via RoomEvent.LocalEchoUpdated, NOT
    // RoomEvent.Timeline. The SDK processes own m.replace events through
    // handleRemoteEcho() which emits LocalEchoUpdated instead of Timeline,
    // so handleTimeline above never fires for them. We listen here to catch
    // the confirmed edit and apply isEdited:true to the original message.
    const handleLocalEchoUpdated = (
      event: MatrixEvent,
      room: Room | undefined
    ) => {
      if (room?.roomId !== roomId) return
      const relatesToRelType = event.getContent()?.['m.relates_to']?.rel_type
      const relatesEventId = event.getContent()?.['m.relates_to']?.event_id
      if (relatesToRelType === 'm.replace' && relatesEventId) {
        const newBody = event.getContent()?.['m.new_content']?.body || ''
        applyEdit(roomId, relatesEventId, newBody)
      }
    }
    client.on(RoomEvent.LocalEchoUpdated, handleLocalEchoUpdated)

    // CRITICAL: Clean up listeners to prevent memory leaks
    return () => {
      client.off(RoomEvent.Timeline, handleTimeline)
      client.off(RoomEvent.Redaction, handleRedaction)
      client.off(RoomEvent.LocalEchoUpdated, handleLocalEchoUpdated)
    }
  }, [roomId, loadRoomMessages, addMessage, applyEdit, applyRedaction])
}
