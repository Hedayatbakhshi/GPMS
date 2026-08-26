import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client'

/**
 * Simple in-memory cache for paginated API responses. Keyed by full request
 * URL, entries expire after TTL_MS. This lets remounted pages (e.g. after
 * navigating away and back) show data instantly while a fresh fetch runs
 * in the background.
 */
const _cache = new Map()
const TTL_MS = 30_000 // 30 seconds

function cacheKey(basePath, params) {
  return `${basePath}?${params.toString()}`
}

function getCached(key) {
  const entry = _cache.get(key)
  if (!entry) return null
  if (Date.now() - entry.ts > TTL_MS) {
    _cache.delete(key)
    return null
  }
  return entry.value
}

function setCache(key, value) {
  _cache.set(key, { value, ts: Date.now() })
  // Evict stale entries opportunistically (max 200 entries).
  if (_cache.size > 200) {
    const now = Date.now()
    for (const [k, v] of _cache) {
      if (now - v.ts > TTL_MS) _cache.delete(k)
    }
  }
}

/**
 * Generic CRUD state for a resource endpoint:
 *   const crud = useCrud('/universities', { search: true })
 * Provides paginated list + create/update/delete with automatic refresh.
 */
export function useCrud(basePath, { searchable = true, perPage = 15 } = {}) {
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0, from: 0, to: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filters, setFilters] = useState({})
  const [sortBy, setSortBy] = useState(null)
  const [sortDir, setSortDir] = useState('asc')
  const requestId = useRef(0)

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

      // Check cache: if we have recent data, show it instantly (no skeleton).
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
      } else {
        setLoading(true)
        setError(null)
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
        setCache(key, d)
      } catch (err) {
        // Only set error if this is still the latest request AND we don't
        // have cached data to show (stale data is better than an error flash).
        if (requestId.current === id && !cached) {
          setError(err.message)
        }
      } finally {
        if (requestId.current === id) setLoading(false)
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

  const create = useCallback(async (payload) => {
    const res = await api(basePath, { method: 'POST', body: payload })
    setPage(1)
    await load({ page: 1 })
    return res.data
  }, [basePath, load])

  const update = useCallback(async (id, payload) => {
    const res = await api(`${basePath}/${id}`, { method: 'PUT', body: payload })
    await load()
    return res.data
  }, [basePath, load])

  const remove = useCallback(async (id) => {
    const res = await api(`${basePath}/${id}`, { method: 'DELETE' })
    if (rows.length === 1 && meta.current_page > 1) {
      setPage(meta.current_page - 1)
    } else {
      await load()
    }
    return res
  }, [basePath, load, rows.length, meta.current_page])

  const removeMany = useCallback(
    async (ids) => {
      const results = await Promise.allSettled(ids.map((id) => api(`${basePath}/${id}`, { method: 'DELETE' })))
      const failed = results.filter((r) => r.status === 'rejected').length
      if (rows.length === ids.length && meta.current_page > 1) {
        setPage(meta.current_page - 1)
      } else {
        await load()
      }
      return { removed: ids.length - failed, failed }
    },
    [basePath, load, rows.length, meta.current_page],
  )

  return {
    rows,
    meta,
    loading,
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
    create,
    update,
    remove,
    removeMany,
    reload: load,
  }
}
