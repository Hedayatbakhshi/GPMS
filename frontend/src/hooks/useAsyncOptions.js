import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, apiOptions, DATA_CHANGED_EVENT, resourceBase } from '../api/client'

export const ASYNC_OPTIONS_PAGE_SIZE = 30
const SEARCH_DEBOUNCE_MS = 250

/**
 * '/student-programs' → 'student_program_id' (the API's primary-key column).
 * Only strips a plain trailing "s" — right for the resources converted so far
 * (student-programs, supervisor-teachers, students, suggestion-forms,
 * receiving-documents); pass `idKey` explicitly for classes/libraries/…
 */
export function idKeyForResource(resource) {
  return `${resource.replace(/^\//, '').replace(/s$/, '').replace(/-/g, '_')}_id`
}

function withParams(path, params) {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== '' && v !== null && v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
  if (!qs) return path
  return `${path}${path.includes('?') ? '&' : '?'}${qs}`
}

function normaliseIds(value) {
  const list = Array.isArray(value) ? value : [value]
  return [...new Set(list.map((v) => (v === null || v === undefined ? '' : String(v))).filter(Boolean))]
}

/**
 * Option list backed by the server's `search` filter instead of one huge
 * `per_page=500` fetch. Designed for <Combobox onSearch={search} loading={…}>.
 *
 * - Mount: loads the first `pageSize` records (cached via apiOptions, like
 *   useOptions) so the dropdown opens with something to pick from.
 * - `search(q)`: debounced, re-queries `${path}&search=q`; stale responses
 *   are dropped.
 * - `selectedIds`: ids the form currently holds (edit mode, multi-row
 *   pickers). Any id not among the loaded records is fetched by id from the
 *   resource's show endpoint so its label always renders — search results
 *   never make a chosen value disappear.
 * - Re-fetches the current query and re-seeds the selection whenever the
 *   resource changes (this page, another page, or another tab).
 *
 * Returns
 *   items   – current results + the selected records (deduped by id)
 *   byId    – lookup of every record seen so far (results or seeded)
 *   search  – feed the Combobox's onSearch
 *   query, loading, reload
 */
export function useAsyncOptions(path, { selectedIds, idKey, pageSize = ASYNC_OPTIONS_PAGE_SIZE, enabled = true } = {}) {
  const resource = resourceBase(path)
  const key = idKey ?? idKeyForResource(resource)
  const idsKey = normaliseIds(selectedIds).join(',')
  const ids = useMemo(() => (idsKey ? idsKey.split(',') : []), [idsKey])

  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [known, setKnown] = useState(() => new Map())
  const [loading, setLoading] = useState(Boolean(enabled))
  const [version, setVersion] = useState(0)

  const reqRef = useRef(0)
  const knownRef = useRef(known)
  knownRef.current = known
  const seedingRef = useRef(new Set())
  const seededVersionRef = useRef(-1)

  const remember = useCallback(
    (records) => {
      const list = (Array.isArray(records) ? records : [records]).filter((r) => r && r[key] !== undefined && r[key] !== null)
      if (list.length === 0) return
      setKnown((prev) => {
        const next = new Map(prev)
        list.forEach((r) => next.set(String(r[key]), r))
        return next
      })
    },
    [key],
  )

  // Current query → results (debounced while typing, immediate for the base list).
  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return undefined
    }
    let alive = true
    const id = ++reqRef.current
    setLoading(true)
    // Only the untouched base list goes through the session option cache.
    // Searches and explicit reloads always hit the server: a reload is asked
    // for precisely when the cache may be stale (e.g. a /users write that
    // changed a teacher's user_id), and caching every query would evict real
    // base lists from the 100-entry cache.
    const fetcher = query === '' && version === 0 ? apiOptions : api
    const run = () => {
      fetcher(withParams(path, { per_page: pageSize, search: query }))
        .then((env) => {
          if (!alive || id !== reqRef.current) return
          const list = env?.data?.data ?? env?.data ?? []
          setResults(Array.isArray(list) ? list : [])
          remember(list)
        })
        .catch(() => {
          if (alive && id === reqRef.current) setResults([])
        })
        .finally(() => {
          if (alive && id === reqRef.current) setLoading(false)
        })
    }
    const timer = setTimeout(run, query ? SEARCH_DEBOUNCE_MS : 0)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [path, query, pageSize, enabled, version, remember])

  // Selected ids the list doesn't know yet → fetch each by id (once, or again
  // after the resource changed so edited labels refresh).
  useEffect(() => {
    if (!enabled) return
    // Mark the version as seen even with nothing selected yet, otherwise the
    // first pick in create mode would trigger a needless show() for a record
    // that is already in the results.
    const refreshAll = seededVersionRef.current !== version
    seededVersionRef.current = version
    if (ids.length === 0) return
    ids.forEach((id) => {
      if (!refreshAll && knownRef.current.has(id)) return
      const tag = `${version}:${id}`
      if (seedingRef.current.has(tag)) return
      seedingRef.current.add(tag)
      // No "alive" guard on purpose: if the selection changes while this is
      // in flight the record is still worth remembering (multi-row pickers
      // re-select the same ids), and a late setState is harmless.
      api(`${resource}/${id}`)
        .then((env) => {
          if (env?.data) remember(env.data)
        })
        .catch(() => {
          // Out of scope or deleted — the picker simply shows nothing for it.
        })
        .finally(() => seedingRef.current.delete(tag))
    })
  }, [ids, resource, enabled, version, remember])

  // Live refresh when the resource changes anywhere.
  useEffect(() => {
    function onChange(e) {
      if (e.detail?.resource === resource) setVersion((v) => v + 1)
    }
    window.addEventListener(DATA_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange)
  }, [resource])

  const search = useCallback((q) => setQuery(String(q ?? '').trim()), [])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const byId = useCallback((id) => (id === null || id === undefined ? undefined : known.get(String(id))), [known])

  const items = useMemo(() => {
    const seen = new Set()
    const out = []
    results.forEach((r) => {
      const k = String(r?.[key])
      if (!seen.has(k)) {
        seen.add(k)
        out.push(r)
      }
    })
    ids.forEach((id) => {
      if (seen.has(id)) return
      const rec = known.get(id)
      if (rec) {
        seen.add(id)
        out.push(rec)
      }
    })
    return out
  }, [results, known, ids, key])

  return { items, byId, search, query, loading, reload }
}
