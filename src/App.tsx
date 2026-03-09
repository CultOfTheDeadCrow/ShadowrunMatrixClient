import { useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router'
import { useAuthStore } from '@/stores/auth-store'
import { useConnectionStore } from '@/stores/connection-store'
import { useRoomStore } from '@/stores/room-store'
import { useMatrixClient } from '@/hooks/useMatrixClient'
import { useMultiTabDetection } from '@/hooks/useMultiTabDetection'
import { LoginScreen } from '@/components/auth/LoginScreen'
import { SyncScreen } from '@/components/auth/SyncScreen'
import { TabBlockedScreen } from '@/components/auth/TabBlockedScreen'
import { AppLayout } from '@/components/layout/AppLayout'
import { AdminLayout } from '@/admin/AdminLayout'
import '@/styles/terminal.css'
import '@/styles/crt.css'
import '@/styles/rooms.css'
import '@/styles/layout.css'
import '@/styles/chat.css'
import '@/styles/presence.css'
import '@/styles/forum.css'
import '@/styles/voice.css'
import '@/styles/media.css'
import '@/styles/dossier.css'

function AppRoot() {
  const { isAuthenticated, userId } = useAuthStore()
  const { isInitialSync, syncState } = useConnectionStore()
  const { loadRooms } = useRoomStore()
  const checkGm = useAuthStore((s) => s.checkGm)

  // Multi-tab detection
  const isDuplicate = useMultiTabDetection(userId)

  // Matrix client lifecycle
  const { client, isReady } = useMatrixClient()

  // Load rooms when client is ready and sync is complete
  useEffect(() => {
    if (client && isReady && syncState === 'SYNCING') {
      loadRooms(client)
      checkGm(client)
    }
  }, [client, isReady, syncState, loadRooms, checkGm])

  // Routing logic
  // 1. Multi-tab block
  if (isDuplicate) {
    return <TabBlockedScreen />
  }

  // 2. Not authenticated -> login screen
  if (!isAuthenticated) {
    return <LoginScreen />
  }

  // 3. Authenticated but still in initial sync -> boot screen
  if (isInitialSync) {
    return <SyncScreen onReady={() => {}} />
  }

  // 4. Authenticated and synced -> main app
  return <AppLayout />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin/*" element={<AdminLayout />} />
        <Route path="/*" element={<AppRoot />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
