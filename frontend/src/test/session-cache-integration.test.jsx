import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { apiOptions, SESSION_CLEAR_EVENT } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import Dashboard from '../pages/Dashboard'
import { AuthProvider } from '../context/AuthContext'
import { LanguageProvider } from '../context/LanguageContext'
import { createSessionCache } from '../utils/sessionCache'
import { mockApi } from './utils'

// A working sessionStorage (jsdom's own is unusable on opaque origins) so
// these tests exercise the real persistence path end to end.
function makeMemoryStorage() {
  const data = new Map()
  return {
    get length() {
      return data.size
    },
    key(index) {
      return [...data.keys()][index] ?? null
    },
    getItem(key) {
      return data.has(String(key)) ? data.get(String(key)) : null
    },
    setItem(key, value) {
      data.set(String(key), String(value))
    },
    removeItem(key) {
      data.delete(String(key))
    },
    clear() {
      data.clear()
    },
  }
}

const storage = makeMemoryStorage()

beforeAll(() => {
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: storage })
})

afterAll(() => {
  delete window.sessionStorage
})

// Reset the module-level caches (same event AuthContext dispatches on logout)
// and wipe storage so every test starts from a clean, empty session.
beforeEach(() => {
  storage.clear()
  localStorage.clear()
  localStorage.setItem('gpms_lang', 'en')
  window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
})

// The dashboard renders a chart.js donut. jsdom has no canvas implementation
// (getContext returns null), so chart.js throws while measuring a detached
// canvas — stub the canvas chart out: these tests are about the session cache.
vi.mock('react-chartjs-2', () => ({ Pie: () => null }))

const LIST_ENVELOPE = {
  success: true,
  message: 'ok',
  data: { data: [{ id: 1, name: 'row' }], current_page: 1, last_page: 1, total: 1, from: 1, to: 1 },
}

const DASH_ENVELOPE = {
  success: true,
  message: 'ok',
  data: {
    students: { total: 7 },
    programs: { total: 1, active: 1, graduated: 0 },
    supervisors: { total: 2 },
    suggestions: { total: 1 },
    proposals: { total: 1 },
    progress_reports: { pending: 1 },
    documents: { total: 1 },
    checklists: { total: 1 },
    defenses: { total: 1, pending: 1, completed: 1 },
  },
}

// The exact storage key createSessionCache writes for a given cache.
function storageKey(namespace, scope, key) {
  return `gpms:cache:v1:${namespace}:${scope}:${encodeURIComponent(key)}`
}

// useCrud('/widgets') with defaults issues this exact request URL.
const CRUD_URL = '/widgets?per_page=15&page=1'

function createProbeCache() {
  return createSessionCache({ namespace: 'probe' })
}

function CrudHarness() {
  const crud = useCrud('/widgets')
  return <div data-testid="crud">{crud.loading ? 'loading' : `rows:${crud.rows.length}`}</div>
}

function renderDash() {
  // StatCard count-up animates via rAF; prefers-reduced-motion renders the
  // target value immediately so assertions are deterministic.
  const originalMatchMedia = window.matchMedia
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
  try {
    return render(
      <MemoryRouter>
        <AuthProvider>
          <LanguageProvider>
            <Dashboard />
          </LanguageProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
  } finally {
    window.matchMedia = originalMatchMedia
  }
}

describe('session-persistent cache across a page reload (F5)', () => {
  it('paints cached list rows on the first frame after a reload, then refreshes in the background', async () => {
    // Data persisted by a previous page load (what sessionStorage holds after F5).
    localStorage.setItem('gpms_user', JSON.stringify({ id: 1, username: 'admin' }))
    storage.setItem(storageKey('crud', 'u1', CRUD_URL), JSON.stringify(LIST_ENVELOPE.data))
    const fetchMock = mockApi(() => ({ body: LIST_ENVELOPE }))

    render(<CrudHarness />)

    // No loading flash — the persisted rows paint on the very first frame.
    expect(screen.getByTestId('crud').textContent).toBe('rows:1')
    // The mount effect still fires a background refresh.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })

  it('restores the dashboard stats instantly after a reload (no skeleton flash)', () => {
    localStorage.setItem('gpms_user', JSON.stringify({ id: 1, username: 'admin' }))
    // A distinctive count in the persisted stats, rendered by the academic
    // status panel — that panel is not permission-gated, so it proves the
    // cached stats painted on the first frame instead of a skeleton.
    const cachedStats = {
      ...DASH_ENVELOPE.data,
      programs: { total: 1, active: 1, graduated: 0, suspended: 9, withdrawn: 0 },
    }
    storage.setItem(storageKey('dash', 'u1', '/dashboard'), JSON.stringify({ stats: cachedStats }))
    mockApi(() => ({ body: DASH_ENVELOPE }))

    renderDash()

    // Present immediately — no skeleton, no waiting for the network.
    expect(screen.getByText('9')).toBeInTheDocument()
  })

  it('serves persisted dropdown options without a network request while within the TTL', async () => {
    localStorage.setItem('gpms_user', JSON.stringify({ id: 1, username: 'admin' }))
    const url = '/widgets?per_page=500'
    storage.setItem(storageKey('options', 'u1', url), JSON.stringify({ value: LIST_ENVELOPE, ts: Date.now() }))
    const fetchMock = mockApi(() => ({ body: LIST_ENVELOPE }))

    const env = await apiOptions(url)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(env).toEqual(LIST_ENVELOPE)
  })

  it('clears every persisted entry when the session ends (logout / 401 / expiry)', async () => {
    localStorage.setItem('gpms_user', JSON.stringify({ id: 1, username: 'admin' }))
    storage.setItem(storageKey('crud', 'u1', CRUD_URL), JSON.stringify(LIST_ENVELOPE.data))
    storage.setItem(storageKey('options', 'u1', '/widgets?per_page=500'), JSON.stringify({ value: LIST_ENVELOPE, ts: Date.now() }))
    storage.setItem(storageKey('dash', 'u1', '/dashboard'), JSON.stringify({ stats: DASH_ENVELOPE.data }))
    expect(storage.length).toBe(3)

    // Same event AuthContext dispatches on logout, 401 and expiry.
    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))

    // Every persisted entry is gone, so a next visit cannot paint stale data.
    expect(storage.length).toBe(0)
    mockApi(() => ({ body: LIST_ENVELOPE }))
    render(<CrudHarness />)
    expect(screen.getByTestId('crud').textContent).toBe('loading')
  })

  it('never restores the previous user/org scope data after switching accounts', async () => {
    // Alice's rows are persisted in sessionStorage under scope u1.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 1, username: 'alice' }))
    storage.setItem(storageKey('crud', 'u1', CRUD_URL), JSON.stringify(LIST_ENVELOPE.data))

    // Bob signs in on the same tab; fresh render, empty in-memory cache.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 2, username: 'bob' }))
    mockApi(() => ({ body: LIST_ENVELOPE }))
    render(<CrudHarness />)

    // Bob must see the loading state — never Alice's rows.
    expect(screen.getByTestId('crud').textContent).toBe('loading')
    // Fresh data arrives via the network, not the previous user's cache.
    await waitFor(() => expect(screen.getByTestId('crud').textContent).toBe('rows:1'))
  })

  it('never flashes the previous account data during a logout → login cycle', async () => {
    // Alice loads a page: rows land in memory AND sessionStorage.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 1, username: 'alice' }))
    mockApi(() => ({ body: LIST_ENVELOPE }))
    const first = render(<CrudHarness />)
    await waitFor(() => expect(screen.getByTestId('crud').textContent).toBe('rows:1'))
    first.unmount()

    // Logout clears memory + every persisted entry (same event AuthContext fires).
    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
    expect(storage.length).toBe(0)

    // Bob signs in on the same tab — the very first frame must show the
    // loading state, never Alice's rows.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 2, username: 'bob' }))
    mockApi(() => ({ body: LIST_ENVELOPE }))
    render(<CrudHarness />)
    expect(screen.getByTestId('crud').textContent).toBe('loading')
    await waitFor(() => expect(screen.getByTestId('crud').textContent).toBe('rows:1'))
  })

  it('scopes persisted entries by org level/id as well as user id', async () => {
    // Same user id but a different org scope must not share entries.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 5, username: 'x', organization: { level: 'university', id: 10 } }))
    const uni = createProbeCache()
    uni.set('k', 'university-data')

    localStorage.setItem('gpms_user', JSON.stringify({ id: 5, username: 'x', organization: { level: 'faculty', id: 20 } }))
    const fac = createProbeCache()
    expect(fac.get('k')).toBeUndefined()

    localStorage.setItem('gpms_user', JSON.stringify({ id: 5, username: 'x', organization: { level: 'university', id: 10 } }))
    const uniAgain = createProbeCache()
    expect(uniAgain.get('k')).toBe('university-data')
  })
})
