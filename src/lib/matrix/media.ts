import { useEffect, useState } from 'react'
import { getMatrixClient } from '@/lib/matrix/client'

export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024 // 50 MB

export interface UploadProgress {
  loaded: number
  total: number
}

export async function uploadMedia(
  file: File,
  onProgress?: (progress: UploadProgress) => void,
  abortController?: AbortController
): Promise<string> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const result = await client.uploadContent(file, {
    type: file.type || 'application/octet-stream',
    name: file.name,
    progressHandler: onProgress,
    abortController,
  })

  const { content_uri } = result
  if (!content_uri || !content_uri.startsWith('mxc://')) {
    throw new Error(`Upload returned invalid MXC URI: ${String(content_uri)}`)
  }

  return content_uri
}

export function mxcToHttp(
  mxcUri: string,
  width?: number,
  height?: number
): string | null {
  const client = getMatrixClient()
  if (!client) return null

  // useAuthentication: true is REQUIRED for Synapse 1.146+ (enforced Jan 2026)
  // NEVER call client.mxcUrlToHttp() directly — use this wrapper everywhere
  //
  // NOTE: SDK treats !!resizeMethod as isThumbnailRequest (content-repo.js:83).
  // Thumbnail endpoint REQUIRES width+height params or Synapse returns 400.
  // Only pass resizeMethod when both dimensions are provided; otherwise the SDK
  // generates a download URL which works without dimension params.
  return client.mxcUrlToHttp(
    mxcUri,
    width,
    height,
    width && height ? 'scale' : undefined,
    false,
    true,  // allowRedirects
    true   // useAuthentication — CRITICAL
  )
}

/**
 * Fetches an authenticated Matrix media URL and returns a blob URL safe to use
 * in <img src> and <a href>. The authenticated media endpoint requires an
 * Authorization header which browsers cannot send via img/anchor tags directly.
 *
 * Returns: [blobUrl | null, loading]
 * The blob URL is revoked automatically on component unmount.
 */
export function useAuthenticatedBlobUrl(
  httpUrl: string | null
): [string | null, boolean] {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!httpUrl) return

    let revoked = false
    let objectUrl: string | null = null

    setLoading(true)
    setBlobUrl(null)

    const client = getMatrixClient()
    const token = client?.getAccessToken() ?? null

    const headers: HeadersInit = {}
    if (token) headers['Authorization'] = `Bearer ${token}`

    fetch(httpUrl, { headers })
      .then((res) => {
        if (!res.ok) throw new Error(`Media fetch ${res.status}`)
        return res.blob()
      })
      .then((blob) => {
        if (revoked) return
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
      })
      .catch(() => {
        if (!revoked) setBlobUrl(null)
      })
      .finally(() => {
        if (!revoked) setLoading(false)
      })

    return () => {
      revoked = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [httpUrl])

  return [blobUrl, loading]
}

export async function getImageInfo(
  file: File
): Promise<{ w: number; h: number; mimetype: string; size: number }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl) // revoke immediately after read
      resolve({
        w: img.naturalWidth,
        h: img.naturalHeight,
        mimetype: file.type || 'application/octet-stream',
        size: file.size,
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read image dimensions'))
    }
    img.src = objectUrl
  })
}

export async function sendImageMessage(
  roomId: string,
  file: File,
  mxcUri: string
): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const info = await getImageInfo(file)

  await client.sendEvent(roomId, 'm.room.message', {
    msgtype: 'm.image',
    body: file.name,
    url: mxcUri,
    info: {
      mimetype: info.mimetype,
      size: info.size,
      w: info.w,
      h: info.h,
    },
  })
}

export async function sendFileMessage(
  roomId: string,
  file: File,
  mxcUri: string
): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  await client.sendEvent(roomId, 'm.room.message', {
    msgtype: 'm.file',
    body: file.name,
    url: mxcUri,
    info: {
      mimetype: file.type || 'application/octet-stream',
      size: file.size,
    },
  })
}
