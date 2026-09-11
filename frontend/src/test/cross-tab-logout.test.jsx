import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DATA_CHANNEL_NAME, SESSION_CLEAR_EVENT, TAB_ID, UNAUTHORIZED_EVENT } from '../api/client'
import { AuthProvider, useAuth } from '../context/AuthContext'
import { useCrud } from '../hooks/useCrud'
import ProtectedRoute from '../components/ProtectedRoute'
import { mockApi, seedSession } from './utils'

// A working sessionStorage (jsdom's own is unusable on opaque origins) so the
// session-end wipe can be observed — mirrors test/session-cache.test.js.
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

let storage

beforeAll(() => {
  storage = makeMemoryStorage()
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: storage })
})

afterAll(() => {
  delete window.sessionStorage
})

// The module's relay uses a real BroadcastChannel (jsdom supports it). A
// "remote tab" is another BroadcastChannel on the same channel name: messages
// posted there reach the module's onmessage as if from another tab.
const remoteChannels = []
function remoteTab() {
  const ch = new BroadcastChannel(DATA_CHANNEL_NAME)
  remoteChannels.push(ch)
  return ch
}

afterEach(() => {
  for (const ch of remoteChannels.splice(0)) ch.close()
})

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['dashboard.view'],
  },
}

const LIST_ENVELOPE = {
  success: true,
  message: 'ok',
  data: { data: [{ id: 1, name: 'row' }], current_page: 1, last_page: 1, total: 1, from: 1, to: 1 },
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('gpms_lang', 'en')
  storage.clear()
  // Reset module-level caches the same way AuthContext does on logout.
  window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))
})

function authApi() {
  return mockApi((url) => {
    if (String(url).includes('/auth/me')) return { body: ME }
    if (String(url).includes('/auth/logout')) return { body: { success: true, data: {} } }
    if (String(url).includes('/widgets')) return { body: LIST_ENVELOPE }
    return { status: 404, body: { success: false, message: 'unexpected call' } }
  })
}

function AuthProbe() {
  const { isAuthenticated, user, logout } = useAuth()
  return (
    <div>
      <span data-testid="auth">{isAuthenticated ? `user:${user?.username}` : 'logged-out'}</span>
      {isAuthenticated && <button onClick={() => logout()}>logout</button>}
    </div>
  )
}

function CrudHarness() {
  const crud = useCrud('/widgets')
  return <div data-testid="crud">{crud.loading ? 'loading' : `rows:${crud.rows.length}`}</div>
}

function renderShell(initialEntries = ['/dashboard']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<div data-testid="login">login-page</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div data-testid="dash">dashboard-page</div>} />
            <Route path="/probe" element={<AuthProbe />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

function renderHarness() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <CrudHarness />
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function sendRemoteLogout(ts = Date.now(), tabId = 'tab-a', { awaitClear = true } = {}) {
  const remote = remoteTab()
  await act(async () => {
    remote.postMessage({ type: 'logout', tabId, ts })
    // BroadcastChannel delivery is a task — wait until it flushed (the
    // token is only still present when the message was truly remote, i.e.
    // not from this tab; a fixed sleep was flaky under load).
    await new Promise((resolve) => {
      const t = setInterval(() => {
        if (localStorage.getItem('gpms_token') === null) {
          clearInterval(t)
          resolve()
        }
      }, 5)
      // Hard cap so a genuine no-op (already logged out / ignored message)
      // still proceeds to the assertions below.
      setTimeout(() => {
        clearInterval(t)
        resolve()
      }, 1000)
    })
  })
  if (awaitClear && localStorage.getItem('gpms_token') !== null) {
    // Deterministic completion signal: the receiving tab's clearSession
    // removes the shared token synchronously, right before wiping caches.
    await waitFor(() => expect(localStorage.getItem('gpms_token')).toBeNull())
  }
}

// jsdom exposes StorageEvent on http origins, but keep a plain-Event fallback
// so the storage-path tests are robust in any environment.
function fireStorageEvent({ key, oldValue, newValue }) {
  const ev =
    typeof StorageEvent !== 'undefined'
      ? new StorageEvent('storage', { key, oldValue, newValue })
      : Object.assign(new Event('storage'), { key, oldValue, newValue })
  window.dispatchEvent(ev)
}

describe('cross-tab logout (BroadcastChannel)', () => {
  it('another tab logging out makes this tab unauthenticated and redirects to /login', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash') // authenticated after restore

    await sendRemoteLogout()

    expect(screen.queryByTestId('dash')).not.toBeInTheDocument()
    expect(screen.getByTestId('login')).toBeInTheDocument()
    expect(localStorage.getItem('gpms_token')).toBeNull()
    expect(localStorage.getItem('gpms_user')).toBeNull()
  })

  it('clears the in-memory CRUD cache after a remote logout', async () => {
    seedSession()
    const fetchMock = authApi()

    const first = renderHarness()
    await waitFor(() => expect(screen.getByTestId('crud').textContent).toBe('rows:1'))
    first.unmount()

    // Return visit paints the cached rows on the very first frame. This
    // instance stays mounted while the logout arrives so its AuthProvider
    // listener is the one receiving the remote event.
    const second = renderHarness()
    expect(screen.getByTestId('crud').textContent).toBe('rows:1')

    // The remote logout's ts must postdate this provider's session start
    // (set when its /auth/me restore resolves) — an older ts is correctly
    // ignored as a previous session's stale message. Wait for that restore
    // before posting, instead of racing it.
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/auth/me')).length).toBeGreaterThanOrEqual(2),
    )

    await sendRemoteLogout()
    second.unmount()

    // After the remote logout the cache is gone: the next mount must show
    // the loading state, not the previous session's rows.
    const third = renderHarness()
    expect(screen.getByTestId('crud').textContent).toBe('loading')
    third.unmount()
  })

  it('wipes persisted sessionStorage cache entries after a remote logout', async () => {
    seedSession()
    authApi()
    // Entries persisted by a previous page load (any namespace/scope) — the
    // session-end wipe must remove every gpms:cache:v1:* key.
    storage.setItem('gpms:cache:v1:crud:u1:/widgets%3Fper_page%3D15%26page%3D1', JSON.stringify(LIST_ENVELOPE.data))
    storage.setItem('gpms:cache:v1:options:u1:/universities%3Fper_page%3D100', JSON.stringify({ value: [], ts: 1 }))

    renderShell()
    await screen.findByTestId('dash')

    await sendRemoteLogout()

    expect(storage.length).toBe(0)
  })

  it('broadcasts only {type, tabId, ts} on logout — no token/user/sensitive data', async () => {
    seedSession()
    authApi()
    renderShell(['/probe'])
    await screen.findByTestId('auth')

    const remote = remoteTab()
    const got = new Promise((resolve) => {
      remote.onmessage = (e) => {
        // The /auth/logout POST also broadcasts a data-change for '/auth';
        // wait for the actual logout announcement.
        if (e.data?.type === 'logout') resolve(e.data)
      }
    })

    await userEvent.click(screen.getByRole('button', { name: 'logout' }))
    const msg = await got

    expect(msg).toEqual({ type: 'logout', tabId: TAB_ID, ts: expect.any(Number) })
    for (const key of ['token', 'password', 'username', 'email', 'user', 'roles', 'permissions', 'organization', 'headers']) {
      expect(msg).not.toHaveProperty(key)
    }

    // Single-tab logout still behaves exactly as before.
    expect(localStorage.getItem('gpms_token')).toBeNull()
    expect(localStorage.getItem('gpms_user')).toBeNull()
    await waitFor(() => expect(screen.getByTestId('login')).toBeInTheDocument())
  })

  it('a simultaneous 401 and remote logout is safe (idempotent, single redirect)', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash')

    const remote = remoteTab()
    await act(async () => {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
      remote.postMessage({ type: 'logout', tabId: 'tab-a', ts: Date.now() })
      // Wait for the token removal (the 401 clears it synchronously) instead
      // of a fixed sleep — see sendRemoteLogout.
      await waitFor(() => expect(localStorage.getItem('gpms_token')).toBeNull())
    })

    expect(screen.queryByTestId('dash')).not.toBeInTheDocument()
    expect(screen.getByTestId('login')).toBeInTheDocument()
  })

  it('duplicate remote logout events are harmless', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash')

    await sendRemoteLogout()
    await sendRemoteLogout()

    expect(screen.getByTestId('login')).toBeInTheDocument()
    expect(localStorage.getItem('gpms_token')).toBeNull()
  })

  it('a logout announced before this tab\'s session started is ignored (stale event)', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash') // sessionStart is set on successful restore

    // ts predates this tab's session start (rapid logout → login scenario).
    await sendRemoteLogout(Date.now() - 60_000, 'tab-a', { awaitClear: false })

    expect(screen.getByTestId('dash')).toBeInTheDocument()
    expect(screen.queryByTestId('login')).not.toBeInTheDocument()
  })
})

describe('cross-tab logout (storage-event fallback)', () => {
  it('gpms_token removal in shared localStorage logs this tab out', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash')

    // Another tab removed the shared token; this tab receives the event.
    localStorage.removeItem('gpms_token')
    await act(async () => {
      fireStorageEvent({ key: 'gpms_token', oldValue: 'tok', newValue: null })
    })

    expect(screen.queryByTestId('dash')).not.toBeInTheDocument()
    expect(screen.getByTestId('login')).toBeInTheDocument()
  })

  it('gpms_token being WRITTEN (login elsewhere) does not log this tab out', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash')

    await act(async () => {
      fireStorageEvent({ key: 'gpms_token', oldValue: null, newValue: 'tok-2' })
    })

    expect(screen.getByTestId('dash')).toBeInTheDocument()
  })

  it('a stale removal event cannot log out a session with a newer token (rapid re-login)', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash')

    // A newer token has been written since the removal happened (re-login).
    localStorage.setItem('gpms_token', 'tok-2')
    await act(async () => {
      fireStorageEvent({ key: 'gpms_token', oldValue: 'tok', newValue: null })
    })

    expect(screen.getByTestId('dash')).toBeInTheDocument()
  })

  it('other storage keys are ignored', async () => {
    seedSession()
    authApi()
    renderShell()
    await screen.findByTestId('dash')

    await act(async () => {
      fireStorageEvent({ key: 'gpms_user', oldValue: '{"id":1}', newValue: null })
    })

    expect(screen.getByTestId('dash')).toBeInTheDocument()
  })
})