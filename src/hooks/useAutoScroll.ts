import { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react'
import type { DisplayMessage } from '@/types/matrix'

/**
 * Hook for auto-scroll-to-bottom management and scroll position tracking
 *
 * Manages intelligent auto-scroll behavior:
 * - When user is at bottom: auto-scroll new messages into view
 * - When user is scrolled up: stay in place, show new messages indicator
 * - Provides manual scroll-to-bottom function
 *
 * @param scrollRef - Ref to the scrollable container
 * @param messages - Current message array
 * @returns Scroll state and control functions
 */
export function useAutoScroll(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  messages: DisplayMessage[]
) {
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [hasNewMessages, setHasNewMessages] = useState(false)
  const previousMessageCount = useRef(messages.length)
  const isInitialMount = useRef(true)

  // Track scroll position
  const checkScrollPosition = useCallback(() => {
    const container = scrollRef.current
    if (!container) return

    // Consider "at bottom" if within 50px of bottom
    const threshold = 50
    const atBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      threshold

    setIsAtBottom(atBottom)
  }, [scrollRef])

  // Scroll to bottom function
  const scrollToBottom = useCallback(() => {
    const container = scrollRef.current
    if (!container) return

    container.scrollTop = container.scrollHeight
    setIsAtBottom(true)
    setHasNewMessages(false)
  }, [scrollRef])

  // Clear new messages indicator
  const clearNewMessages = useCallback(() => {
    setHasNewMessages(false)
  }, [])

  // Set up scroll listener
  useEffect(() => {
    const container = scrollRef.current
    if (!container) return

    let debounceTimer: NodeJS.Timeout | null = null

    const handleScroll = () => {
      if (debounceTimer) clearTimeout(debounceTimer)

      debounceTimer = setTimeout(() => {
        checkScrollPosition()
      }, 100)
    }

    container.addEventListener('scroll', handleScroll)

    return () => {
      container.removeEventListener('scroll', handleScroll)
      if (debounceTimer) clearTimeout(debounceTimer)
    }
  }, [scrollRef, checkScrollPosition])

  // Handle new messages
  useEffect(() => {
    const container = scrollRef.current
    if (!container) return

    // Check if messages were added
    const messageCountChanged = messages.length !== previousMessageCount.current
    previousMessageCount.current = messages.length

    if (!messageCountChanged) return

    // On initial mount, always scroll to bottom
    if (isInitialMount.current) {
      isInitialMount.current = false
      scrollToBottom()
      return
    }

    // If user is at bottom, auto-scroll new message into view
    if (isAtBottom) {
      // Use setTimeout to ensure DOM has updated
      setTimeout(() => {
        if (container) {
          container.scrollTop = container.scrollHeight
        }
      }, 0)
    } else {
      // User is scrolled up, set new messages indicator
      setHasNewMessages(true)
    }
  }, [messages, isAtBottom, scrollRef, scrollToBottom])

  // Reset on room change (when messages array is cleared)
  useEffect(() => {
    if (messages.length === 0) {
      setHasNewMessages(false)
      setIsAtBottom(true)
      isInitialMount.current = true
      previousMessageCount.current = 0
    }
  }, [messages.length])

  return {
    isAtBottom,
    scrollToBottom,
    hasNewMessages,
    clearNewMessages,
  }
}
