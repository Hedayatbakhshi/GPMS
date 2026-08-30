/**
 * GPMS API client — talks to the Laravel backend's standard envelope:
 *   { success, message, data | errors }
 * Bearer token comes from localStorage; a 401 signals the AuthContext to
 * clear the session.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api'

export const UNAUTHORIZED_EVENT = 'gpms:unauthorized'

async function request(path, { method = 'GET', body, headers = {}, isForm = false, _retries = 2 } = {}) {
  const token = localStorage.getItem('gpms_token')
  // Tell the backend which language to answer in (en / fa / ps) so error
  // messages come back translated — matches the active UI language.
  // The backend's lang middleware reads this header and sets the locale.
  const lang = localStorage.getItem('gpms_lang') || 'en'
  const opts = { method, headers: { Accept: 'application/json', 'Accept-Language': lang, ...headers } }

  if (token) {
    opts.headers.Authorization = `Bearer ${token}`
  }
  if (body !== undefined) {
    if (isForm) {
      opts.body = body
    } else {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
  }

  const res = await fetch(`${API_BASE}${path}`, opts)

  // 429 Too Many Requests — automatically retry after the Retry-After
  // header (or a short backoff) so page loads recover gracefully.
  if (res.status === 429 && _retries > 0) {
    const retryAfter = Number(res.headers.get('Retry-After')) || 1
    await new Promise((r) => setTimeout(r, retryAfter * 1000))
    return request(path, { method, body, headers, isForm, _retries: _retries - 1 })
  }

  let payload = null
  try {
    payload = await res.json()
  } catch {
    payload = null
  }

  if (!res.ok) {
    // Fire a DOM event so AuthContext can clear the session without
    // importing this module (avoids circular dependency).
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
    }
    const msg = payload?.message || `Request failed (${res.status})`
    const error = new Error(msg)
    error.status = res.status
    error.data = payload
    // Attach translation key if backend returns an errors.* key
    if (msg && msg.startsWith('errors.')) {
      error.translationKey = msg
    }
    throw error
  }

  return payload
}

/** JSON request helper. */
export function api(path, opts) {
  return request(path, opts)
}

/** Multipart (file upload) helper. */
export function apiUpload(path, formData) {
  return request(path, { method: 'POST', body: formData, isForm: true })
}

/**
 * Authenticated file fetch — GET a file with the Bearer token and return it
 * as a blob (a plain <a href> can't carry the token). Used by both the
 * download helper and the in-app document preview.
 */
export async function fetchFile(path) {
  const token = localStorage.getItem('gpms_token')
  const lang = localStorage.getItem('gpms_lang') || 'en'
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: 'application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/octet-stream', 'Accept-Language': lang, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  })

  if (!res.ok) {
    let message = `Download failed (${res.status})`
    try {
      const payload = await res.json()
      message = payload?.message || message
    } catch {
      /* non-JSON body */
    }
    const error = new Error(message)
    error.status = res.status
    throw error
  }

  return res.blob()
}

/**
 * Authenticated file download — fetch the file as a blob and trigger a
 * browser download.
 */
export async function downloadFile(path, fallbackName = 'download') {
  const blob = await fetchFile(path)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fallbackName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
