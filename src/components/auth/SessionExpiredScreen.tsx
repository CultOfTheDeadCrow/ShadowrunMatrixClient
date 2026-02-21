import { useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import '@/styles/terminal.css'

export function SessionExpiredScreen() {
  const clearAuth = useAuthStore((state) => state.clearAuth)

  useEffect(() => {
    // After 2 seconds, clear auth to trigger login screen
    const timer = setTimeout(() => {
      clearAuth()
    }, 2000)

    return () => clearTimeout(timer)
  }, [clearAuth])

  return (
    <div className="terminal-screen" style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <p className="terminal-error" style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>
          SESSION EXPIRED
        </p>
        <p className="terminal-text">Re-authenticate to continue</p>
      </div>
    </div>
  )
}
