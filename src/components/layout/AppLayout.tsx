import { RoomList } from '@/components/rooms/RoomList'
import { StatusBar } from './StatusBar'
import { ConnectionOverlay } from '@/components/shared/ConnectionOverlay'
import { DossierModal } from '@/components/dossier/DossierModal'
import { useDossierStore } from '@/stores/dossier-store'
import { ChatView } from '@/components/chat/ChatView'
import { ForumView } from '@/components/forum/ForumView'
import { VoiceBar } from '@/components/voice/VoiceBar'
import { VoicePeerPanel } from '@/components/voice/VoicePeerPanel'
import { useRoomStore } from '@/stores/room-store'
import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { useForumStore } from '@/stores/forum-store'
import { useVoiceStore } from '@/stores/voice-store'
import { useVoiceSession } from '@/hooks/useVoiceSession'
import { useAmbientGlitch } from '@/hooks/useAmbientGlitch'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import { getMatrixClient } from '@/lib/matrix/client'
import { logoutFromMatrix } from '@/lib/matrix/auth'
import { SheetPanel } from '@/components/sheet/SheetPanel'
import { useSheetStore } from '@/stores/sheet-store'

export function AppLayout() {
  const { activeRoomId, rooms } = useRoomStore()
  const clearAuth = useAuthStore((state) => state.clearAuth)
  const resetConnection = useConnectionStore((state) => state.reset)
  const resetRooms = useRoomStore((state) => state.reset)
  const resetForum = useForumStore((state) => state.reset)
  const resetVoice = useVoiceStore((state) => state.reset)
  const isInSession = useVoiceStore((state) => state.isInSession)

  const { disconnectVoice, toggleMute } = useVoiceSession()

  const { isOpen: isDossierOpen, targetUserId: dossierUserId, close: closeDossier } = useDossierStore()
  const { isOpen: isSheetOpen, targetUserId: sheetUserId, close: closeSheet } = useSheetStore()

  // Cyberpunk ambient glitch — fires unprompted on random interactive elements every 30-60s
  useAmbientGlitch(true)

  // Glitch hover for the disconnect button
  const disconnectGlitch = useGlitchHover(350)

  const handleLogout = async () => {
    // Disconnect voice session if active
    if (isInSession) {
      await disconnectVoice()
    }
    const client = getMatrixClient()
    if (client) {
      await logoutFromMatrix(client)
    }
    // WR-14: Reset connection state BEFORE clearAuth so isInitialSync returns to
    // true atomically with isAuthenticated becoming false. Without this ordering,
    // there is a one-render window where isAuthenticated=false but isInitialSync=false,
    // which hits the AppLayout branch in App.tsx before the auth check can prevent it.
    resetConnection()
    clearAuth()
    resetRooms()
    resetForum()
    resetVoice()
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
          <button className="disconnect-btn" onClick={handleLogout} {...disconnectGlitch}>
            [DISCONNECT]
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <main className="main-content" style={{ padding: activeRoomId ? 0 : '2rem' }}>
        {!activeRoomId && (
          <div>
            <span className="terminal-dim">// Select a room to begin</span>
          </div>
        )}
        {activeRoomId && activeRoom?.roomType === 'forum' && (
          <ForumView roomId={activeRoomId} />
        )}
        {activeRoomId && activeRoom?.roomType !== 'forum' && (
          <ChatView roomId={activeRoomId} />
        )}
      </main>

      {/* Voice peer panel (right sidebar, fixed position, visible when in voice session) */}
      {isInSession && <VoicePeerPanel />}

      {/* Persistent voice bar (hidden via CSS when not in session) */}
      <VoiceBar onDisconnect={disconnectVoice} onToggleMute={toggleMute} />

      {/* Status bar at bottom */}
      <StatusBar />

      {/* Connection overlay (conditionally rendered) */}
      <ConnectionOverlay />

      {/* Runner dossier modal (conditionally rendered) */}
      {isDossierOpen && dossierUserId && (
        <DossierModal userId={dossierUserId} onClose={closeDossier} />
      )}

      {/* Character sheet panel (conditionally rendered, z-index 10002 — above DossierModal) */}
      {isSheetOpen && sheetUserId && (
        <SheetPanel userId={sheetUserId} onClose={closeSheet} />
      )}
    </div>
  )
}
