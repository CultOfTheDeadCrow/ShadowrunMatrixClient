import { useState } from 'react'
import { format } from 'date-fns'
import Markdown from 'react-markdown'
import type { DisplayMessage } from '@/types/matrix'
import { getUserColor } from '@/lib/utils/colors'
import { getUserPresence } from '@/lib/matrix/presence'
import { PresenceGlow } from '@/components/presence/PresenceGlow'
import { MediaImage, MediaFile } from '@/components/chat/MediaAttachment'
import { MessageActions } from '@/components/chat/MessageActions'
import { sendEditMessage, sendRedaction } from '@/lib/matrix/messaging'
import { useMessageStore } from '@/stores/message-store'


interface MessageItemProps {
  message: DisplayMessage
  showSender: boolean
  onRetry?: () => void
  localUserId: string | null
  isAdmin: boolean
  roomId: string
}

export function MessageItem({ message: msg, showSender, onRetry, localUserId, isAdmin, roomId }: MessageItemProps) {
  const [isEditing, setIsEditing] = useState(false)

  const senderColor = getUserColor(msg.sender)
  const senderPresence = getUserPresence(msg.sender)
  const timeString = format(new Date(msg.timestamp), 'HH:mm')

  // Action bar visibility rules
  const isOwn = msg.sender === localUserId
  const isConfirmed = !msg.isOptimistic && msg.status === 'sent'
  const canEdit = isOwn && isConfirmed && !msg.isRedacted
  const canDelete = (isOwn || isAdmin) && isConfirmed && !msg.isRedacted

  const handleEdit = () => setIsEditing(true)

  const handleSaveEdit = async (newBody: string) => {
    const trimmed = newBody.trim()
    if (!trimmed || trimmed === msg.body) {
      setIsEditing(false)
      return
    }
    // Optimistically mark as edited so the · edited indicator appears immediately.
    // Use getState() (non-reactive) to avoid subscribing MessageItem to the store.
    useMessageStore.getState().applyEdit(roomId, msg.id, trimmed)
    setIsEditing(false)
    try {
      await sendEditMessage(roomId, msg.id, trimmed)
    } catch (err) {
      console.error('[MessageItem] Edit failed:', err)
    }
  }

  const handleDelete = async () => {
    try {
      await sendRedaction(roomId, msg.id)
    } catch (err) {
      console.error('[MessageItem] Delete failed:', err)
    }
  }

  // Custom markdown components for terminal aesthetic
  const markdownComponents = {
    code({ inline, children, ...props }: any) {
      return inline ? (
        <code {...props}>{children}</code>
      ) : (
        <pre>
          <code {...props}>{children}</code>
        </pre>
      )
    },
    a({ href, children, ...props }: any) {
      if (href?.startsWith('javascript:') || href?.startsWith('data:')) {
        return <span>{children}</span>
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
          {children}
        </a>
      )
    },
  }

  return (
    <div className={`message-item ${msg.status === 'sending' ? 'message-sending' : ''}`} data-testid="message-item">
      <MessageActions
        canEdit={canEdit}
        canDelete={canDelete}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />
      {showSender && (
        <div className="message-header">
          <PresenceGlow presence={senderPresence} className="message-sender" subtle>
            <span style={{ color: senderColor }}>{msg.senderName}</span>
          </PresenceGlow>
          <span className="message-timestamp">{timeString}</span>
          {msg.isEdited && !msg.isRedacted && (
            <span className="message-edited-indicator">· edited</span>
          )}
        </div>
      )}
      <div className={`message-body ${msg.status === 'failed' ? 'message-failed' : ''}`}>
        {!showSender && (
          <>
            <span className="message-timestamp">{timeString}</span>
            {msg.isEdited && !msg.isRedacted && (
              <span className="message-edited-indicator">· edited</span>
            )}
          </>
        )}
        {msg.isRedacted ? (
          <span className="message-tombstone">[message deleted]</span>
        ) : isEditing ? (
          <textarea
            className="message-edit-textarea"
            defaultValue={msg.body}
            autoFocus
            rows={Math.max(1, msg.body.split('\n').length)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSaveEdit(e.currentTarget.value)
              }
              if (e.key === 'Escape') {
                setIsEditing(false)
              }
            }}
          />
        ) : msg.msgtype === 'm.image' && msg.mediaUrl ? (
          <MediaImage
            mediaUrl={msg.mediaUrl}
            mediaInfo={msg.mediaInfo}
            body={msg.body}
          />
        ) : msg.msgtype === 'm.file' && msg.mediaUrl ? (
          <MediaFile
            mediaUrl={msg.mediaUrl}
            fileName={msg.fileName}
            mediaInfo={msg.mediaInfo}
          />
        ) : (
          <Markdown
            allowedElements={['p', 'br', 'strong', 'em', 'code', 'pre', 'a', 'ul', 'ol', 'li']}
            components={markdownComponents}
          >
            {msg.body}
          </Markdown>
        )}
        {msg.status === 'failed' && (
          <div className="message-error" onClick={onRetry}>
            [SEND FAILED] {onRetry && <span className="retry-hint">Click to retry</span>}
          </div>
        )}
      </div>
    </div>
  )
}
