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

export type RoomType = 'text' | 'forum' | 'unknown'
