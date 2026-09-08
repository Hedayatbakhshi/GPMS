import { useCallback, useEffect, useRef, useState } from 'react'
import { apiOptions, DATA_CHANGED_EVENT, resourceBase } from '../api/client'

/**
 * Reactive option list: fetches `path` via apiOptions() on mount and
 * re-fetches automatically whenever the underlying resource changes — whether
 * the change comes from this page, another page, or another tab (the
 * cross-tab BroadcastChannel relay re-dispatches DATA_CHANGED_EVENT locally).
 * Mounted dropdowns therefore stay in sync with the latest data without a
 * manual reload.
 *
 * Returns the raw API envelope (`env`, the same object apiOptions() resolves
 * to), an `error`, and a `reload` for manual refreshes. Pages unwrap the
 * shape they need, e.g. `env?.data?.data ?? []` for paginated lists.
 */
export function useOptions(path) {
  const [env, setEnv] = useState(null)
  const [error, setError] = useState(null)
  const reqRef = useRef(0)
  const reloadRef = useRef(null)

  useEffect(() => {
    let alive = true
    const load = () => {
      const id = ++reqRef.current
      apiOptions(path)
        .then((res) => {
          if (alive && id === reqRef.current) setEnv(res)
        })
        .catch((err) => {
          if (alive && id === reqRef.current) setError(err)
        })
    }
    reloadRef.current = load
    load()

    const resource = resourceBase(path)
    function onChange(e) {
      if (e.detail?.resource === resource) load()
    }
    window.addEventListener(DATA_CHANGED_EVENT, onChange)
    return () => {
      alive = false
      window.removeEventListener(DATA_CHANGED_EVENT, onChange)
    }
  }, [path])

  const reload = useCallback(() => {
    if (reloadRef.current) reloadRef.current()
  }, [])

  return { env, error, reload }
}
