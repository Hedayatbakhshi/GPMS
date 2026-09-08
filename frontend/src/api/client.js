/**
 * GPMS API client — talks to the Laravel backend's standard envelope:
 *   { success, message, data | errors }
 * Bearer token comes from localStorage; a 401 signals the AuthContext to
 * clear the session.
 */

import { createSessionCache, SESSION_CLEAR_EVENT } from '../utils/sessionCache'

const API_BASE = import.meta.env.VITE_API_URL || '/api'

// Upper bound for how long a 429 may delay a request. The backend's api
// limiter uses a fixed window, so Retry-After can be the whole remaining
// minute; sleeping that long makes the app look frozen with no error, so the
// wait is capped and the 429 is allowed to surface instead.
export const MAX_RETRY_AFTER_SECONDS = 5

export const UNAUTHORIZED_EVENT = 'gpms:unauthorized'
// Dispatched whenever the session ends (logout, expiry, 401) so module-level
// caches can drop entries that belong to the signed-out user. Defined in
// utils/sessionCache.js (the wipe listener lives there) and re-exported here
// so existing importers stay unchanged.
export { SESSION_CLEAR_EVENT }

// Dispatched after every successful write (POST/PUT/DELETE) with the changed
// resource in `detail.resource` (e.g. '/students', '/users'). Consumers —
// the CRUD list cache, cached option lists, mounted list pages — drop stale
// copies and/or refresh live so other pages see the change without a
// re-login.
export const DATA_CHANGED_EVENT = 'gpms:data-changed'

/**
 * The resource a path belongs to: the first path segment, with the query
 * string and any entity-id / action segments stripped. `/students/5?_method=PUT`,
 * `/students/12` and `/users/5/roles` resolve to `/students`, `/students`
 * and `/users`, so a write to any of them invalidates every cached copy of
 * that resource.
 */
export function resourceBase(path) {
  const segment = path.split('?')[0].split('/').filter(Boolean)[0] ?? ''
  return `/${segment}`
}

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

  // 429 Too Many Requests — retry after the Retry-After header (or a short
  // backoff) so page loads recover gracefully. The wait is capped: a fixed
  // window limiter can ask for the rest of the minute, and silently sleeping
  // that long is indistinguishable from a hung app.
  if (res.status === 429 && _retries > 0) {
    const requested = Number(res.headers.get('Retry-After')) || 1
    if (requested <= MAX_RETRY_AFTER_SECONDS) {
      await new Promise((r) => setTimeout(r, requested * 1000))
      return request(path, { method, body, headers, isForm, _retries: _retries - 1 })
    }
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

  // A successful write invalidates cached option lists for the same resource
  // so dropdowns pick up newly created / edited / deleted records without
  // waiting for the option-cache TTL. The change is also announced so mounted
  // list pages refresh live (see useCrud).
  if (method && method !== 'GET') {
    const resource = resourceBase(path)
    invalidateOptionCache(resource)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { resource } }))
    }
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

// ---------------------------------------------------------------------------
// Cached option lists (dropdown / select reference data)
// ---------------------------------------------------------------------------
// Pages fetch reference lists (e.g. '/student-programs?lite=1&per_page=500')
// on mount to fill selects. Re-fetching them on every navigation wastes a
// round-trip and, for the deeply related student-programs list, noticeably
// slows page entry. These lists are read-only and change rarely, so they are
// cached per session: a fresh entry is returned instantly with no network
// request, and any successful POST/PUT/DELETE to the same resource
// invalidates it immediately so new records appear in dropdowns.
const OPTION_TTL_MS = 5 * 60_000 // 5 minutes
const OPTION_MAX_ENTRIES = 100
// Option lists survive a page reload via sessionStorage, so dropdowns on a
// freshly reloaded page fill from the last-known lists while the 5-minute TTL
// still decides whether a cached list is served without a network request.
// In-flight dedup is deliberately NOT persisted (it is transient by nature).
const _optionCache = createSessionCache({ namespace: 'options', maxEntries: OPTION_MAX_ENTRIES })
const _optionInflight = new Map()

function rememberOption(path, value) {
  _optionCache.set(path, { value, ts: Date.now() })
}

/** Drop cached option lists that belong to the resource being written. */
function invalidateOptionCache(resource) {
  if (_optionCache.size === 0) return
  for (const key of [..._optionCache.keys()]) {
    if (resourceBase(key) === resource) {
      _optionCache.remove(key)
    }
  }
}

/**
 * GET a reference/option list with a session cache; resolves with the same
 * API envelope as api(). Fresh entries (< OPTION_TTL_MS) are served from
 * memory with no request; stale or missing entries are fetched once and
 * shared between concurrent callers.
 */
export function apiOptions(path) {
  const entry = _optionCache.get(path)
  if (entry && Date.now() - entry.ts <= OPTION_TTL_MS) {
    return Promise.resolve(entry.value)
  }
  const pending = _optionInflight.get(path)
  if (pending) return pending
  const fetchPromise = request(path)
    .then((env) => {
      rememberOption(path, env)
      return env
    })
    .finally(() => {
      _optionInflight.delete(path)
    })
  _optionInflight.set(path, fetchPromise)
  return fetchPromise
}

// In-flight dedup is transient and lives outside the cache manager, so clear
// it here when the session ends (the manager clears the option cache itself).
if (typeof window !== 'undefined') {
  window.addEventListener(SESSION_CLEAR_EVENT, () => {
    _optionInflight.clear()
  })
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
