import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuthStore } from '@/stores/auth-store'
import { synapseAdminFetch } from './adminApi'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import { RoomsPanel } from './RoomsPanel'
import { UsersPanel } from './UsersPanel'
import { env } from '@/lib/utils/env'
import './admin.css'

type AdminTab = 'rooms' | 'users'

export function AdminLayout() {
  const { isAuthenticated } = useAuthStore()
  const navigate = useNavigate()
  const [checking, setChecking] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [activeTab, setActiveTab] = useState<AdminTab>('rooms')

  const glitchBack = useGlitchHover(350)

  useEffect(() => {
    // Gate: not authenticated → redirect immediately, no API call
    if (!isAuthenticated) {
      navigate('/', { replace: true })
      return
    }

    synapseAdminFetch('/_synapse/admin/v1/server_version')
      .then(res => {
        if (res.status === 403 || !res.ok) {
          navigate('/', { replace: true })
        } else {
          setIsAdmin(true)
          setChecking(false)
          useAuthStore.getState().setIsAdmin(true)
        }
      })
      .catch(() => navigate('/', { replace: true }))
  }, [isAuthenticated, navigate])

  if (checking || !isAdmin) {
    return null // Silent — no flash of content before redirect
  }

  return (
    <div className="admin-layout">
      {/* Admin header */}
      <div className="admin-header">
        <span className="admin-header-title">// SYSOP CONSOLE //</span>
        <a href="/" className="admin-back-link" {...glitchBack}>
          [BACK TO MATRIX]
        </a>
      </div>

      {/* Tab navigation */}
      <div className="admin-tabs">
        <button
          className={`admin-tab ${activeTab === 'rooms' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('rooms')}
        >
          [ROOMS]
        </button>
        <button
          className={`admin-tab ${activeTab === 'users' ? 'admin-tab--active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          [USERS]
        </button>
      </div>

      {/* Panel area */}
      <div className="admin-panel-area">
        {activeTab === 'rooms' ? (
          <RoomsPanel />
        ) : (
          <UsersPanel />
        )}
      </div>

      {/* Build info */}
      <div style={{ padding: '0.5rem 1rem', opacity: 0.35, fontSize: '0.72rem', fontFamily: 'monospace' }}>
        // BUILD: {env.gitCommit}
      </div>
    </div>
  )
}
