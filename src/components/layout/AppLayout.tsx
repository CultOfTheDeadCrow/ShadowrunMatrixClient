import { RoomList } from '@/components/rooms/RoomList'
import { StatusBar } from './StatusBar'
import { ConnectionOverlay } from '@/components/shared/ConnectionOverlay'
import { ChatView } from '@/components/chat/ChatView'
import { useRoomStore } from '@/stores/room-store'
import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { getMatrixClient } from '@/lib/matrix/client'
import { logoutFromMatrix } from '@/lib/matrix/auth'

export function AppLayout() {
  const { activeRoomId, rooms } = useRoomStore()
  const clearAuth = useAuthStore((state) => state.clearAuth)
  const resetConnection = useConnectionStore((state) => state.reset)
  const resetRooms = useRoomStore((state) => state.reset)

  const handleLogout = async () => {
    const client = getMatrixClient()
    if (client) {
      await logoutFromMatrix(client)
    }
    clearAuth()
    resetConnection()
    resetRooms()
  }

  // Find the active room name
  const activeRoom = rooms.find((r) => r.roomId === activeRoomId)

  return (
    <div className="app-layout">
      {/* Left sidebar with room list */}
      <aside className="app-sidebar">
        <RoomList />

        {/* Logout button in sidebar footer */}
        <div className="sidebar-footer">
          <button className="disconnect-btn" onClick={handleLogout}>
            [DISCONNECT]
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <main className="main-content" style={{ padding: activeRoomId ? 0 : '2rem' }}>
        {activeRoomId ? (
          <ChatView roomId={activeRoomId} />
        ) : (
          <div>
            <span className="terminal-dim">// Select a room to begin</span>
          </div>
        )}
      </main>

      {/* Status bar at bottom */}
      <StatusBar />

      {/* Connection overlay (conditionally rendered) */}
      <ConnectionOverlay />
    </div>
  )
}
