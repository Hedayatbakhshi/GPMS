/**
 * GPMS API client — talks to the Laravel backend's standard envelope:
 *   { success, message, data | errors }
 * Bearer token comes from localStorage; a 401 signals the AuthContext to
 * clear the session.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api'

export const UNAUTHORIZED_EVENT = 'gpms:unauthorized'

async function request(path, { method = 'GET', body, headers = {}, isForm = false } = {}) {
  const token = localStorage.getItem('gpms_token')
  const opts = { method, headers: { Accept: 'application/json', ...headers } }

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

  let payload = null
  try {
    payload = await res.json()
  } catch {
    payload = null
  }

  if (!res.ok) {
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
    }
    const error = new Error(payload?.message || `Request failed (${res.status})`)
    error.status = res.status
    error.data = payload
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
