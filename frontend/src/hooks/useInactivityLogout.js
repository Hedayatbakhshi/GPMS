import { useEffect, useRef } from 'react'
import { idleDebugEnabled, readLastActivity, touchActivity } from '../utils/activityHeartbeat'

const HEARTBEAT_WRITE_THROTTLE_MS = 5000
// Genuine user interaction, in the capture phase so events inside modals,
// overlays and inner scroll containers all reach the window.
const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'click', 'scroll', 'wheel', 'touchstart']

const debug = (...args) => {
  if (idleDebugEnabled()) console.debug('[idle]', ...args)
}

const clock = (ts) => new Date(ts).toISOString().slice(11, 19)

/**
 * Centralized idle-session manager: logs the user out after `timeoutMs`
 * (default 10 minutes) of genuine inactivity, measured against the shared
 * `gpms:last-activity` heartbeat — never against a timer started at login.
 * Mounted exactly once by AuthContext; pages and components never create
 * their own idle timers.
 *
 * What counts as activity:
 *  - pointer movement / clicks, keyboard, scrolling, touch — capture-phase
 *    window listeners, so anything in the main document counts;
 *  - focus returning to the window;
 *  - interactions inside same-origin <iframe>s (e.g. the Proposals PDF
 *    preview modal) — wired automatically as iframes appear, because events
 *    inside an iframe never reach the parent window;
 *  - activity forwarded from app-spawned popup windows (official print
 *    forms) via the shared heartbeat key;
 *  - and activity recorded by ANY other GPMS tab in the same browser, since
 *    the heartbeat lives in localStorage (a stale/background tab therefore
 *    cannot log the user out while they work in another tab).
 *
 * While every tab is hidden no logout decision runs; the session ends on
 * the next visibility change once the shared heartbeat is older than the
 * timeout. An authenticated keep-alive request (see `keepAlive`) fires at
 * most every `keepAliveMs` while — and only while — the user has been
 * active, so long stretches of activity that generate no API traffic
 * (reading a preview, typing a long form) cannot let the backend token
 * lapse and 401 the session.
 *
 * One logout per idle period: overlapping triggers (poll +
 * visibilitychange) are deduplicated, so the session is never cleared
 * twice. Set localStorage 'gpms:idle-debug' = '1' to trace decisions
 * (heartbeat writes, idle durations, logout reason) via console.debug.
 *
 * @param {boolean}  enabled   Only active while the user is signed in.
 * @param {Function} onLogout  Called once per idle period with the reason
 *                             string ('inactivity').
 * @param {object}   [opts]
 * @param {number}   [opts.timeoutMs=10*60*1000]   Idle threshold.
 * @param {Function}[opts.keepAlive]              Optional zero-arg callback
 *                             (e.g. a GET /auth/me ping) fired while active.
 * @param {number}   [opts.keepAliveMs=5*60*1000]   Keep-alive cadence; the
 *                             ping only runs when activity is more recent
 *                             than this, so idle sessions never ping.
 */
export default function useInactivityLogout(enabled, onLogout, { timeoutMs = 10 * 60 * 1000, keepAlive = null, keepAliveMs = 5 * 60 * 1000 } = {}) {
  // Throttle state for heartbeat writes; a ref (not state) so re-renders
  // never re-run this effect or touch the timers.
  const lastWriteRef = useRef(0)

  useEffect(() => {
    if (!enabled) return

    // In-tab mirror of the shared heartbeat, used when localStorage is
    // blocked (private mode): this tab's own activity still counts even if
    // the shared key can be neither written nor read.
    let localLastActivity = 0

    // Exactly one logout per idle period — the 15s poll and the
    // visibilitychange trigger may race, but may never log out twice.
    let fired = false

    const heartbeat = (source) => {
      const now = Date.now()
      if (now - lastWriteRef.current <= HEARTBEAT_WRITE_THROTTLE_MS) return
      lastWriteRef.current = now
      localLastActivity = now
      touchActivity(now)
      debug(`heartbeat (${source}) → ${clock(now)}`)
    }

    // One stable handler identity per listener kind, so cleanup removes
    // exactly what was registered — even across StrictMode remounts.
    const onActivity = () => heartbeat('user')
    const onFocus = () => heartbeat('focus')
    const onIframeActivity = () => heartbeat('iframe')

    // Newest known activity: shared heartbeat (any tab / popup) or this
    // tab's in-memory fallback, whichever is fresher.
    const lastActivity = () => Math.max(readLastActivity(), localLastActivity)

    const checkIdle = (trigger) => {
      // No decision while the tab is hidden — the session is judged when
      // the tab becomes visible again.
      if (document.visibilityState === 'hidden') return
      const last = lastActivity()
      // No heartbeat anywhere yet (fresh session, cleared key, blocked
      // storage): record one and skip, so a just-started session is never
      // logged out instantly. The poll itself must never EXTEND an existing
      // session — only genuine activity may — or an idle tab would stay
      // logged in forever.
      if (!last) {
        debug(`no heartbeat yet — bootstrapping (${trigger})`)
        lastWriteRef.current = 0
        heartbeat('bootstrap')
        return
      }
      const idleMs = Date.now() - last
      if (idleMs > timeoutMs) {
        if (fired) return
        fired = true
        debug(`LOGOUT — reason=inactivity trigger=${trigger} idle=${Math.round(idleMs / 1000)}s lastActivity=${clock(last)}`)
        onLogout('inactivity')
      } else {
        debug(`check (${trigger}) — idle ${Math.round(idleMs / 1000)}s / ${Math.round(timeoutMs / 1000)}s, lastActivity ${clock(last)}`)
      }
    }

    // ---- same-origin iframes: activity blind spots ---------------------
    // Events inside an iframe (the PDF document preview) never reach this
    // window, so every iframe the app renders gets the same activity
    // listeners wired onto its own document. Cross-origin iframes expose no
    // contentDocument and are silently skipped.
    const iframeCleanups = []
    const wireIframe = (iframe) => {
      if (!iframe) return
      const attach = () => {
        let doc = null
        try {
          doc = iframe.contentDocument
        } catch {
          return
        }
        if (!doc || doc.__gpmsIdleWired) return
        doc.__gpmsIdleWired = true
        ACTIVITY_EVENTS.forEach((ev) => doc.addEventListener(ev, onIframeActivity, true))
        debug('iframe wired for activity tracking')
        iframeCleanups.push(() => {
          doc.__gpmsIdleWired = false
          ACTIVITY_EVENTS.forEach((ev) => doc.removeEventListener(ev, onIframeActivity, true))
        })
      }
      attach()
      iframe.addEventListener('load', attach)
      iframeCleanups.push(() => iframe.removeEventListener('load', attach))
    }
    document.querySelectorAll('iframe').forEach(wireIframe)
    // Wire iframes as they mount (modals open/close all the time).
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue
          if (node.tagName === 'IFRAME') wireIframe(node)
          else node.querySelectorAll?.('iframe').forEach(wireIframe)
        }
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })

    // ---- listeners + timers ---------------------------------------------
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, onActivity, true))
    window.addEventListener('focus', onFocus)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkIdle('visibility')
    }
    document.addEventListener('visibilitychange', onVisibility)

    // Start the clock at login (a fresh session is never logged out
    // instantly, even if a stale heartbeat is left from before).
    heartbeat('session-start')
    const interval = setInterval(() => checkIdle('poll'), 15000)

    // Keep the backend sliding token warm only while the user is genuinely
    // active — idle sessions must not ping anything.
    let keepAliveTimer = null
    if (typeof keepAlive === 'function') {
      keepAliveTimer = setInterval(() => {
        const idleMs = Date.now() - lastActivity()
        if (idleMs <= keepAliveMs) {
          debug(`keep-alive ping (idle ${Math.round(idleMs / 1000)}s)`)
          keepAlive()
        } else {
          debug(`keep-alive skipped — idle ${Math.round(idleMs / 1000)}s`)
        }
      }, keepAliveMs)
    }

    debug(`manager mounted — timeout ${Math.round(timeoutMs / 1000)}s, keepAlive ${keepAlive ? `${Math.round(keepAliveMs / 1000)}s` : 'off'}`)

    return () => {
      ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, onActivity, true))
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(interval)
      if (keepAliveTimer) clearInterval(keepAliveTimer)
      observer.disconnect()
      while (iframeCleanups.length) iframeCleanups.pop()()
      debug('manager unmounted — listeners and timers cleaned up')
    }
    // All deps are stable (useCallback/useLiteral) in AuthContext, so the
    // timers are created once per session and never duplicated by re-renders,
    // route changes or StrictMode double-mounting (cleanup always runs first).
  }, [enabled, onLogout, timeoutMs, keepAlive, keepAliveMs])
}
