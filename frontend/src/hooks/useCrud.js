import { useCallback, useEffect, useRef, useState } from 'react'
import { api, DATA_CHANGED_EVENT } from '../api/client'
import { createSessionCache } from '../utils/sessionCache'

/**
 * Stale-while-revalidate cache for paginated API responses, keyed by full
 * request URL. Entries are kept for the whole session — never expired for
 * *display* — so a remounted page (navigating away and back, or a full page
 * reload) paints its last-known rows instantly instead of flashing a loading
 * skeleton, while a fresh fetch refreshes them in the background. Entries are
 * mirrored to sessionStorage so they survive F5 / Ctrl+R; TTL_MS only marks
 * entries as stale so they are evicted first when the cache grows too large.
 */
const _cache = createSessionCache({ namespace: 'crud', maxEntries: 200, evictTtlMs: 30_000 })

function cacheKey(basePath, params) {
  return `${basePath}?${params.toString()}`
}

/** The resource a cached key belongs to (first path segment). */
function keyResource(key) {
  return `/${key.split('?')[0].split('/').filter(Boolean)[0] ?? ''}`
}

/** Return the cached envelope for a request URL (any age), or null. */
function getCached(key) {
  return _cache.get(key) ?? null
}

// A successful write to a resource (from any page or code path) drops every
// cached list of that resource, so a remounted page refetches instead of
// painting rows that no longer match the server. Mounted pages refresh live
// via the per-instance listener below.
if (typeof window !== 'undefined') {
  window.addEventListener(DATA_CHANGED_EVENT, (e) => {
    const resource = e.detail?.resource
    if (!resource) return
    for (const key of [..._cache.keys()]) {
      if (keyResource(key) === resource) _cache.remove(key)
    }
  })
}

// Last-used query state per resource (page / search / filters / sort), kept
// for the session (mirrored to sessionStorage too). A list page remounts when
// the user navigates away and back or reloads the page; this lets it restore
// the exact view it had — instead of resetting to defaults — so its
// data-cache entry (above) matches and the previous rows paint immediately.
const _viewState = createSessionCache({ namespace: 'view', maxEntries: 100 })

/**
 * Generic CRUD state for a resource endpoint:
 *   const crud = useCrud('/universities', { search: true })
 * Provides paginated list + create/update/delete with automatic refresh.
 */
export function useCrud(basePath, { searchable = true, perPage = 15 } = {}) {
  // Restore the query state this resource had when the user navigated away
  // (see _viewState above), so returning shows the same page / search /
  // filters instead of resetting to defaults.
  const storedView = _viewState.get(basePath) ?? {}
  const [page, setPage] = useState(storedView.page ?? 1)
  const [search, setSearch] = useState(storedView.search ?? '')
  const [debouncedSearch, setDebouncedSearch] = useState(storedView.search ?? '')
  const [filters, setFilters] = useState(storedView.filters ?? {})
  const [sortBy, setSortBy] = useState(storedView.sortBy ?? null)
  const [sortDir, setSortDir] = useState(storedView.sortDir ?? 'asc')

  // Snapshot of the cache for the query this page opens with (the restored
  // view, or page 1 with no search on a first visit). Read synchronously on
  // the first render so a returning visit paints its previous rows on the
  // very first frame instead of flashing a loading skeleton; the mount
  // effect below refreshes them in the background.
  const initialCached = getCached(cacheKey(basePath, buildParams()))

  const [rows, setRows] = useState(() => initialCached?.data ?? [])
  const [meta, setMeta] = useState(() =>
    initialCached
      ? {
          current_page: initialCached.current_page,
          last_page: initialCached.last_page,
          total: initialCached.total,
          from: initialCached.from,
          to: initialCached.to,
        }
      : { current_page: 1, last_page: 1, total: 0, from: 0, to: 0 },
  )
  // With a cached entry we already have rows to paint, so skip the loading
  // state on first render; the mount effect refreshes the data in the
  // background. Without one, the skeleton shows until the first fetch lands.
  const [loading, setLoading] = useState(() => !initialCached)
  // True while a background refresh is replacing rows that are already on
  // screen — DataTable shows a subtle indicator instead of a skeleton.
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const requestId = useRef(0)
  const refreshTimer = useRef(null)

  /**
   * Build the params for the current request state and check the cache.
   * If cached, we show the data immediately (no skeleton). A background
   * fetch then updates with fresh data.
   */
  function buildParams(opts = {}) {
    const params = new URLSearchParams()
    params.set('per_page', String(opts.perPage ?? perPage))
    params.set('page', String(opts.page ?? page))
    if (searchable && (opts.search ?? debouncedSearch)) params.set('search', opts.search ?? debouncedSearch)
    Object.entries(opts.filters ?? filters).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) params.set(key, String(value))
    })
    if (opts.sortBy ?? sortBy) {
      params.set('sort_by', opts.sortBy ?? sortBy)
      params.set('sort_dir', opts.sortDir ?? sortDir)
    }
    return params
  }

  const load = useCallback(
    async (opts = {}) => {
      const id = ++requestId.current
      const params = buildParams(opts)
      const key = cacheKey(basePath, params)

      // Check cache: if we have any previous data for this query, show it
      // instantly (no skeleton) while the fresh fetch below replaces it.
      const cached = getCached(key)
      if (cached) {
        setRows(cached.data ?? [])
        setMeta({
          current_page: cached.current_page,
          last_page: cached.last_page,
          total: cached.total,
          from: cached.from,
          to: cached.to,
        })
        setLoading(false)
        setError(null)
        // Rows are already on screen, so this is a background refresh: arm
        // the subtle indicator only if the request actually takes a moment
        // (very fast refreshes shouldn't blink anything).
        clearTimeout(refreshTimer.current)
        refreshTimer.current = setTimeout(() => {
          if (requestId.current === id) setRefreshing(true)
        }, 250)
      } else {
        setLoading(true)
        setError(null)
        setRefreshing(false)
      }

      try {
        const res = await api(`${basePath}?${params.toString()}`)
        const d = res.data
        setRows(d.data ?? [])
        setMeta({
          current_page: d.current_page,
          last_page: d.last_page,
          total: d.total,
          from: d.from,
          to: d.to,
        })
        _cache.set(key, d)
      } catch (err) {
        // Only set error if this is still the latest request AND we don't
        // have cached data to show (stale data is better than an error flash).
        if (requestId.current === id && !cached) {
          setError(err.message)
        }
      } finally {
        if (requestId.current === id) {
          clearTimeout(refreshTimer.current)
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [basePath, searchable, perPage, page, debouncedSearch, filters, sortBy, sortDir],
  )

  // Keep the debounced term in sync with what the user types.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(t)
  }, [search])

  // React's StrictMode double-invokes mount effects in development, which
  // would fire load() twice for the exact same state. Tracking the last
  // `load` reference skips that duplicate, while page/search/filter/sort
  // changes recreate `load`, so the ref changes and the effect still runs.
  const lastLoadRef = useRef(null)
  useEffect(() => {
    if (lastLoadRef.current === load) return
    lastLoadRef.current = load
    load()
  }, [load])

  // Remember the current query state per resource so a remounted page (after
  // navigating away) restores its page/search/filters instead of resetting.
  useEffect(() => {
    _viewState.set(basePath, { page, search, filters, sortBy, sortDir })
  }, [basePath, page, search, filters, sortBy, sortDir])

  // Clear any pending delayed-refresh timer when the page unmounts.
  useEffect(() => () => clearTimeout(refreshTimer.current), [])

  // Live refresh: a successful write to this resource from ANY code path —
  // another page, a direct api()/apiUpload() call, a sub-resource write —
  // reloads this list in place, so the change shows up without navigating
  // away and back (or logging out). The instance that performed the write
  // marks it via markSelfWrite (below) so its own explicit refresh is not
  // duplicated.
  const loadRef = useRef(load)
  loadRef.current = load
  const selfWriteAt = useRef(0)
  const liveTimer = useRef(null)
  const markSelfWrite = useCallback(() => {
    selfWriteAt.current = Date.now()
  }, [])
  useEffect(() => {
    function onChange(e) {
      if (e.detail?.resource !== keyResource(basePath)) return
      if (Date.now() - selfWriteAt.current < 500) return
      clearTimeout(liveTimer.current)
      liveTimer.current = setTimeout(() => loadRef.current(), 120)
    }
    window.addEventListener(DATA_CHANGED_EVENT, onChange)
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, onChange)
      clearTimeout(liveTimer.current)
    }
  }, [basePath])

  const setSearchValue = useCallback(
    (value) => {
      setSearch(value)
      setPage(1)
    },
    [],
  )

  const setFilterValue = useCallback(
    (key, value) => {
      setFilters((f) => ({ ...f, [key]: value }))
      setPage(1)
    },
    [],
  )

  const setSort = useCallback((key, dir) => {
    setSortBy(key)
    setSortDir(dir)
    setPage(1)
  }, [])

  const goToPage = useCallback((p) => {
    setPage(Math.max(1, p))
  }, [])

  // True when the list is narrowed by a search term or any filter — lets the
  // table tell "no matches" apart from "no records yet".
  const hasQuery =
    search !== '' || Object.values(filters).some((v) => v !== '' && v !== null && v !== undefined)

  const clearQuery = useCallback(() => {
    setSearch('')
    setFilters({})
    setPage(1)
  }, [])

  const create = useCallback(async (payload) => {
    markSelfWrite()
    const res = await api(basePath, { method: 'POST', body: payload })
    setPage(1)
    await load({ page: 1 })
    return res.data
  }, [basePath, load, markSelfWrite])

  const update = useCallback(async (id, payload) => {
    markSelfWrite()
    const res = await api(`${basePath}/${id}`, { method: 'PUT', body: payload })
    await load()
    return res.data
  }, [basePath, load, markSelfWrite])

  const remove = useCallback(async (id) => {
    markSelfWrite()
    const res = await api(`${basePath}/${id}`, { method: 'DELETE' })
    if (rows.length === 1 && meta.current_page > 1) {
      setPage(meta.current_page - 1)
    } else {
      await load()
    }
    return res
  }, [basePath, load, markSelfWrite, rows.length, meta.current_page])

  const removeMany = useCallback(
    async (ids) => {
      markSelfWrite()
      const results = await Promise.allSettled(ids.map((id) => api(`${basePath}/${id}`, { method: 'DELETE' })))
      const failed = results.filter((r) => r.status === 'rejected').length
      if (rows.length === ids.length && meta.current_page > 1) {
        setPage(meta.current_page - 1)
      } else {
        await load()
      }
      return { removed: ids.length - failed, failed }
    },
    [basePath, load, markSelfWrite, rows.length, meta.current_page],
  )

  return {
    rows,
    meta,
    loading,
    refreshing,
    error,
    page,
    search,
    filters,
    sortBy,
    sortDir,
    setSearch: setSearchValue,
    setFilter: setFilterValue,
    setSort,
    goToPage,
    hasQuery,
    clearQuery,
    create,
    update,
    remove,
    removeMany,
    reload: load,
  }
}

// The data cache and remembered views are user-scoped — when the session ends
// (logout / 401 / expiry) the sessionCache manager clears every cache instance
// (memory + sessionStorage) centrally; no per-module listener needed.

