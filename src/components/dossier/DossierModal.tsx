import { useEffect, useRef, useState } from 'react'
import ReactDOM from 'react-dom'
import { getMatrixClient } from '@/lib/matrix/client'
import { mxcToHttp, useAuthenticatedBlobUrl } from '@/lib/matrix/media'
import {
  getRunnerDossier,
  RunnerDossierData,
  setAvatarUrl,
  setDisplayName,
  setRunnerDossier,
} from '@/lib/matrix/profile'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import { AvatarEditor } from './AvatarEditor'
import '@/styles/dossier.css'

interface DossierModalProps {
  userId: string
  onClose: () => void
}

export function DossierModal({ userId, onClose }: DossierModalProps) {
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [profile, setProfile] = useState<{ displayName: string; avatarMxcUri: string | null } | null>(null)
  const [dossier, setDossier] = useState<RunnerDossierData>({})
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editHandle, setEditHandle] = useState('')
  const [editRole, setEditRole] = useState('')
  const [editBio, setEditBio] = useState('')
  const [pendingAvatarMxcUri, setPendingAvatarMxcUri] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const glitchEdit = useGlitchHover(350)
  const glitchSave = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  const client = getMatrixClient()
  const selfId = client?.getUserId() ?? null
  const isSelf = userId === selfId

  // Load profile on mount
  useEffect(() => {
    async function loadProfile() {
      setLoading(true)
      try {
        if (isSelf) {
          const user = client?.getUser(userId)
          const displayName = user?.displayName ?? userId
          const avatarMxcUri = user?.avatarUrl ?? null
          const dossierData = getRunnerDossier()
          setProfile({ displayName, avatarMxcUri })
          setDossier(dossierData)
          setEditDisplayName(displayName)
          setEditHandle(dossierData.handle ?? '')
          setEditRole(dossierData.role ?? '')
          setEditBio(dossierData.bio ?? '')
        } else {
          if (!client) return
          const info = await client.getProfileInfo(userId)
          setProfile({
            displayName: info.displayname ?? userId,
            avatarMxcUri: info.avatar_url ?? null,
          })
          // Custom fields not shown for other users (account_data is private)
          setDossier({})
        }
      } catch (err) {
        console.error('Failed to load profile:', err)
        setProfile({ displayName: userId, avatarMxcUri: null })
      } finally {
        setLoading(false)
      }
    }

    void loadProfile()
  }, [userId, isSelf]) // eslint-disable-line react-hooks/exhaustive-deps

  // Escape key closes modal
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleEditClick() {
    setMode('edit')
  }

  function handleCancelEdit() {
    // Reset edit fields to loaded values
    setEditDisplayName(profile?.displayName ?? '')
    setEditHandle(dossier.handle ?? '')
    setEditRole(dossier.role ?? '')
    setEditBio(dossier.bio ?? '')
    setPendingAvatarMxcUri(null)
    setSaveError(null)
    setMode('view')
  }

  async function handleSave() {
    setSaving(true)
    setSaveError(null)

    try {
      // 1. Update display name if changed
      if (editDisplayName !== profile?.displayName) {
        await setDisplayName(editDisplayName)
      }

      // 2. Upload avatar if pending
      if (pendingAvatarMxcUri) {
        await setAvatarUrl(pendingAvatarMxcUri)
      }

      // 3. Save runner dossier fields
      await setRunnerDossier({
        handle: editHandle || undefined,
        role: editRole || undefined,
        bio: editBio || undefined,
      })

      // 4. Success — close modal
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      setSaveError(msg)
      setSaving(false)
    }
  }

  const overlayRef = useRef<HTMLDivElement>(null)

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === overlayRef.current) onClose()
  }

  const modal = (
    <div
      className="dossier-overlay"
      ref={overlayRef}
      onClick={handleOverlayClick}
    >
      <div className="dossier-panel" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="dossier-header">
          <span>// RUNNER DOSSIER</span>
          <button className="dossier-close-btn" onClick={onClose} aria-label="Close">
            [&times;]
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="dossier-loading">// LOADING...</div>
        ) : (
          <div className="dossier-body">
            {/* Avatar section */}
            {isSelf && mode === 'edit' ? (
              <AvatarEditor
                currentAvatarMxcUri={profile?.avatarMxcUri ?? null}
                onAvatarReady={(mxcUri) => setPendingAvatarMxcUri(mxcUri)}
                onError={(msg) => setSaveError(msg)}
              />
            ) : (
              <AvatarViewOnly avatarMxcUri={profile?.avatarMxcUri ?? null} displayName={profile?.displayName ?? userId} />
            )}

            {/* Fields */}
            <div className="dossier-fields">
              {mode === 'view' || !isSelf ? (
                /* View mode */
                <>
                  <div>
                    <div className="dossier-field-label">// IDENTITY</div>
                    <div className="dossier-display-name">{profile?.displayName ?? userId}</div>
                  </div>

                  {/* Custom fields — only shown for self, only when non-empty */}
                  {isSelf && dossier.handle && (
                    <div>
                      <div className="dossier-field-label">// HANDLE</div>
                      <div className="dossier-field-value">{dossier.handle}</div>
                    </div>
                  )}
                  {isSelf && dossier.role && (
                    <div>
                      <div className="dossier-field-label">// ROLE</div>
                      <div className="dossier-field-value">{dossier.role}</div>
                    </div>
                  )}
                  {isSelf && dossier.bio && (
                    <div>
                      <div className="dossier-field-label">// BIO</div>
                      <div className="dossier-field-value dossier-field-bio">{dossier.bio}</div>
                    </div>
                  )}
                </>
              ) : (
                /* Edit mode — own profile only */
                <>
                  <div>
                    <div className="dossier-field-label">// IDENTITY</div>
                    <input
                      className="dossier-input"
                      type="text"
                      value={editDisplayName}
                      onChange={(e) => setEditDisplayName(e.target.value)}
                      placeholder="Display name"
                      disabled={saving}
                    />
                  </div>
                  <div>
                    <div className="dossier-field-label">// HANDLE</div>
                    <input
                      className="dossier-input"
                      type="text"
                      value={editHandle}
                      onChange={(e) => setEditHandle(e.target.value)}
                      placeholder="Street name"
                      disabled={saving}
                    />
                  </div>
                  <div>
                    <div className="dossier-field-label">// ROLE</div>
                    <input
                      className="dossier-input"
                      type="text"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                      placeholder="e.g. Decker, Street Samurai"
                      disabled={saving}
                    />
                  </div>
                  <div>
                    <div className="dossier-field-label">// BIO</div>
                    <textarea
                      className="dossier-textarea"
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Runner background..."
                      disabled={saving}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        {!loading && (
          <div className="dossier-footer">
            {mode === 'view' && isSelf ? (
              <div className="dossier-footer-actions">
                <button
                  className="dossier-btn dossier-btn--primary"
                  onClick={handleEditClick}
                  {...glitchEdit}
                >
                  [EDIT]
                </button>
              </div>
            ) : mode === 'edit' ? (
              <>
                {saveError && <div className="dossier-error">{saveError}</div>}
                <div className="dossier-footer-actions">
                  <button
                    className="dossier-btn dossier-btn--primary"
                    onClick={handleSave}
                    disabled={saving}
                    {...glitchSave}
                  >
                    {saving ? '[SAVING...]' : '[SAVE]'}
                  </button>
                  <button
                    className="dossier-btn dossier-btn--secondary"
                    onClick={handleCancelEdit}
                    disabled={saving}
                    {...glitchCancel}
                  >
                    [CANCEL]
                  </button>
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )

  return ReactDOM.createPortal(modal, document.body)
}

// Simple read-only avatar display for view mode and other users
function AvatarViewOnly({ avatarMxcUri, displayName }: { avatarMxcUri: string | null; displayName: string }) {
  const httpUrl = avatarMxcUri ? mxcToHttp(avatarMxcUri, 128, 128) : null
  const [blobUrl] = useAuthenticatedBlobUrl(httpUrl)
  const initials = displayName ? displayName[0].toUpperCase() : '?'

  return (
    <div className="dossier-avatar-section">
      {blobUrl ? (
        <img src={blobUrl} alt={displayName} className="dossier-avatar-img" />
      ) : (
        <div className="dossier-avatar-initials">{initials}</div>
      )}
    </div>
  )
}
