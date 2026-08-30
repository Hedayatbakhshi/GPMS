import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from '../components/ProtectedRoute'
import { AuthProvider } from '../context/AuthContext'
import { LanguageProvider } from '../context/LanguageContext'
import { ToastProvider } from '../context/ToastContext'
import { mockApi, seedSession } from './utils'

function renderRoute() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <LanguageProvider><ToastProvider><AuthProvider>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<div>SECRET-MARKER</div>} />
          </Route>
          <Route path="/login" element={<div>LOGIN-MARKER</div>} />
        </Routes>
      </AuthProvider></ToastProvider></LanguageProvider>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  it('redirects unauthenticated visitors to /login (FR-011/012)', async () => {
    renderRoute()
    expect(await screen.findByText('LOGIN-MARKER')).toBeInTheDocument()
    expect(screen.queryByText('SECRET-MARKER')).not.toBeInTheDocument()
  })

  it('renders the protected page for an authenticated user', async () => {
    seedSession()
    mockApi(() => ({
      body: { success: true, data: { user: { id: 1, username: 'admin' }, roles: [], permissions: [] } },
    }))

    renderRoute()

    expect(await screen.findByText('SECRET-MARKER')).toBeInTheDocument()
    expect(screen.queryByText('LOGIN-MARKER')).not.toBeInTheDocument()
  })
})
