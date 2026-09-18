import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { LanguageProvider } from '../context/LanguageContext'
import { ThemeProvider } from '../context/ThemeContext'
import { ToastProvider } from '../context/ToastContext'
import Profile from '../pages/Profile'
import Settings from '../pages/Settings'
import { mockApi, seedSession } from './utils'

// /auth/me payload for a signed-in admin — the same shape AuthController@me
// returns, which is all the Profile page is allowed to show.
const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin', email: 'admin@example.com', status: 'active' },
    organization: { level: 'university', id: 1, name: 'Kabul University' },
    roles: ['University Admin'],
    permissions: ['user.view', 'student.view'],
  },
}

function renderPage(ui) {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>{ui}</AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

describe('account pages', () => {
  it('profile renders the signed-in user record and its avatar control', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    mockApi(() => ({ body: ME }))

    renderPage(<Profile />)

    // The record arrives with /auth/me, so these are async.
    expect(await screen.findByText('admin@example.com')).toBeInTheDocument()
    expect(screen.getAllByText('Kabul University').length).toBeGreaterThan(0)
    expect(screen.getByText('2 permissions')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /change photo/i })).toBeInTheDocument()
    // No avatar yet, so there is nothing to remove.
    expect(screen.queryByRole('button', { name: /^remove$/i })).not.toBeInTheDocument()
  })

  it('settings lists the three preferences and persists a calendar change', async () => {
    localStorage.setItem('gpms_lang', 'en')
    const user = userEvent.setup()

    renderPage(<Settings />)

    expect(screen.getByText('Appearance')).toBeInTheDocument()
    expect(screen.getByText('Language')).toBeInTheDocument()
    expect(screen.getByText('Calendar')).toBeInTheDocument()

    const gregorian = screen.getByRole('button', { name: 'Gregorian' })
    expect(gregorian).toHaveAttribute('aria-pressed', 'false')

    await user.click(gregorian)

    expect(gregorian).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('gpms_calendar')).toBe('gregorian')
  })
})
