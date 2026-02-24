import { useRef, useEffect, forwardRef } from 'react'
import { isSameDay } from 'date-fns'
import type { DisplayMessage } from '@/types/matrix'
import { MessageGroup } from './MessageGroup'
import { DateSeparator } from './DateSeparator'

interface MessageListProps {
  messages: DisplayMessage[]
  onRetry: (tempId: string) => void
  isLoadingHistory?: boolean
  canPaginate?: boolean
  roomId: string
  localUserId: string | null
  isAdmin: boolean
}

interface MessageGroupData {
  type: 'group' | 'separator'
  messages?: DisplayMessage[]
  date?: Date
  key: string
}

export const MessageList = forwardRef<HTMLDivElement, MessageListProps>(
  ({ messages, onRetry, isLoadingHistory = false, canPaginate = true, roomId, localUserId, isAdmin }, ref) => {
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const wasAtBottomRef = useRef(true)

    // Group messages and insert date separators
    const groupedItems: MessageGroupData[] = []

    if (messages.length > 0) {
      let currentGroup: DisplayMessage[] = []
      let currentSender: string | null = null
      let currentDay: Date | null = null
      let lastMessageTime = 0

      messages.forEach((msg, index) => {
        const msgDate = new Date(msg.timestamp)
        const msgDay = new Date(msgDate.getFullYear(), msgDate.getMonth(), msgDate.getDate())

        // Check if we need a date separator
        if (!currentDay || !isSameDay(currentDay, msgDay)) {
          // Finish current group if any
          if (currentGroup.length > 0) {
            groupedItems.push({
              type: 'group',
              messages: currentGroup,
              key: `group-${currentGroup[0].id}`,
            })
            currentGroup = []
          }

          // Add date separator
          groupedItems.push({
            type: 'separator',
            date: msgDay,
            key: `sep-${msgDay.getTime()}`,
          })

          currentDay = msgDay
          currentSender = null
        }

        // Check if we need a new group
        // New group if: different sender OR time gap > 5 minutes
        const timeGap = msg.timestamp - lastMessageTime
        const needsNewGroup =
          msg.sender !== currentSender || timeGap > 5 * 60 * 1000

        if (needsNewGroup && currentGroup.length > 0) {
          // Finish current group
          groupedItems.push({
            type: 'group',
            messages: currentGroup,
            key: `group-${currentGroup[0].id}`,
          })
          currentGroup = []
        }

        // Add message to current group
        currentGroup.push(msg)
        currentSender = msg.sender
        lastMessageTime = msg.timestamp
      })

      // Finish last group
      if (currentGroup.length > 0) {
        groupedItems.push({
          type: 'group',
          messages: currentGroup,
          key: `group-${currentGroup[0].id}`,
        })
      }
    }

    // Auto-scroll to bottom on new messages (if user was already at bottom)
    useEffect(() => {
      const container = scrollContainerRef.current
      if (!container) return

      // Check if user was at bottom before update
      const isAtBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight < 50

      if (isAtBottom) {
        container.scrollTop = container.scrollHeight
        wasAtBottomRef.current = true
      } else {
        wasAtBottomRef.current = false
      }
    }, [messages])

    // Scroll to bottom on initial load
    useEffect(() => {
      const container = scrollContainerRef.current
      if (container) {
        container.scrollTop = container.scrollHeight
      }
    }, [])

    // Expose ref to parent if provided
    useEffect(() => {
      if (typeof ref === 'function') {
        ref(scrollContainerRef.current)
      } else if (ref) {
        ref.current = scrollContainerRef.current
      }
    }, [ref])

    return (
      <div className="message-list" ref={scrollContainerRef}>
        {messages.length === 0 ? (
          <div className="empty-room">
            <span>Channel initialized. Begin transmission.</span>
          </div>
        ) : (
          <>
            {/* Pagination loading indicator */}
            {isLoadingHistory && (
              <div className="pagination-loading">Loading history...</div>
            )}

            {/* Timeline start indicator */}
            {!canPaginate && messages.length > 0 && (
              <div className="timeline-start">// Beginning of timeline</div>
            )}

            {/* Message groups */}
            {groupedItems.map((item) =>
              item.type === 'separator' ? (
                <DateSeparator key={item.key} date={item.date!} />
              ) : (
                <MessageGroup
                  key={item.key}
                  messages={item.messages!}
                  onRetry={onRetry}
                  roomId={roomId}
                  localUserId={localUserId}
                  isAdmin={isAdmin}
                />
              )
            )}
          </>
        )}
      </div>
    )
  }
)

MessageList.displayName = 'MessageList'
