import { useEffect, useRef } from 'react'

/**
 * Automatically logs the user out after `timeoutMs` of inactivity.
 * Tracks: mousemove, keydown, click, scroll, touchstart.
 * No warning — silently clears the session when time is up.
 *
 * @param {boolean}   enabled   - Only active when the user is logged in.
 * @param {Function}  onLogout  - Call to clear the session (e.g. AuthContext.logout).
 * @param {number}    timeoutMs - Inactivity threshold in ms (default 30 min).
 */
export default function useInactivityLogout(enabled, onLogout, timeoutMs = 20 * 60 * 1000) {
  const timerRef = useRef(null)

  useEffect(() => {
    if (!enabled) return

    const reset = () => {
      clearTimeout(timerRef.current)
      timerRef.current = setTimeout(onLogout, timeoutMs)
    }

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))

    // Start the timer immediately
    reset()

    return () => {
      clearTimeout(timerRef.current)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [enabled, onLogout, timeoutMs])
}
