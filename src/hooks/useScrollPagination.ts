import { useEffect, useRef, useCallback } from 'react'
import { getMatrixClient } from '@/lib/matrix/client'
import { useMessageStore } from '@/stores/message-store'
import type { MatrixEvent, Room } from 'matrix-js-sdk'
import type { DisplayMessage } from '@/types/matrix'

/**
 * Hook for scroll-triggered backward pagination with position preservation
 *
 * Detects when user scrolls near top of message list and loads older messages
 * while preserving scroll position to avoid jarring jumps.
 *
 * @param scrollRef - Ref to the scrollable container
 * @param roomId - Current room ID (null to disable)
 * @returns Pagination state for UI feedback
 */
export function useScrollPagination(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  roomId: string | null
) {
  const isLoadingRef = useRef(false)
  const canPaginateRef = useRef(true)
  const prependMessages = useMessageStore((s) => s.prependMessages)

  const loadOlderMessages = useCallback(async () => {
    if (!roomId || isLoadingRef.current || !canPaginateRef.current) return

    const client = getMatrixClient()
    if (!client) return

    const room = client.getRoom(roomId)
    if (!room) return

    const container = scrollRef.current
    if (!container) return

    isLoadingRef.current = true

    // Save scroll position before loading
    const savedScrollHeight = container.scrollHeight
    const savedScrollTop = container.scrollTop

    try {
      // Get live timeline
      const timeline = room.getLiveTimeline()

      // Check if more history exists
      const paginationToken = timeline.getPaginationToken('b') // 'b' for backwards
      if (!paginationToken) {
        canPaginateRef.current = false
        isLoadingRef.current = false
        return
      }

      // Get current event count for tracking new events
      const eventsBefore = timeline.getEvents().length

      // Paginate backwards (load 30 older messages)
      await client.paginateEventTimeline(timeline, { backwards: true, limit: 30 })

      // Get newly loaded events
      const allEvents = timeline.getEvents()
      const eventsAfter = allEvents.length
      const newEventCount = eventsAfter - eventsBefore

      if (newEventCount === 0) {
        canPaginateRef.current = false
        isLoadingRef.current = false
        return
      }

      // Convert newly loaded events to DisplayMessage[]
      const newEvents = allEvents.slice(0, newEventCount)
      const newMessages: DisplayMessage[] = newEvents
        .filter((event: MatrixEvent) => event.getType() === 'm.room.message')
        .map((event: MatrixEvent) => {
          const sender = event.getSender() || 'Unknown'
          const senderName = room.getMember(sender)?.name || sender

          // Bug 2 fix: redacted events must surface as tombstones even in pagination.
          // event.getContent() returns {} for redacted events (content stripped by server),
          // so body/msgtype would be empty without this explicit check.
          if (event.isRedacted()) {
            return {
              id: event.getId() || `temp_${Date.now()}`,
              body: '[message deleted]',
              sender,
              senderName,
              timestamp: event.getTs(),
              status: 'sent' as const,
              isOptimistic: false,
              isRedacted: true as const,
              isEdited: false,
            }
          }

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

      // Prepend messages to store
      if (newMessages.length > 0) {
        prependMessages(roomId, newMessages)
      }

      // Restore scroll position after messages are prepended
      // Use setTimeout to ensure DOM has updated
      setTimeout(() => {
        if (container) {
          const newScrollHeight = container.scrollHeight
          container.scrollTop = newScrollHeight - savedScrollHeight + savedScrollTop
        }
      }, 0)

      // Check if we can paginate more
      const nextToken = timeline.getPaginationToken('b')
      canPaginateRef.current = !!nextToken
    } catch (error) {
      console.error('Failed to paginate timeline:', error)
    } finally {
      isLoadingRef.current = false
    }
  }, [roomId, scrollRef, prependMessages])

  useEffect(() => {
    const container = scrollRef.current
    if (!container || !roomId) return

    // Reset pagination state on room change
    canPaginateRef.current = true

    let debounceTimer: NodeJS.Timeout | null = null

    const handleScroll = () => {
      // Debounce to avoid rapid firing
      if (debounceTimer) clearTimeout(debounceTimer)

      debounceTimer = setTimeout(() => {
        if (!container) return

        // Trigger pagination if scrolled near top (within 100px)
        if (container.scrollTop < 100) {
          loadOlderMessages()
        }
      }, 200)
    }

    container.addEventListener('scroll', handleScroll)

    return () => {
      container.removeEventListener('scroll', handleScroll)
      if (debounceTimer) clearTimeout(debounceTimer)
    }
  }, [roomId, scrollRef, loadOlderMessages])

  return {
    isLoading: isLoadingRef.current,
    canPaginate: canPaginateRef.current,
  }
}
