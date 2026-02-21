import { useState, useRef, useEffect, KeyboardEvent } from 'react'
import { sendTypingNotification } from './TypingIndicator'

interface MessageComposerProps {
  onSend: (text: string) => void
  roomId: string
}

export function MessageComposer({ onSend, roomId }: MessageComposerProps) {
  const [text, setText] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const lastTypingNotificationRef = useRef<number>(0)

  // Auto-focus on mount and room change
  useEffect(() => {
    textareaRef.current?.focus()
  }, [roomId])

  // Auto-resize textarea based on content
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    // Reset height to recalculate
    textarea.style.height = 'auto'

    // Calculate new height (max 5 rows)
    const lineHeight = 1.4 * 16 * 0.85 // line-height * base-font-size * component-font-size
    const maxHeight = lineHeight * 5
    const newHeight = Math.min(textarea.scrollHeight, maxHeight)

    textarea.style.height = `${newHeight}px`
  }, [text])

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value
    setText(newText)

    // Send typing notification (debounced)
    const now = Date.now()
    const isTyping = newText.length > 0

    if (isTyping && now - lastTypingNotificationRef.current > 3000) {
      sendTypingNotification(roomId, true)
      lastTypingNotificationRef.current = now
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter without Shift = send
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()

      const trimmed = text.trim()
      if (trimmed) {
        onSend(trimmed)
        setText('')
        sendTypingNotification(roomId, false)
        lastTypingNotificationRef.current = 0
      }
    }
    // Shift+Enter = newline (default behavior)
  }

  // Send typing stopped when text is cleared
  useEffect(() => {
    if (text.length === 0) {
      sendTypingNotification(roomId, false)
      lastTypingNotificationRef.current = 0
    }
  }, [text, roomId])

  return (
    <div className="message-composer">
      <span className="prompt-prefix">&gt;</span>
      <textarea
        ref={textareaRef}
        className="composer-input"
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="Enter message..."
        rows={1}
      />
    </div>
  )
}
