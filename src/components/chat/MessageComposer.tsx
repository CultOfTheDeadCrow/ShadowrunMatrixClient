import { useState, useRef, useEffect, KeyboardEvent } from 'react'
import { sendTypingNotification } from './TypingIndicator'
import { uploadMedia, sendImageMessage, sendFileMessage, MAX_UPLOAD_SIZE_BYTES } from '@/lib/matrix/media'

// ---- Attachment state machine ----
type AttachmentState =
  | { phase: 'idle' }
  | { phase: 'preview'; file: File; objectUrl: string; isImage: boolean }
  | { phase: 'uploading'; file: File; objectUrl: string; isImage: boolean; progress: number; abortController: AbortController }
  | { phase: 'error'; file: File; objectUrl: string; isImage: boolean; errorMsg: string }

function renderProgressBar(percent: number, width = 12): string {
  const filled = Math.round((percent / 100) * width)
  const empty = width - filled
  const bar = '█'.repeat(filled) + '░'.repeat(empty)
  return `[UPLOADING... ${bar} ${percent}%]`
}

interface MessageComposerProps {
  onSend: (text: string) => void
  roomId: string
}

export function MessageComposer({ onSend, roomId }: MessageComposerProps) {
  const [text, setText] = useState('')
  const [attachment, setAttachment] = useState<AttachmentState>({ phase: 'idle' })
  const [isDragOver, setIsDragOver] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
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

  // Cleanup object URLs on unmount and state transitions
  useEffect(() => {
    return () => {
      if (attachment.phase !== 'idle') {
        URL.revokeObjectURL(attachment.objectUrl)
      }
    }
  }, [attachment])

  // ---- Attachment helpers ----
  const setAttachmentFromFile = (file: File) => {
    // Size check first — before any network request
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1)
      const maxMB = (MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)).toFixed(0)
      alert(`[FILE TOO LARGE: ${sizeMB} MB / MAX ${maxMB} MB]`)
      return
    }
    const isImage = file.type.startsWith('image/')
    const objectUrl = URL.createObjectURL(file)
    setAttachment({ phase: 'preview', file, objectUrl, isImage })
  }

  const handleRemoveAttachment = () => {
    if (attachment.phase !== 'idle') {
      if (attachment.phase === 'uploading') {
        attachment.abortController.abort()
      }
      URL.revokeObjectURL(attachment.objectUrl)
    }
    setAttachment({ phase: 'idle' })
  }

  const handleRetry = () => {
    if (attachment.phase === 'error') {
      const { file, isImage, objectUrl } = attachment
      setAttachment({ phase: 'preview', file, objectUrl, isImage })
    }
  }

  // ---- File input handlers ----
  const handleFilePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) setAttachmentFromFile(file)
    // Reset input so same file can be re-selected
    e.target.value = ''
  }

  // ---- Paste handler ----
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files ?? [])
    const imageFile = files.find((f) => f.type.startsWith('image/'))
    if (imageFile) {
      e.preventDefault() // don't paste binary data into textarea
      setAttachmentFromFile(imageFile)
    }
  }

  // ---- Drag-and-drop handlers ----
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(true)
  }
  const handleDragLeave = () => setIsDragOver(false)
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return
    setAttachmentFromFile(files[0])
  }

  // ---- Upload function ----
  const sendAttachment = async (captionText: string) => {
    if (attachment.phase !== 'preview') return

    const { file, isImage, objectUrl } = attachment
    const abortController = new AbortController()

    setAttachment({ phase: 'uploading', file, objectUrl, isImage, progress: 0, abortController })

    try {
      const mxcUri = await uploadMedia(
        file,
        ({ loaded, total }) => {
          const percent = total > 0 ? Math.round((loaded / total) * 100) : 0
          setAttachment((prev) =>
            prev.phase === 'uploading' ? { ...prev, progress: percent } : prev
          )
        },
        abortController
      )

      // Send caption as a text message first (if any)
      if (captionText.trim()) {
        onSend(captionText.trim())
      }

      if (isImage) {
        await sendImageMessage(roomId, file, mxcUri)
      } else {
        await sendFileMessage(roomId, file, mxcUri)
      }

      URL.revokeObjectURL(objectUrl)
      setAttachment({ phase: 'idle' })
    } catch (err: unknown) {
      const error = err as Error
      if (error.name === 'AbortError') {
        URL.revokeObjectURL(objectUrl)
        setAttachment({ phase: 'idle' })
      } else {
        setAttachment((prev) =>
          prev.phase === 'uploading'
            ? { ...prev, phase: 'error', errorMsg: '[UPLOAD FAILED]' }
            : prev
        )
      }
    }
  }

  // ---- Text input handlers ----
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

      // Block send during upload
      if (attachment.phase === 'uploading') {
        return
      }

      // If attachment pending, send via upload flow
      if (attachment.phase === 'preview') {
        void sendAttachment(text)
        setText('')
        sendTypingNotification(roomId, false)
        lastTypingNotificationRef.current = 0
        return
      }

      // Normal text-only send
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
    <div
      className={`message-composer${isDragOver ? ' drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="*/*"
        className="media-file-input-hidden"
        onChange={handleFilePickerChange}
      />

      {/* Attachment preview area */}
      {attachment.phase !== 'idle' && (
        <div className="media-attachment-preview">
          {attachment.phase === 'preview' && (
            <>
              {attachment.isImage ? (
                <img src={attachment.objectUrl} className="media-preview-thumbnail" alt="" />
              ) : (
                <span className="media-preview-chip">[{attachment.file.name}]</span>
              )}
              <button type="button" className="media-preview-remove" onClick={handleRemoveAttachment}>[×]</button>
            </>
          )}
          {attachment.phase === 'uploading' && (
            <>
              <span className="media-progress-bar">
                {renderProgressBar(attachment.progress)}
              </span>
              <button type="button" className="media-preview-abort" onClick={handleRemoveAttachment}>[ABORT]</button>
            </>
          )}
          {attachment.phase === 'error' && (
            <>
              <span className="media-error">{attachment.errorMsg}</span>
              <button type="button" className="media-preview-retry" onClick={handleRetry}>[RETRY]</button>
              <button type="button" className="media-preview-remove" onClick={handleRemoveAttachment}>[×]</button>
            </>
          )}
        </div>
      )}

      {/* Composer row: prompt prefix, textarea, attach button */}
      <div className="composer-row">
        <span className="prompt-prefix">&gt;</span>
        <textarea
          ref={textareaRef}
          className="composer-input"
          data-testid="composer-input"
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Enter message..."
          rows={1}
        />
        <button
          type="button"
          className="composer-attach-btn"
          onClick={() => fileInputRef.current?.click()}
          title="Attach file"
          disabled={attachment.phase === 'uploading'}
        >
          [ATTACH]
        </button>
      </div>
    </div>
  )
}
