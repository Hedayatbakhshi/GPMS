import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, SESSION_CLEAR_EVENT, UNAUTHORIZED_EVENT } from '../api/client'
import useInactivityLogout from '../hooks/useInactivityLogout'

const AuthContext = createContext(null)

const TOKEN_KEY = 'gpms_token'
const USER_KEY = 'gpms_user'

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

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem('gpms_last_route')
    setToken(null)
    setUser(null)
    setRoles([])
    setPermissions([])
    // Tell the in-memory caches (useCrud data/view state, option lists,
    // dashboard stats) to drop entries belonging to the signed-out user so a
    // different account never sees stale data.
    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
  }, [])

  // Auto-logout after 20 minutes of inactivity (silent, no warning). The
  // heartbeat is shared across tabs — see useInactivityLogout.
  useInactivityLogout(Boolean(token), clearSession)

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

    api('/auth/me')
      .then((res) => {
        const d = res.data
        const u = { ...(d.user ?? {}), organization: d.organization ?? null }
        localStorage.setItem(USER_KEY, JSON.stringify(u))
        setUser(u)
        setRoles(d.roles ?? [])
        setPermissions(d.permissions ?? [])
      })
      .catch(() => clearSession())
      .finally(() => setInitializing(false))
  }, [token, clearSession])

  // Any 401 from the API clears the session (SEC-044).
  useEffect(() => {
    function handleUnauthorized() {
      clearSession()
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [clearSession])

  const login = useCallback(async (username, password) => {
    const res = await api('/auth/login', { method: 'POST', body: { username, password } })
    const d = res.data
    localStorage.setItem(TOKEN_KEY, d.token)
    const u = { ...(d.user ?? {}), organization: d.organization ?? null }
    localStorage.setItem(USER_KEY, JSON.stringify(u))
    skipRestore.current = true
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
    clearSession()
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
      hasPermission,
      isAuthenticated: Boolean(token && user),
    }),
    [token, user, roles, permissions, initializing, justLoggedIn, login, logout, clearSession, hasPermission],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
