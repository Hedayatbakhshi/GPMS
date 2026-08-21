import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, UNAUTHORIZED_EVENT } from '../api/client'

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
  // Set right after login() so the restore effect skips the redundant
  // /auth/me call — the login response already carries user/roles/permissions.
  // Without this flag, the restore effect would fire on the token state
  // change and make an unnecessary round-trip.
  const skipRestore = useRef(false)

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
    setRoles([])
    setPermissions([])
  }, [])

  // Restore the session on page reload via /auth/me (FR-008).
  // Runs once on mount when a token exists in localStorage.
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
  // The client.js fires a custom DOM event so this context can react
  // without importing the API module (avoids circular dependency).
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, clearSession)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, clearSession)
  }, [clearSession])

  const login = useCallback(async (username, password) => {
    const res = await api('/auth/login', { method: 'POST', body: { username, password } })
    const d = res.data

    localStorage.setItem(TOKEN_KEY, d.token)
    // organization arrives as a top-level field of the login payload; fold it
    // into the user object so components can read user.organization.name
    // without a separate context or extra fetch.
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
      // Session may already be invalid (expired token) — clear locally
      // regardless so the user isn't stuck on the login page.
      clearSession()
    }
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
