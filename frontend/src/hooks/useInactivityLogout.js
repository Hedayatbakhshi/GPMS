import { useEffect, useRef } from 'react'

/**
 * Automatically logs the user out after `timeoutMs` of real inactivity
 * (default 10 minutes — silent, no warning).
 *
 * Inactivity is tracked through a shared localStorage heartbeat so the whole
 * app counts as active as long as ANY tab is being used: a stale/background
 * tab can no longer log the user out while they are working in another tab.
 *
 * Activity is recorded in the capture phase, so events inside scroll
 * containers, modals and overlays count too (window `scroll` alone never
 * fires for inner scrollable areas). While every tab is hidden (away from
 * the machine) no logout timer runs; the session is ended on the next
 * focus/visibility change once the shared heartbeat is older than the
 * timeout.
 *
 * @param {boolean}   enabled   - Only active when the user is logged in.
 * @param {Function}  onLogout  - Call to clear the session (e.g. AuthContext.logout).
 * @param {number}    timeoutMs - Inactivity threshold in ms (default 10 min).
 */
export default function useInactivityLogout(enabled, onLogout, timeoutMs = 10 * 60 * 1000) {
  const lastWriteRef = useRef(0)

  useEffect(() => {
    if (!enabled) return

    const heartbeat = () => {
      const now = Date.now()
      // Throttle storage writes — pointermove/scroll fire constantly and
      // writing localStorage on every event would be wasteful.
      if (now - lastWriteRef.current > 5000) {
        lastWriteRef.current = now
        try {
          localStorage.setItem('gpms:last-activity', String(now))
        } catch {
          /* storage unavailable (private mode) — timers still work in-tab */
        }
      }
    }

    // End the session only when this tab is actually visible and NO tab has
    // seen activity for longer than the timeout.
    const checkIdle = () => {
      if (document.visibilityState === 'hidden') return
      let lastActivity = 0
      try {
        lastActivity = Number(localStorage.getItem('gpms:last-activity')) || 0
      } catch {
        /* heartbeat unreadable — treated as missing, bootstrapped below */
      }
      // No heartbeat yet (fresh session, cleared key, blocked storage):
      // record one and skip the check, so a just-started session is never
      // logged out immediately. The poll itself MUST NOT refresh an existing
      // heartbeat — only the activity events may extend the session, or an
      // idle tab would stay logged in forever.
      if (!lastActivity) {
        lastWriteRef.current = 0
        heartbeat()
        return
      }
      if (Date.now() - lastActivity > timeoutMs) {
        onLogout()
      }
    }

    const events = ['pointermove', 'pointerdown', 'keydown', 'click', 'scroll', 'wheel', 'touchstart']
    // Capture phase: scroll/focus-style events that don't bubble still reach
    // the window here, so scrolling any inner container counts as activity.
    events.forEach((type) => window.addEventListener(type, heartbeat, true))
    window.addEventListener('focus', heartbeat)
    document.addEventListener('visibilitychange', checkIdle)

    // Start the clock at login and poll while the tab is visible.
    heartbeat()
    const interval = setInterval(checkIdle, 15000)

    return () => {
      events.forEach((type) => window.removeEventListener(type, heartbeat, true))
      window.removeEventListener('focus', heartbeat)
      document.removeEventListener('visibilitychange', checkIdle)
      clearInterval(interval)
    }
  }, [enabled, onLogout, timeoutMs])
}
