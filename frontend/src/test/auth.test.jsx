import { describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthProvider, useAuth } from '../context/AuthContext'
import { LanguageProvider } from '../context/LanguageContext'
import { ToastProvider } from '../context/ToastContext'
import { mockApi, seedSession } from './utils'

function Probe() {
  const { token, user, roles, permissions, initializing, isAuthenticated, login, logout } = useAuth()
  return (
    <div>
      <span data-testid="token">{token ?? 'null'}</span>
      <span data-testid="user">{user?.username ?? 'null'}</span>
      <span data-testid="roles">{roles.join(',')}</span>
      <span data-testid="perms">{permissions.join(',')}</span>
      <span data-testid="init">{String(initializing)}</span>
      <span data-testid="auth">{String(isAuthenticated)}</span>
      <button onClick={() => login('admin', 'secret')}>login</button>
      <button onClick={() => logout()}>logout</button>
    </div>
  )
}

const ME_OK = {
  success: true,
  data: {
    user: { id: 2, username: 'teacher01' },
    roles: ['Supervisor Teacher'],
    permissions: ['student.view'],
  },
}

describe('AuthContext', () => {
  it('login stores the token/user and exposes roles + permissions', async () => {
    const fetchMock = mockApi((url) => {
      if (url.includes('/auth/login')) {
        return {
          body: {
            success: true,
            data: {
              token: 'tok-1',
              user: { id: 1, username: 'admin' },
              roles: ['University Admin'],
              permissions: ['user.view'],
            },
          },
        }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })
    const user = userEvent.setup()

    render(
      <LanguageProvider><ToastProvider><AuthProvider>
        <Probe />
      </AuthProvider></ToastProvider></LanguageProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'login' }))

    await waitFor(() => expect(screen.getByTestId('token')).toHaveTextContent('tok-1'))
    expect(screen.getByTestId('user')).toHaveTextContent('admin')
    expect(screen.getByTestId('roles')).toHaveTextContent('University Admin')
    expect(screen.getByTestId('perms')).toHaveTextContent('user.view')
    expect(screen.getByTestId('auth')).toHaveTextContent('true')
    expect(localStorage.getItem('gpms_token')).toBe('tok-1')
    expect(JSON.parse(localStorage.getItem('gpms_user')).username).toBe('admin')
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/login'),
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('restores the session via /auth/me when a token exists on load', async () => {
    seedSession({ token: 'tok-2' })
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME_OK }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    render(
      <LanguageProvider><ToastProvider><AuthProvider>
        <Probe />
      </AuthProvider></ToastProvider></LanguageProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('teacher01'))
    expect(screen.getByTestId('roles')).toHaveTextContent('Supervisor Teacher')
    expect(screen.getByTestId('perms')).toHaveTextContent('student.view')
    expect(screen.getByTestId('init')).toHaveTextContent('false')
  })

  it('clears the session when /auth/me returns 401', async () => {
    seedSession()
    mockApi(() => ({ status: 401, body: { success: false, message: 'Unauthenticated' } }))

    render(
      <LanguageProvider><ToastProvider><AuthProvider>
        <Probe />
      </AuthProvider></ToastProvider></LanguageProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('token')).toHaveTextContent('null'))
    expect(localStorage.getItem('gpms_token')).toBeNull()
    expect(localStorage.getItem('gpms_user')).toBeNull()
  })

  it('clears the session when the unauthorized event fires', async () => {
    seedSession()
    mockApi(() => ({ body: ME_OK }))

    render(
      <LanguageProvider><ToastProvider><AuthProvider>
        <Probe />
      </AuthProvider></ToastProvider></LanguageProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('teacher01'))

    act(() => {
      window.dispatchEvent(new CustomEvent('gpms:unauthorized'))
    })

    await waitFor(() => expect(screen.getByTestId('token')).toHaveTextContent('null'))
    expect(screen.getByTestId('auth')).toHaveTextContent('false')
  })

  it('logout calls the API then clears the session', async () => {
    seedSession()
    const fetchMock = mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME_OK }
      if (url.includes('/auth/logout')) return { body: { success: true, message: 'Logged out' } }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })
    const user = userEvent.setup()

    render(
      <LanguageProvider><ToastProvider><AuthProvider>
        <Probe />
      </AuthProvider></ToastProvider></LanguageProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('teacher01'))

    await user.click(screen.getByRole('button', { name: 'logout' }))

    await waitFor(() => expect(screen.getByTestId('token')).toHaveTextContent('null'))
    expect(screen.getByTestId('auth')).toHaveTextContent('false')
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/logout'), expect.anything())
  })
})
