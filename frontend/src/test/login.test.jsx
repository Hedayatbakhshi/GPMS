import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Login from '../pages/Login'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { ThemeProvider } from '../context/ThemeContext'
import { mockApi } from './utils'

const LOGIN_OK = {
  success: true,
  data: {
    token: 'tok-1',
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['dashboard.view'],
  },
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider><AuthProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/dashboard" element={<div>DASHBOARD-MARKER</div>} />
            </Routes>
          </AuthProvider></ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

describe('Login page', () => {
  it('renders the sign-in form with username and password fields', () => {
    localStorage.setItem('gpms_lang', 'en')
    renderLogin()

    expect(screen.getByLabelText('Username')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText('admin')).toBeInTheDocument() // demo account card
    expect(screen.getByText('teacher01')).toBeInTheDocument()
  })

  it('shows a validation error on empty submit without calling the API', async () => {
    localStorage.setItem('gpms_lang', 'en')
    const fetchMock = mockApi(() => ({ body: LOGIN_OK }))
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Username and password are required')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fills the form from the demo account card', async () => {
    localStorage.setItem('gpms_lang', 'en')
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByText('teacher01'))

    expect(screen.getByLabelText('Username')).toHaveValue('teacher01')
    expect(screen.getByLabelText('Password')).toHaveValue('123456')
  })

  it('navigates to the dashboard after a successful login', async () => {
    localStorage.setItem('gpms_lang', 'en')
    mockApi((url) => {
      if (url.includes('/auth/login')) return { body: LOGIN_OK }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })
    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText('Username'), 'admin')
    await user.type(screen.getByLabelText('Password'), 'admin123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('DASHBOARD-MARKER')).toBeInTheDocument()
    expect(localStorage.getItem('gpms_token')).toBe('tok-1')
  })

  it('shows the API error message on failed login', async () => {
    localStorage.setItem('gpms_lang', 'en')
    mockApi(() => ({ status: 422, body: { success: false, message: 'Invalid credentials' } }))
    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText('Username'), 'admin')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument()
    expect(localStorage.getItem('gpms_token')).toBeNull()
    // The form stays on the login page.
    expect(screen.queryByText('DASHBOARD-MARKER')).not.toBeInTheDocument()
  })
})
