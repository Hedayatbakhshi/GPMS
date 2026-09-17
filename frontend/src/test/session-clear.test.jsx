import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { apiOptions, SESSION_CLEAR_EVENT } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import Dashboard from '../pages/Dashboard'
import { AuthProvider } from '../context/AuthContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

// The dashboard renders a chart.js donut. jsdom has no canvas implementation
// (getContext returns null), so chart.js throws while measuring a detached
// canvas — stub the canvas chart out: these tests are about the session cache.
vi.mock('react-chartjs-2', () => ({ Pie: () => null }))

// One generic paginated envelope for the useCrud harness.
const LIST_ENVELOPE = {
  success: true,
  message: 'ok',
  data: { data: [{ id: 1, name: 'row' }], current_page: 1, last_page: 1, total: 1, from: 1, to: 1 },
}

// /auth/me for a signed-in admin: the KPI grid is permission-gated, so the
// session has to be real for the cards to render at all.
const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['dashboard.view', 'student.view', 'student-program.view', 'supervisor-teacher.view', 'evaluation.view'],
  },
}

// Minimal /dashboard stats for the 'university' card set.
const DASH_ENVELOPE = {
  success: true,
  message: 'ok',
  data: {
    students: { total: 7 },
    // suspended: 9 is a distinctive value for the not-permission-gated
    // academic-status panel, so the tests can prove the cached stats painted.
    programs: { total: 1, active: 1, graduated: 0, suspended: 9, withdrawn: 0 },
    supervisors: { total: 2 },
    suggestions: { total: 1 },
    proposals: { total: 1 },
    progress_reports: { pending: 1 },
    documents: { total: 1 },
    checklists: { total: 1 },
    defenses: { total: 1, pending: 1, completed: 1 },
  },
}

// The in-memory caches are shared across tests in this file — reset them all
// (the same way AuthContext does on logout) so every test starts clean.
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('gpms_lang', 'en')
  window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
})

function CrudHarness() {
  const crud = useCrud('/widgets')
  return <div data-testid="crud">{crud.loading ? 'loading' : `rows:${crud.rows.length}`}</div>
}

describe('session cache clearing', () => {
  it('clears the apiOptions (dropdown) cache when the session ends', async () => {
    const fetchMock = mockApi(() => ({ body: LIST_ENVELOPE }))
    const url = '/widgets?per_page=500'

    // First call fetches; a repeat within the TTL is served from the cache.
    await apiOptions(url)
    await apiOptions(url)
    expect(fetchMock.mock.calls.length).toBe(1)

    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))

    // After the session clears, the next call must hit the network again.
    await apiOptions(url)
    expect(fetchMock.mock.calls.length).toBe(2)
  })

  it('clears the useCrud data cache when the session ends', async () => {
    mockApi(() => ({ body: LIST_ENVELOPE }))

    // First visit: skeleton until the fetch lands.
    const first = render(<CrudHarness />)
    expect(screen.getByTestId('crud').textContent).toBe('loading')
    await waitFor(() => expect(screen.getByTestId('crud').textContent).toBe('rows:1'))
    first.unmount()

    // Return visit without clearing: cached rows paint on the very first frame.
    const second = render(<CrudHarness />)
    expect(screen.getByTestId('crud').textContent).toBe('rows:1')
    second.unmount()

    // After the session clears the cache is gone, so the next visit shows the
    // loading state again instead of the previous user's rows.
    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
    render(<CrudHarness />)
    expect(screen.getByTestId('crud').textContent).toBe('loading')
    await waitFor(() => expect(screen.getByTestId('crud').textContent).toBe('rows:1'))
  })

  it('clears the dashboard stats cache when the session ends', async () => {
    seedSession()
    mockApi((url) => (String(url).includes('/auth/me') ? { body: ME } : { body: DASH_ENVELOPE }))
    // StatCard count-up animates via rAF; prefers-reduced-motion renders the
    // target value immediately so assertions are deterministic.
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    }))

    // The students stat (total 7) is the distinctive value on the card grid.
    const renderDash = () =>
      render(
        <MemoryRouter>
          <AuthProvider>
            <LanguageProvider>
              <Dashboard />
            </LanguageProvider>
          </AuthProvider>
        </MemoryRouter>,
      )

    const first = renderDash()
    await waitFor(() => expect(screen.getByText('7')).toBeInTheDocument())
    first.unmount()

    // Return visit paints the cached stats instantly (no skeleton flash).
    // The KPI grid is permission-gated, so permissions only arrive with
    // /auth/me — the academic-status panel is not gated and proves the cached
    // stats were used on the very first frame (suspended 9 from DASH_ENVELOPE).
    const second = renderDash()
    expect(screen.getByText('9')).toBeInTheDocument()
    second.unmount()

    // After the session clears, the dashboard must not show the previous
    // user's numbers — it goes back to loading until fresh data arrives.
    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
    renderDash()
    expect(screen.queryByText('7')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('7')).toBeInTheDocument())
  })
})
