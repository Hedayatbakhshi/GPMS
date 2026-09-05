/**
 * sessionCache.js — small session-persistent cache backing the app's data
 * caches (CRUD lists, dropdown options, dashboard stats, library rows).
 *
 * Each cache is an in-memory Map for instant reads plus a sessionStorage
 * mirror so a full page reload (F5 / Ctrl+R) restores the last-known entries
 * before the network answers — a reload behaves like SPA navigation: paint
 * the cached data, then refresh in the background.
 *
 * Storage safety:
 *  - sessionStorage is per-tab and cleared when the tab closes, which matches
 *    the caches' existing "session" semantics (no cross-tab or cross-session
 *    leakage of user data).
 *  - Every storage access is wrapped. If sessionStorage is unavailable
 *    (private mode, quota, opaque origin) the cache silently degrades to
 *    memory-only and the app keeps working.
 *  - Entries are stored under a versioned, user/org-scoped key
 *    (gpms:cache:v1:<namespace>:<scope>:<key>). The version lets future
 *    cache-format changes invalidate incompatible entries safely, and the
 *    scope (user id + org level/id from gpms_user) guarantees data written
 *    by one account is never read by another even if a session clear was
 *    missed. `clear()` wipes every key under the namespace regardless of
 *    scope.
 *  - The cache itself registers a session-end listener (see bottom of file):
 *    when the session ends, EVERY persisted entry under the versioned prefix
 *    is wiped from storage, regardless of which page chunk is loaded. This
 *    matters because route pages are code-split: a logout that happens on the
 *    dashboard must still purge entries written by a students-page module
 *    that is no longer loaded in this document.
 *
 * IMPORTANT: this is NOT a security boundary and must never be treated as
 * authoritative for access decisions. Cached data never grants permissions,
 * authorizes actions, or authenticates anyone — it cannot grant access to
 * anything the backend would deny. Laravel re-validates authentication and
 * authorization on every request; the cache only makes previously-approved
 * responses render faster.
 */

const STORAGE_PREFIX = 'gpms:cache:v1:'
const MAX_PERSIST_BYTES = 1_000_000 // don't persist values larger than ~1 MB

// Session-end signal, dispatched by AuthContext on logout / 401 / expiry.
// Defined here (not in api/client.js) so the wipe listener below can use it
// without a circular import; api/client.js re-exports it unchanged.
export const SESSION_CLEAR_EVENT = 'gpms:session-cleared'

// Every cache instance created so far — the session-end listener clears them
// all (memory + storage) in one place.
const _instances = new Set()

let _storage = null
let _storageChecked = false

/**
 * The current user's scope (from gpms_user) — 'anon' when signed out.
 *
 * Combines the user id with the org level/id carried by /auth/me so persisted
 * data is keyed by the exact identity that fetched it: e.g. 'u7:ouniversity:3'.
 * A different account — or the same account switched to another org scope —
 * resolves to a different prefix and can never read the previous scope's
 * entries, not even briefly. This is defense-in-depth only; it is NOT an
 * authorization mechanism — Laravel remains the sole authority.
 */
function getScope() {
  try {
    const raw = window.localStorage.getItem('gpms_user')
    if (!raw) return 'anon'
    const u = JSON.parse(raw)
    if (!u) return 'anon'
    let scope = u.id != null ? `u${u.id}` : u.username || 'anon'
    const org = u.organization
    if (org && org.level && org.id != null) scope += `:o${org.level}:${org.id}`
    return scope
  } catch {
    return 'anon'
  }
}

/** sessionStorage when usable, otherwise null (memory-only fallback). */
function getStorage() {
  if (_storageChecked) return _storage
  _storageChecked = true
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    const s = window.sessionStorage
    // Probe — accessing sessionStorage can throw in privacy/opaque contexts.
    s.setItem('__gpms_cache_probe__', '1')
    s.removeItem('__gpms_cache_probe__')
    _storage = s
  } catch {
    _storage = null
  }
  return _storage
}

function storageKey(namespace, scope, key) {
  return `${STORAGE_PREFIX}${namespace}:${scope}:${encodeURIComponent(key)}`
}

function readPersisted(namespace, scope, key) {
  const s = getStorage()
  if (!s) return undefined
  const full = storageKey(namespace, scope, key)
  try {
    const raw = s.getItem(full)
    if (raw == null) return undefined
    return JSON.parse(raw)
  } catch {
    // Corrupt or unreadable entry — drop it so it never resurfaces.
    try {
      s.removeItem(full)
    } catch {
      /* ignore */
    }
    return undefined
  }
}

function writePersisted(namespace, scope, key, value) {
  const s = getStorage()
  if (!s) return
  try {
    const json = JSON.stringify(value)
    if (json == null || json.length > MAX_PERSIST_BYTES) return
    s.setItem(storageKey(namespace, scope, key), json)
  } catch {
    // Quota exceeded or storage blocked — keep working memory-only.
  }
}

function clearPersisted(namespace) {
  const s = getStorage()
  if (!s) return
  try {
    const prefix = `${STORAGE_PREFIX}${namespace}:`
    const doomed = []
    for (let i = 0; i < s.length; i += 1) {
      const k = s.key(i)
      if (k && k.startsWith(prefix)) doomed.push(k)
    }
    for (const k of doomed) s.removeItem(k)
  } catch {
    /* ignore */
  }
}

/**
 * Create a bounded, session-persistent cache.
 *
 * @param {string} options.namespace unique storage namespace
 * @param {number} [options.maxEntries=100] memory bound; the oldest entries
 *        are evicted (and dropped from storage) once the cache outgrows it
 * @param {number} [options.evictTtlMs=0] if > 0, entries older than this are
 *        evicted first once the cache outgrows maxEntries. Eviction priority
 *        only — entries never expire for display.
 */
export function createSessionCache({ namespace, maxEntries = 100, evictTtlMs = 0 } = {}) {
  const mem = new Map()

  function removePersisted(key) {
    const s = getStorage()
    if (!s) return
    try {
      s.removeItem(storageKey(namespace, getScope(), key))
    } catch {
      /* ignore */
    }
  }

  function evictIfNeeded() {
    if (mem.size <= maxEntries) return
    const now = Date.now()
    // Drop stale entries first (they're the least valuable to keep), then the
    // oldest ones, until the cache fits within maxEntries again.
    if (evictTtlMs > 0) {
      for (const [k, entry] of mem) {
        if (mem.size <= maxEntries) break
        if (now - entry.ts > evictTtlMs) {
          removePersisted(k)
          mem.delete(k)
        }
      }
    }
    while (mem.size > maxEntries) {
      const oldest = mem.keys().next().value
      if (oldest === undefined) break
      removePersisted(oldest)
      mem.delete(oldest)
    }
  }

  const cache = {
    /** Cached value for key (memory first, then sessionStorage), or undefined. */
    get(key) {
      if (mem.has(key)) return mem.get(key).value
      const stored = readPersisted(namespace, getScope(), key)
      if (stored !== undefined) {
        // Restore into memory so subsequent reads stay instant.
        mem.set(key, { value: stored, ts: Date.now() })
        return stored
      }
      return undefined
    },
    /** Store value in memory and mirror it to sessionStorage. */
    set(key, value) {
      mem.set(key, { value, ts: Date.now() })
      writePersisted(namespace, getScope(), key, value)
      evictIfNeeded()
    },
    has(key) {
      return this.get(key) !== undefined
    },
    /** Drop the entry from memory and sessionStorage. */
    remove(key) {
      mem.delete(key)
      removePersisted(key)
    },
    /** Keys currently held in memory (insertion order). */
    keys() {
      return [...mem.keys()]
    },
    get size() {
      return mem.size
    },
    /** Drop everything in memory and every entry under this namespace. */
    clear() {
      mem.clear()
      clearPersisted(namespace)
    },
  }
  _instances.add(cache)
  return cache
}

/** Remove every persisted entry under the versioned prefix (any namespace/scope). */
function clearAllPersisted() {
  const s = getStorage()
  if (!s) return
  try {
    const doomed = []
    for (let i = 0; i < s.length; i += 1) {
      const k = s.key(i)
      if (k && k.startsWith(STORAGE_PREFIX)) doomed.push(k)
    }
    for (const k of doomed) s.removeItem(k)
  } catch {
    /* ignore */
  }
}

// Clear every cache when the session ends. Registered here — in the module
// every page loads (via api/client.js) — so logout / 401 / expiry purges BOTH
// memory and sessionStorage, even for namespaces whose page chunk isn't loaded
// in the current document (route pages are code-split, so their module-level
// listeners may not exist on the page where the session ends).
if (typeof window !== 'undefined') {
  window.addEventListener(SESSION_CLEAR_EVENT, () => {
    for (const cache of _instances) cache.clear()
    clearAllPersisted()
  })
}