import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Login from '../pages/Login'
import ProtectedRoute from '../components/ProtectedRoute'
import { AuthProvider, SESSION_NOTICE_KEY, SESSION_NOTICE_TAKEOVER, useAuth } from '../context/AuthContext'
import { LanguageProvider } from '../context/LanguageContext'
import { ToastProvider } from '../context/ToastContext'
import { ThemeProvider } from '../context/ThemeContext'
import { mockApi, seedSession } from './utils'

const ME_OK = {
  success: true,
  data: {
    user: { id: 2, username: 'teacher01' },
    roles: ['Supervisor Teacher'],
    permissions: ['student.view'],
  },
}

function LogoutProbe() {
  const { logout } = useAuth()
  return <button onClick={() => logout()}>logout</button>
}

function Harness({ withProbe = false }) {
  return (
    <ThemeProvider>
      <LanguageProvider><ToastProvider><AuthProvider>
        {/* Probe lives OUTSIDE the routes: a seeded session auto-redirects
            /login → /dashboard, which would unmount a probe placed on the
            login route mid-click. */}
        {withProbe && <LogoutProbe />}
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>DASHBOARD-MARKER</div>} />
          </Route>
          <Route path="/login" element={<Login />} />
        </Routes>
      </AuthProvider></ToastProvider></LanguageProvider>
    </ThemeProvider>
  )
}

function renderAt(path, { withProbe = false } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Harness withProbe={withProbe} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('gpms_lang', 'en')
  sessionStorage.removeItem(SESSION_NOTICE_KEY)
})

describe('single-session takeover UX (401 mid-session)', () => {
  it('a 401 on a protected request clears the session and redirects to /login', async () => {
    seedSession({ token: 'old-token' })
    // Every API call 401s: the token was revoked by a sign-in elsewhere.
    mockApi(() => ({ status: 401, body: { success: false, message: 'Unauthenticated.' } }))

    renderAt('/dashboard')

    // The dashboard must not stay accessible.
    await waitFor(() => expect(screen.queryByText('DASHBOARD-MARKER')).not.toBeInTheDocument())
    expect(await screen.findByText('Username')).toBeInTheDocument()
    expect(localStorage.getItem('gpms_token')).toBeNull()
    expect(localStorage.getItem('gpms_user')).toBeNull()
  })

  it('after a mid-session 401 the login page shows the Session ended banner once (no toast)', async () => {
    seedSession({ token: 'old-token' })
    mockApi(() => ({ status: 401, body: { success: false, message: 'Unauthenticated.' } }))

    renderAt('/dashboard')

    // Persistent inline banner only — a toast + banner looked duplicated.
    expect(await screen.findByText(/Session ended/i)).toBeInTheDocument()
    expect(screen.getByText(/Your session has ended/i)).toBeInTheDocument()
    // One-shot: consumed on display so it never lingers into later logins.
    expect(sessionStorage.getItem(SESSION_NOTICE_KEY)).toBeNull()
  })

  it('a normal logout does NOT set the takeover notice', async () => {
    seedSession({ token: 'tok' })
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME_OK }
      if (url.includes('/auth/logout')) return { body: { success: true, message: 'Logged out' } }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })
    const user = userEvent.setup()

    renderAt('/login', { withProbe: true })
    await user.click(screen.getByRole('button', { name: 'logout' }))

    await waitFor(() => expect(localStorage.getItem('gpms_token')).toBeNull())
    // The logout reason path must never write the takeover flag.
    expect(sessionStorage.getItem(SESSION_NOTICE_KEY)).toBeNull()
  })

  it('no 401 → no toast on the login page', () => {
    renderAt('/login')
    expect(screen.queryByText(/Session ended/i)).not.toBeInTheDocument()
    // The login form itself is the marker that /login rendered normally.
    expect(
      screen.getByRole('heading', { name: 'Sign in to the Graduate Program Management System' }),
    ).toBeInTheDocument()
  })

  it('the flag value marks the takeover reason', () => {
    expect(SESSION_NOTICE_TAKEOVER).toBe('signed-in-elsewhere')
    sessionStorage.setItem(SESSION_NOTICE_KEY, SESSION_NOTICE_TAKEOVER)
    expect(sessionStorage.getItem(SESSION_NOTICE_KEY)).toBe(SESSION_NOTICE_TAKEOVER)
  })
})
