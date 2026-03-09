export interface MatrixSessionData {
  accessToken: string
  userId: string
  deviceId: string
  homeserverUrl: string
}

export type SyncStatus =
  | 'INITIAL'
  | 'PREPARED'
  | 'SYNCING'
  | 'RECONNECTING'
  | 'CATCHUP'
  | 'ERROR'
  | 'STOPPED'

export type RoomType = 'text' | 'forum' | 'voice' | 'unknown'

export type MessageStatus = 'sending' | 'sent' | 'failed'

export type MessageType = 'm.text' | 'm.image' | 'm.file' | 'm.notice'

export interface DisplayMessage {
  id: string             // event_id or temp_id for optimistic
  body: string           // plaintext message body
  formattedBody?: string // optional HTML formatted body
  sender: string         // Matrix user ID (@user:server)
  senderName: string     // Display name (fallback to userId)
  timestamp: number      // Unix timestamp ms
  status: MessageStatus  // sending/sent/failed
  isOptimistic: boolean  // true for optimistic messages not yet confirmed
  error?: string         // error message if status === 'failed'
  // Phase 7: media fields (populated for m.image and m.file events)
  msgtype?: MessageType        // undefined treated as 'm.text' by renderers
  mediaUrl?: string            // mxc:// URI — must be resolved via mxcToHttp() before use in DOM
  mediaInfo?: {
    w?: number
    h?: number
    size?: number
    mimetype?: string
  }
  fileName?: string            // original filename for m.file display (body field of the event)
  // Phase 8: message management fields
  isEdited?: boolean      // true when an m.replace event has been applied to this message
  isRedacted?: boolean    // true when the event has been redacted; body becomes '[message deleted]'
}
