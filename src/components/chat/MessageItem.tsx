import { format } from 'date-fns'
import Markdown from 'react-markdown'
import type { DisplayMessage } from '@/types/matrix'
import { getUserColor } from '@/lib/utils/colors'
import { getUserPresence } from '@/lib/matrix/presence'
import { PresenceGlow } from '@/components/presence/PresenceGlow'
import { MediaImage, MediaFile } from '@/components/chat/MediaAttachment'

interface MessageItemProps {
  message: DisplayMessage
  showSender: boolean
  onRetry?: () => void
}

export function MessageItem({ message, showSender, onRetry }: MessageItemProps) {
  const senderColor = getUserColor(message.sender)
  const senderPresence = getUserPresence(message.sender)
  const timeString = format(new Date(message.timestamp), 'HH:mm')

  // Custom markdown components for terminal aesthetic
  const markdownComponents = {
    // Inline code and code blocks
    code({ inline, children, ...props }: any) {
      return inline ? (
        <code {...props}>{children}</code>
      ) : (
        <pre>
          <code {...props}>{children}</code>
        </pre>
      )
    },
    // Links with security filtering
    a({ href, children, ...props }: any) {
      // Filter dangerous protocols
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
    <div
      className={`message-item ${message.status === 'sending' ? 'message-sending' : ''}`}
    >
      {showSender && (
        <div className="message-header">
          <PresenceGlow presence={senderPresence} className="message-sender" subtle>
            <span style={{ color: senderColor }}>{message.senderName}</span>
          </PresenceGlow>
          <span className="message-timestamp">{timeString}</span>
        </div>
      )}
      <div className={`message-body ${message.status === 'failed' ? 'message-failed' : ''}`}>
        {!showSender && <span className="message-timestamp">{timeString}</span>}
        {message.msgtype === 'm.image' && message.mediaUrl ? (
          <MediaImage
            mediaUrl={message.mediaUrl}
            mediaInfo={message.mediaInfo}
            body={message.body}
          />
        ) : message.msgtype === 'm.file' && message.mediaUrl ? (
          <MediaFile
            mediaUrl={message.mediaUrl}
            fileName={message.fileName}
            mediaInfo={message.mediaInfo}
          />
        ) : (
          <Markdown
            allowedElements={['p', 'br', 'strong', 'em', 'code', 'pre', 'a', 'ul', 'ol', 'li']}
            components={markdownComponents}
          >
            {message.body}
          </Markdown>
        )}
        {message.status === 'failed' && (
          <div className="message-error" onClick={onRetry}>
            [SEND FAILED] {onRetry && <span className="retry-hint">Click to retry</span>}
          </div>
        )}
      </div>
    </div>
  )
}
