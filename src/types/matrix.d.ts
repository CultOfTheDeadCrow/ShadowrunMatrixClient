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
}
