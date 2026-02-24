import { useEffect, useRef, useState } from 'react'
import { mxcToHttp, uploadMedia, useAuthenticatedBlobUrl } from '@/lib/matrix/media'

interface AvatarEditorProps {
  currentAvatarMxcUri: string | null
  onAvatarReady: (mxcUri: string) => void
  onError: (msg: string) => void
}

export function AvatarEditor({ currentAvatarMxcUri, onAvatarReady, onError }: AvatarEditorProps) {
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Authenticated blob URL for the current Matrix avatar
  const avatarHttpUrl = currentAvatarMxcUri
    ? mxcToHttp(currentAvatarMxcUri, 128, 128)
    : null
  const [blobUrl] = useAuthenticatedBlobUrl(avatarHttpUrl)

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)
    }
  }, [previewObjectUrl])

  function handleAvatarClick() {
    if (uploadProgress !== null) return // busy uploading
    fileInputRef.current?.click()
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    // Revoke previous preview if any
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)

    const localPreview = URL.createObjectURL(file)
    setPreviewObjectUrl(localPreview)
    setPendingFile(file)
    setAvatarError(null)
    // Reset file input so same file can be re-selected
    e.target.value = ''
  }

  async function handleConfirm() {
    if (!pendingFile) return

    // Revoke preview before upload
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)
    setPreviewObjectUrl(null)
    setPendingFile(null)
    setUploadProgress(0)
    setAvatarError(null)

    try {
      const mxcUri = await uploadMedia(pendingFile, (p) => {
        setUploadProgress(p.loaded / p.total)
      })
      setUploadProgress(null)
      onAvatarReady(mxcUri)
    } catch (err) {
      setUploadProgress(null)
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setAvatarError('Upload failed: ' + msg)
      onError('Upload failed: ' + msg)
    }
  }

  function handleCancel() {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)
    setPreviewObjectUrl(null)
    setPendingFile(null)
    setAvatarError(null)
  }

  // Determine what to display: local preview > authenticated blob > initials
  const displaySrc = previewObjectUrl ?? blobUrl

  return (
    <div className="dossier-avatar-section">
      <div>
        <div className="dossier-avatar-wrapper" onClick={handleAvatarClick}>
          {displaySrc ? (
            <img
              src={displaySrc}
              alt="avatar"
              className="dossier-avatar-img"
            />
          ) : (
            <div className="dossier-avatar-initials">?</div>
          )}
          {uploadProgress === null && (
            <div className="dossier-avatar-edit-overlay">
              <span>[CAM]</span>
            </div>
          )}
        </div>

        {uploadProgress !== null && (
          <div className="dossier-upload-progress">
            [UPLOADING... {Math.round(uploadProgress * 100)}%]
          </div>
        )}

        {pendingFile && uploadProgress === null && (
          <div className="dossier-avatar-confirm-btns">
            <button className="dossier-btn dossier-btn--primary" onClick={handleConfirm}>
              [CONFIRM]
            </button>
            <button className="dossier-btn dossier-btn--secondary" onClick={handleCancel}>
              [CANCEL]
            </button>
          </div>
        )}

        {avatarError && (
          <div className="dossier-avatar-error">{avatarError}</div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
    </div>
  )
}
