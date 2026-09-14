import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, SESSION_CLEAR_EVENT, UNAUTHORIZED_EVENT, REMOTE_LOGOUT_EVENT, broadcastLogout } from '../api/client'
import useInactivityLogout from '../hooks/useInactivityLogout'
import { idleDebugEnabled } from '../utils/activityHeartbeat'

const logSession = (reason, detail = '') => {
  if (idleDebugEnabled()) console.debug('[auth] session cleared —', reason, detail)
}

const AuthContext = createContext(null)

const TOKEN_KEY = 'gpms_token'
const USER_KEY = 'gpms_user'

// Tab-scoped flag read by the Login page: a session killed mid-use by a 401
// (account signed in elsewhere / token revoked server-side) explains itself
// on the login form. sessionStorage keeps it per-tab and reload-safe.
export const SESSION_NOTICE_KEY = 'gpms_session_notice'
export const SESSION_NOTICE_TAKEOVER = 'signed-in-elsewhere'

function readUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(() => readUser())
  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState([])
  const [initializing, setInitializing] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)))
  const [justLoggedIn, setJustLoggedIn] = useState(false)
  const skipRestore = useRef(false)
  // When THIS tab's session was established (login / successful restore).
  // Cross-tab logout announcements older than this belong to a previous
  // session (rapid logout → login, or a tab waking from sleep after a
  // re-login) and are ignored, so a stale event can never terminate the
  // current session. In-memory only — no persistent state.
  const sessionStartRef = useRef(0)

  const clearSession = useCallback(({ broadcast = true, reason = 'manual' } = {}) => {
    logSession('clearSession', `— reason=${reason}`)
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem('gpms_last_route')
    // A session killed mid-use by a 401 (single-session takeover, or the
    // token revoked/expired server-side while the user was working) gets an
    // explanation on the login page. Explicit logout, inactivity logout,
    // cross-tab logout notifications and stale-token restores stay silent —
    // their existing behavior is intentional and must not change.
    if (reason === 'unauthorized-401') {
      sessionStorage.setItem(SESSION_NOTICE_KEY, SESSION_NOTICE_TAKEOVER)
    }
    sessionStartRef.current = 0
    setToken(null)
    setUser(null)
    setRoles([])
    setPermissions([])
    // Tell the in-memory caches (useCrud data/view state, option lists,
    // dashboard stats) to drop entries belonging to the signed-out user so a
    // different account never sees stale data.
    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
    // Cross-tab logout sync: announce the session end to every other tab.
    // The message contains only {type, tabId, ts} — never a token or user
    // data — and is a notification only: other tabs run their own
    // clearSession(). Suppressed (broadcast:false) when this clear was itself
    // triggered by a remote logout / storage fallback so events never loop.
    if (broadcast) broadcastLogout()
  }, [])

  // Keep-alive ping for the idle manager: a cheap authenticated GET that
  // slides the backend token's expiry (auth.extend). The idle manager calls
  // it only while the user is genuinely active, so long interaction bursts
  // with no natural API traffic (reading a preview, typing a long form)
  // cannot end in a 401 mid-work.
  const keepAlive = useCallback(() => {
    api('/auth/me').catch(() => {
      /* a failed ping is handled by the normal 401 path if it was real */
    })
  }, [])

  // Auto-logout after 10 minutes of genuine inactivity (silent, no warning),
  // decided against the shared activity heartbeat — never a login-time
  // timer. keepAlive keeps the backend token warm only while active.
  useInactivityLogout(Boolean(token), clearSession, { keepAlive })

  // Re-fetch the signed-in user's record (fields, roles, permissions, org
  // scope) from /auth/me and update both the context and the persisted
  // snapshot. Used on session restore and after the current user's own
  // record is edited in the Users page, so the header / account menu /
  // permission gates reflect the change without a re-login.
  const refreshUser = useCallback(async () => {
    const res = await api('/auth/me')
    const d = res.data
    const u = { ...(d.user ?? {}), organization: d.organization ?? null }
    localStorage.setItem(USER_KEY, JSON.stringify(u))
    setUser(u)
    setRoles(d.roles ?? [])
    setPermissions(d.permissions ?? [])
  }, [])

  // Restore the session on page reload via /auth/me (FR-008).
  useEffect(() => {
    if (!token) {
      setInitializing(false)
      return
    }

    if (skipRestore.current) {
      skipRestore.current = false
      setInitializing(false)
      return
    }

    refreshUser()
      .then(() => {
        // Session (re)established — cross-tab logout announcements older
        // than this point belong to a previous session and are ignored.
        sessionStartRef.current = Date.now()
      })
      .catch(() => clearSession({ reason: 'restore-failed' }))
      .finally(() => setInitializing(false))
  }, [token, clearSession, refreshUser])

  // Any 401 from the API clears the session (SEC-044).
  useEffect(() => {
    function handleUnauthorized() {
      clearSession({ reason: 'unauthorized-401' })
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [clearSession])

  // Cross-tab session end (logout in another tab). Two complementary paths:
  //   1. BroadcastChannel (primary) — REMOTE_LOGOUT_EVENT, dispatched by the
  //      api client when another tab announces {type:'logout', tabId, ts}.
  //   2. browser `storage` event (fallback when the channel is unavailable) —
  //      the shared gpms_token was REMOVED by the other tab. Only a removal
  //      counts (never a login write), and only while no newer token has
  //      been written since, so a rapid re-login is not logged out by a
  //      stale removal event.
  // Both are notifications only: this tab runs its own clearSession() against
  // its own state and caches (SESSION_CLEAR_EVENT wipes memory + sessionStorage).
  // No polling, no extra API requests, no cache refreshes.
  const tokenRef = useRef(token)
  tokenRef.current = token
  useEffect(() => {
    function handleRemoteLogout(e) {
      if (!tokenRef.current) return // already logged out here — nothing to do
      const ts = e.detail?.ts ?? 0
      // An announcement older than this tab's session start belongs to a
      // previous session (rapid logout → login, sleeping tab waking after a
      // re-login) — it must not terminate the current one.
      if (ts > 0 && ts < sessionStartRef.current) return
      clearSession({ broadcast: false, reason: 'remote-logout' })
    }

    function handleStorage(e) {
      if (e.key !== TOKEN_KEY || e.newValue !== null) return // only token removal
      if (!tokenRef.current) return
      // A newer token may have been written since (re-login in another tab) —
      // the removal then no longer describes the current session.
      if (localStorage.getItem(TOKEN_KEY) !== null) return
      clearSession({ broadcast: false, reason: 'remote-logout-storage' })
    }

    window.addEventListener(REMOTE_LOGOUT_EVENT, handleRemoteLogout)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener(REMOTE_LOGOUT_EVENT, handleRemoteLogout)
      window.removeEventListener('storage', handleStorage)
    }
  }, [clearSession])

  const login = useCallback(async (username, password) => {
    const res = await api('/auth/login', { method: 'POST', body: { username, password } })
    const d = res.data
    localStorage.setItem(TOKEN_KEY, d.token)
    const u = { ...(d.user ?? {}), organization: d.organization ?? null }
    localStorage.setItem(USER_KEY, JSON.stringify(u))
    skipRestore.current = true
    sessionStartRef.current = Date.now()
    setToken(d.token)
    setUser(u)
    setRoles(d.roles ?? [])
    setPermissions(d.permissions ?? [])
    setJustLoggedIn(true)
    setTimeout(() => setJustLoggedIn(false), 7000)
    return d
  }, [])

  const logout = useCallback(async () => {
    try {
      if (token) await api('/auth/logout', { method: 'POST' })
    } catch {
      // Ignore — session is cleared below regardless
    }
    clearSession({ reason: 'user-logout' })
  }, [token, clearSession])

  const hasPermission = useCallback((perm) => permissions.includes(perm), [permissions])

  const value = useMemo(
    () => ({
      token,
      user,
      roles,
      permissions,
      initializing,
      justLoggedIn,
      login,
      logout,
      clearSession,
      refreshUser,
      hasPermission,
      isAuthenticated: Boolean(token && user),
    }),
    [token, user, roles, permissions, initializing, justLoggedIn, login, logout, clearSession, refreshUser, hasPermission],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
