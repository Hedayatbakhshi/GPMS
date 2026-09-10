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

// Dispatched in THIS tab when another tab announces a session end over the
// BroadcastChannel (cross-tab logout sync). The detail carries only { ts } —
// no token or user data. AuthContext listens and runs its own clearSession():
// the message is a notification, never authority.
export const REMOTE_LOGOUT_EVENT = 'gpms:remote-logout'

// Dispatched after every successful write (POST/PUT/DELETE) with the changed
// resource in `detail.resource` (e.g. '/students', '/users'). Consumers —
// the CRUD list cache, cached option lists, mounted list pages — drop stale
// copies and/or refresh live so other pages see the change without a
// re-login. The event only reaches the current tab; other tabs are notified
// through the BroadcastChannel relay below, which re-dispatches this same
// event locally.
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

// Lists that EMBED other resources' display data in their API response. When
// an embedded resource changes (e.g. a student's name is edited), every
// container that renders it must be invalidated too, so dependent dropdowns
// and rows refresh without a manual reload. Each entry is a verified relation
// from the backend payloads — keep it minimal so unrelated resources are
// never touched.
const EMBEDS = {
  // student-programs?lite=1 loads: student, degree, suggestedTopic
  '/student-programs': ['/students', '/degrees', '/suggestion-forms'],
  // defense-evaluations loads: studentProgram.student, studentProgram.suggestedTopic
  '/defense-evaluations': ['/student-programs'],
}

/**
 * Every resource affected by a write to `resource`: the resource itself plus
 * every list that embeds it (transitively). A student edit therefore also
 * invalidates `/student-programs` and `/defense-evaluations`, while leaving
 * `/universities` untouched.
 */
export function affectedResources(resource) {
  const result = new Set([resource])
  const queue = [resource]
  while (queue.length > 0) {
    const current = queue.shift()
    for (const [container, embedded] of Object.entries(EMBEDS)) {
      if (embedded.includes(current) && !result.has(container)) {
        result.add(container)
        queue.push(container)
      }
    }
  }
  return [...result]
}

// ---------------------------------------------------------------------------
// Cross-tab change relay (BroadcastChannel)
// ---------------------------------------------------------------------------
// window events are per-tab, so a write in one tab would leave every other
// tab's caches stale. Writes are broadcast on a channel; other tabs drop the
// affected caches and re-dispatch DATA_CHANGED_EVENT locally so their mounted
// pages refresh exactly like a same-tab change. Each message carries the
// sender's TAB_ID so the echoing copy of a tab's own write is ignored (no
// duplicate processing, no loops). Degrades silently to same-tab-only when
// BroadcastChannel is unavailable (private mode, older browsers).
export const DATA_CHANNEL_NAME = 'gpms:data-changed'
export const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`

let _channel = null
let _channelUnavailable = false

function initDataChannel() {
  if (_channelUnavailable) return null
  if (_channel) return _channel
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    _channelUnavailable = true
    return null
  }
  try {
    _channel = new BroadcastChannel(DATA_CHANNEL_NAME)
    _channel.onmessage = (e) => {
      const data = e.data
      if (!data || typeof data !== 'object') return
      if (data.tabId === TAB_ID) return // the echo of our own write — already handled
      // Cross-tab session end (SEC): another tab logged out, hit a 401, or
      // the session expired. The message carries only {type, tabId, ts} — no
      // token or user data — and is a notification only: AuthContext still
      // clears this tab's own state and caches itself.
      if (data.type === 'logout') {
        window.dispatchEvent(
          new CustomEvent(REMOTE_LOGOUT_EVENT, { detail: { ts: typeof data.ts === 'number' ? data.ts : 0 } }),
        )
        return
      }
      const resources = Array.isArray(data.resources) ? data.resources : []
      for (const resource of resources) {
        if (typeof resource !== 'string' || !resource.startsWith('/')) continue
        // Expand defensively (writers already send the full set): a raw
        // resource still invalidates every list that embeds it.
        for (const affected of affectedResources(resource)) {
          invalidateOptionCache(affected)
          window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { resource: affected } }))
        }
      }
    }
  } catch {
    _channelUnavailable = true
    _channel = null
    return null
  }
  return _channel
}

// Open the channel at module load so this tab receives other tabs' broadcasts
// even before it has written anything itself (a lazy open would miss them).
if (typeof window !== 'undefined') initDataChannel()

function broadcastDataChanged(resources) {
  const ch = initDataChannel()
  if (!ch) return
  try {
    ch.postMessage({ tabId: TAB_ID, resources })
  } catch {
    /* channel blocked — same-tab handling still applies */
  }
}

/**
 * Announce a session end to every other tab (cross-tab logout sync). The
 * payload is intentionally minimal — {type, tabId, ts} — with no token,
 * user, or other sensitive data; it is a notification only, never authority.
 * Each receiving tab independently clears its own state and caches. When
 * BroadcastChannel is unavailable this is a no-op and other tabs fall back
 * to the shared-localStorage `storage` event on gpms_token removal (handled
 * in AuthContext).
 */
export function broadcastLogout() {
  const ch = initDataChannel()
  if (!ch) return
  try {
    ch.postMessage({ type: 'logout', tabId: TAB_ID, ts: Date.now() })
  } catch {
    /* channel blocked — the storage-event fallback still applies */
  }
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

  // A successful write invalidates cached option lists for the resource (and
  // any list that embeds it, e.g. /student-programs embeds /students) so
  // dropdowns pick up newly created / edited / deleted records without
  // waiting for the option-cache TTL. The change is announced locally (mounted
  // list pages refresh live, see useCrud) and broadcast to other tabs so they
  // refresh too.
  if (method && method !== 'GET') {
    const resources = affectedResources(resourceBase(path))
    for (const resource of resources) invalidateOptionCache(resource)
    if (typeof window !== 'undefined') {
      for (const resource of resources) {
        window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { resource } }))
      }
    }
    broadcastDataChanged(resources)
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
