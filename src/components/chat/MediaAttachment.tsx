import React, { useState, useEffect, useCallback } from 'react'
import ReactDOM from 'react-dom'
import { mxcToHttp, useAuthenticatedBlobUrl } from '@/lib/matrix/media'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import type { DisplayMessage } from '@/types/matrix'

// ---- Lightbox ----

interface LightboxProps {
  src: string
  onClose: () => void
}

function Lightbox({ src, onClose }: LightboxProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return ReactDOM.createPortal(
    <div className="media-lightbox-overlay" onClick={onClose}>
      <div className="media-lightbox-content" onClick={(e) => e.stopPropagation()}>
        <img src={src} className="media-lightbox-img" alt="" />
        <button className="media-lightbox-close" onClick={onClose}>[×] CLOSE</button>
      </div>
    </div>,
    document.body
  )
}

// ---- MediaImage ----

interface MediaImageProps {
  mediaUrl: string
  mediaInfo?: DisplayMessage['mediaInfo']
  body?: string
}

export function MediaImage({ mediaUrl, mediaInfo, body }: MediaImageProps) {
  const [loaded, setLoaded] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const glitch = useGlitchHover(350)

  const httpUrl = mxcToHttp(mediaUrl)
  const [blobUrl] = useAuthenticatedBlobUrl(httpUrl)

  // Aspect ratio for placeholder — prevents layout jump
  const placeholderWidth = Math.min(mediaInfo?.w ?? 300, 300)
  const aspectRatio =
    mediaInfo?.w && mediaInfo?.h ? `${mediaInfo.w}/${mediaInfo.h}` : '16/9'

  return (
    <>
      <div
        className="media-image-wrapper"
        data-text="[VIEW]"
        onClick={() => blobUrl && setLightboxOpen(true)}
        onMouseEnter={glitch.onMouseEnter}
        onMouseLeave={glitch.onMouseLeave}
      >
        {!loaded && (
          <div
            className="media-image-placeholder"
            style={{ width: placeholderWidth, aspectRatio }}
          />
        )}
        {blobUrl ? (
          <img
            src={blobUrl}
            className={`media-image${loaded ? ' media-image--loaded' : ''}`}
            style={{ maxWidth: '300px', display: loaded ? 'block' : 'none' }}
            onLoad={() => setLoaded(true)}
            alt={body || ''}
          />
        ) : (
          <div
            className="media-image-placeholder"
            style={{ width: placeholderWidth, aspectRatio }}
          />
        )}
      </div>
      {lightboxOpen && blobUrl && (
        <Lightbox src={blobUrl} onClose={() => setLightboxOpen(false)} />
      )}
    </>
  )
}

// ---- MediaFile ----

interface MediaFileProps {
  mediaUrl: string
  fileName?: string
  mediaInfo?: DisplayMessage['mediaInfo']
}

export function MediaFile({ mediaUrl, fileName, mediaInfo }: MediaFileProps) {
  const httpUrl = mxcToHttp(mediaUrl)
  const [blobUrl] = useAuthenticatedBlobUrl(httpUrl)
  const sizeStr = mediaInfo?.size ? formatFileSize(mediaInfo.size) : ''
  const displayName = fileName || 'file'

  // Programmatic download via blob URL — required because the media endpoint
  // needs Authorization header which <a href> cannot send.
  const handleDownload = useCallback(() => {
    if (!blobUrl) return
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = displayName
    a.click()
  }, [blobUrl, displayName])

  return (
    <div className="media-file-block">
      {blobUrl ? (
        <button onClick={handleDownload} className="media-file-download">
          {'[ ▶ '}
          {displayName}
          {sizeStr ? `  ${sizeStr}` : ''}
          {'  DOWNLOAD ]'}
        </button>
      ) : (
        <span className="media-file-download media-file-loading">
          {'[ ▶ '}
          {displayName}
          {sizeStr ? `  ${sizeStr}` : ''}
          {'  LOADING... ]'}
        </span>
      )}
    </div>
  )
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
