import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client'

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
  // Debounced copy of the search term — the list only refetches after the
  // user pauses typing (300ms), so every keystroke doesn't fire a request.
  // Debounced copy of the search term — the list only refetches after the
  // user pauses typing (300ms), so every keystroke doesn't fire a request.
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filters, setFilters] = useState({})
  const [sortBy, setSortBy] = useState(null)
  const [sortDir, setSortDir] = useState('asc')
  // Monotonically increasing id — when a newer request fires, the older
  // response is silently dropped so the UI never renders stale data.
  const requestId = useRef(0)

  const load = useCallback(
    async (opts = {}) => {
      const id = ++requestId.current
      setLoading(true)
      setError(null)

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
      } catch (err) {
        setError(err.message)
      } finally {
        // Only clear loading if this is still the latest request — prevents
        // a slow earlier request from hiding the loading spinner of a newer one.
        if (requestId.current === id) setLoading(false)
      }
    },
    [basePath, searchable, perPage, page, debouncedSearch, filters],
  )

  // Keep the debounced term in sync with what the user types.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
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
    // Step back a page if this was the last row on it.
    if (rows.length === 1 && meta.current_page > 1) {
      setPage(meta.current_page - 1)
    } else {
      await load()
    }
    return res
  }, [basePath, load, rows.length, meta.current_page])

  // Bulk delete — deletes each id via the existing endpoint (best-effort:
  // failures are counted, not thrown), then refreshes the list.
  // Promise.allSettled ensures one failing delete doesn't abort the rest.
  const removeMany = useCallback(
    async (ids) => {
      const results = await Promise.allSettled(ids.map((id) => api(`${basePath}/${id}`, { method: 'DELETE' })))
      const failed = results.filter((r) => r.status === 'rejected').length
      // Step back a page if this page emptied entirely.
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
