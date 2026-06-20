import { apiClient, refreshSession } from '@/lib/api/http'

// Image uploads, two backends picked by the server:
// - "cloudinary": signed direct-upload - the backend mints a signature and the
//   browser uploads the file straight to Cloudinary (api_secret stays server-side).
// - "local": the browser POSTs the file to the backend, which stores it on disk
//   and serves it from /uploads. No external account needed.

type UploadConfig = { enabled: boolean; mode?: 'cloudinary' | 'local' }

type SignResponse = {
  cloud_name: string
  api_key: string
  timestamp: number
  folder: string
  signature: string
  upload_url: string
}

export async function uploadsEnabled(): Promise<boolean> {
  try {
    const res = await apiClient<UploadConfig>('/uploads/config')
    return res.enabled
  } catch {
    return false
  }
}

/**
 * Upload an image and return its hosted URL.
 * @param folder one of "flowai/avatars" | "flowai/workspaces"
 */
export async function uploadImage(file: File, folder: string): Promise<string> {
  let mode: UploadConfig['mode'] = 'local'
  try {
    mode = (await apiClient<UploadConfig>('/uploads/config')).mode ?? 'local'
  } catch {
    /* config unavailable → try the local backend, it needs no extra params */
  }
  return mode === 'cloudinary' ? uploadToCloudinary(file, folder) : uploadToBackend(file, folder)
}

async function uploadToBackend(file: File, folder: string): Promise<string> {
  const form = new FormData()
  form.append('file', file)

  // Multipart request: don't set Content-Type (the browser adds the boundary),
  // so this bypasses apiClient but keeps its refresh-on-401 behavior.
  const send = () =>
    fetch(`/api/v1/uploads/local?folder=${encodeURIComponent(folder)}`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    })

  let res = await send()
  if (res.status === 401) {
    const refreshed = await refreshSession()
    if (refreshed) res = await send()
  }
  if (!res.ok) {
    let msg = 'Upload failed'
    try {
      const body = await res.json()
      msg = body?.detail ?? body?.message ?? msg
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }
  const data = (await res.json()) as { url?: string }
  if (!data.url) throw new Error('Upload returned no URL')
  return data.url
}

async function uploadToCloudinary(file: File, folder: string): Promise<string> {
  const sig = await apiClient<SignResponse>('/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({ folder }),
  })

  const form = new FormData()
  form.append('file', file)
  form.append('api_key', sig.api_key)
  form.append('timestamp', String(sig.timestamp))
  form.append('folder', sig.folder)
  form.append('signature', sig.signature)

  const res = await fetch(sig.upload_url, { method: 'POST', body: form })
  if (!res.ok) {
    let msg = 'Upload failed'
    try {
      const body = await res.json()
      msg = body?.error?.message ?? msg
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }
  const data = (await res.json()) as { secure_url?: string; url?: string }
  const url = data.secure_url ?? data.url
  if (!url) throw new Error('Upload returned no URL')
  return url
}
