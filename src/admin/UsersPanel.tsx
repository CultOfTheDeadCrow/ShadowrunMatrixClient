import { useEffect, useState } from 'react'
import ReactDOM from 'react-dom'
import { synapseAdminFetch } from './adminApi'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import { getMatrixClient } from '@/lib/matrix/client'

interface AdminUser {
  name: string            // Matrix user ID e.g. @alice:matrix.example.com
  displayname: string | null
  creation_ts: number     // Unix ms timestamp
  deactivated: boolean
}

interface UsersResponse {
  users: AdminUser[]
  next_token?: string
  total: number
}

interface DeactivateTarget {
  userId: string
  displayname: string | null
}

function DeactivateModal({
  target,
  onConfirm,
  onCancel,
  deactivating,
  deactivateError,
}: {
  target: DeactivateTarget
  onConfirm: () => void
  onCancel: () => void
  deactivating: boolean
  deactivateError: string | null
}) {
  const glitchConfirm = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  return ReactDOM.createPortal(
    <div className="admin-modal-overlay">
      <div className="admin-modal">
        <div className="admin-modal-title">// DEACTIVATE USER</div>
        <div className="admin-modal-body">
          <p>
            Deactivate {target.userId}? This cannot be undone. The account will be
            permanently disabled.
          </p>
          <p className="admin-modal-warning">// WARNING: This action is irreversible.</p>
          {deactivateError && (
            <p className="admin-error">{deactivateError}</p>
          )}
        </div>
        <div className="admin-modal-actions">
          <button
            className="admin-btn admin-btn--danger"
            onClick={onConfirm}
            disabled={deactivating}
            {...glitchConfirm}
          >
            [CONFIRM]
          </button>
          <button
            className="admin-btn"
            onClick={onCancel}
            disabled={deactivating}
            {...glitchCancel}
          >
            [CANCEL]
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export function UsersPanel() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [nextToken, setNextToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<DeactivateTarget | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  const [deactivateError, setDeactivateError] = useState<string | null>(null)

  const ownUserId = getMatrixClient()?.getUserId()

  async function loadUsers() {
    setLoading(true)
    setError(null)
    try {
      const res = await synapseAdminFetch(
        '/_synapse/admin/v2/users?from=0&limit=100&guests=false'
      )
      if (!res.ok) throw new Error(`Failed to load users: ${res.status}`)
      const data: UsersResponse = await res.json()
      setUsers(data.users)
      setNextToken(data.next_token ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  async function loadMore() {
    if (!nextToken) return
    setLoadingMore(true)
    try {
      const res = await synapseAdminFetch(
        `/_synapse/admin/v2/users?from=${encodeURIComponent(nextToken)}&limit=100&guests=false`
      )
      if (!res.ok) throw new Error(`Failed to load more users: ${res.status}`)
      const data: UsersResponse = await res.json()
      setUsers(prev => [...prev, ...data.users])
      setNextToken(data.next_token ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more users')
    } finally {
      setLoadingMore(false)
    }
  }

  async function handleDeactivateConfirm() {
    if (!deactivateTarget) return
    setDeactivating(true)
    setDeactivateError(null)
    try {
      const res = await synapseAdminFetch(
        `/_synapse/admin/v1/deactivate/${encodeURIComponent(deactivateTarget.userId)}`,
        {
          method: 'POST',
          body: JSON.stringify({ erase: false }),
        }
      )
      if (!res.ok) throw new Error(`Deactivate failed: ${res.status}`)
      // Update local state — mark the user as deactivated
      setUsers(prev =>
        prev.map(u =>
          u.name === deactivateTarget.userId ? { ...u, deactivated: true } : u
        )
      )
      setDeactivateTarget(null)
    } catch (err) {
      setDeactivateError(err instanceof Error ? err.message : 'Deactivate failed')
    } finally {
      setDeactivating(false)
    }
  }

  useEffect(() => {
    void loadUsers()
  }, [])

  if (loading) {
    return <div className="admin-loading">// LOADING USERS...</div>
  }

  if (error) {
    return (
      <div>
        <p className="admin-error">{error}</p>
        <button className="admin-btn" onClick={() => void loadUsers()}>
          [RETRY]
        </button>
      </div>
    )
  }

  return (
    <div>
      <div className="admin-panel-header">
        <span className="admin-panel-header-title">
          // REGISTERED USERS ({users.length}{nextToken ? '+' : ''})
        </span>
      </div>

      <table className="admin-table">
        <thead>
          <tr>
            <th>USERNAME</th>
            <th>DISPLAY NAME</th>
            <th>JOINED</th>
            <th>STATUS</th>
            <th>ACTION</th>
          </tr>
        </thead>
        <tbody>
          {users.map(user => (
            <tr
              key={user.name}
              style={user.deactivated ? { opacity: 0.4 } : undefined}
            >
              <td>{user.name}</td>
              <td>{user.displayname ?? '—'}</td>
              <td>{new Date(user.creation_ts).toLocaleDateString()}</td>
              <td>{user.deactivated ? '[DEACTIVATED]' : '[ACTIVE]'}</td>
              <td>
                {!user.deactivated && user.name !== ownUserId && (
                  <DeactivateButton
                    userId={user.name}
                    displayname={user.displayname}
                    onDeactivate={setDeactivateTarget}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {nextToken && (
        <div style={{ marginTop: '1rem' }}>
          <button
            className="admin-btn"
            onClick={() => void loadMore()}
            disabled={loadingMore}
          >
            {loadingMore ? '[LOADING...]' : '[LOAD MORE]'}
          </button>
        </div>
      )}

      {deactivateTarget && (
        <DeactivateModal
          target={deactivateTarget}
          onConfirm={() => void handleDeactivateConfirm()}
          onCancel={() => {
            setDeactivateTarget(null)
            setDeactivateError(null)
          }}
          deactivating={deactivating}
          deactivateError={deactivateError}
        />
      )}
    </div>
  )
}

/**
 * Separate component so each button gets its own useGlitchHover instance.
 */
function DeactivateButton({
  userId,
  displayname,
  onDeactivate,
}: {
  userId: string
  displayname: string | null
  onDeactivate: (target: DeactivateTarget) => void
}) {
  const glitch = useGlitchHover(350)
  return (
    <button
      className="admin-btn admin-btn--danger"
      onClick={() => onDeactivate({ userId, displayname })}
      {...glitch}
    >
      [DEACTIVATE]
    </button>
  )
}
