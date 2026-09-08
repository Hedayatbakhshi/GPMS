import { describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { api, apiOptions, apiUpload } from '../api/client'
import Departments from '../pages/Departments'
import { AuthProvider, useAuth } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['department.view', 'department.create', 'department.update', 'department.delete'],
  },
}

function renderDepartments() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <Departments />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

describe('cross-page data propagation', () => {
  it('refreshes a mounted list when another code path writes to the same resource', async () => {
    const store = [{ department_id: 1, department_name: 'CS', status: 'active', faculty: null }]
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/faculties')) return { body: { success: true, data: { data: [] } } }
      if (String(url).includes('/departments')) {
        const method = opts?.method ?? 'GET'
        if (method === 'PUT') {
          store[0] = { ...store[0], ...JSON.parse(opts.body) }
          return { body: { success: true, data: store[0] } }
        }
        return {
          body: {
            success: true,
            data: {
              data: store,
              current_page: 1,
              last_page: 1,
              total: store.length,
              from: 1,
              to: store.length,
            },
          },
        }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    renderDepartments()

    // Row visible with the original name.
    await screen.findByText('CS')

    // Simulate a write performed from another page / code path (e.g. a
    // multipart edit or a sub-resource write).
    await act(async () => {
      await api('/departments/1', { method: 'PUT', body: { department_name: 'Software Engineering' } })
      // The live-refresh listener debounces; let it fire inside act.
      await new Promise((r) => setTimeout(r, 250))
    })

    // The mounted list reflects the change — no navigation, no re-login.
    await waitFor(() => expect(screen.queryByText('CS')).not.toBeInTheDocument())
    await screen.findByText('Software Engineering')
  })

  it('invalidates cached option lists for multipart _method=PUT edits', async () => {
    let studentFetches = 0
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) {
        const method = opts?.method ?? 'GET'
        if (method === 'POST' && String(url).includes('_method=PUT')) {
          return { body: { success: true, data: { id: 5 } } }
        }
        studentFetches += 1
        return {
          body: {
            success: true,
            data: {
              data: [{ student_id: 5, name: 'Ahmad' }],
              current_page: 1,
              last_page: 1,
              total: 1,
              from: 1,
              to: 1,
            },
          },
        }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    const url = '/students?per_page=500'
    await apiOptions(url)
    await apiOptions(url) // served from the option cache
    expect(studentFetches).toBe(1)

    // A student edit is a multipart upload (POST verb + _method=PUT in the
    // URL) — it must still invalidate the /students option list.
    const fd = new FormData()
    fd.append('name', 'Ahmad Karimi')
    await apiUpload('/students/5?_method=PUT', fd)

    await apiOptions(url) // must hit the network again
    expect(studentFetches).toBe(2)
  })

  it('invalidates cached option lists for sub-resource writes', async () => {
    let userFetches = 0
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/users')) {
        const method = opts?.method ?? 'GET'
        if (method === 'POST' && String(url).includes('/roles')) {
          return { body: { success: true, data: {} } }
        }
        userFetches += 1
        return { body: { success: true, data: { data: [] } } }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    const url = '/users?per_page=500'
    await apiOptions(url)
    await apiOptions(url)
    expect(userFetches).toBe(1)

    // Assigning a role is a write under /users — cached user lists must not
    // keep serving the stale snapshot.
    await api('/users/5/roles', { method: 'POST', body: { role_id: 2 } })

    await apiOptions(url)
    expect(userFetches).toBe(2)
  })
})

function RefreshProbe() {
  const { user, refreshUser } = useAuth()
  return (
    <div>
      <span data-testid="user">{user?.username ?? 'null'}</span>
      <button onClick={() => refreshUser()}>resync</button>
    </div>
  )
}

describe('auth snapshot resync', () => {
  it('refreshUser updates the persisted user snapshot (as after a self-edit)', async () => {
    seedSession({ user: { id: 1, username: 'oldname' } })
    let meCalls = 0
    mockApi((url) => {
      if (String(url).includes('/auth/me')) {
        meCalls += 1
        return {
          body: {
            success: true,
            data: {
              user: { id: 1, username: 'newname' },
              roles: ['University Admin'],
              permissions: ['user.view'],
            },
          },
        }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    render(
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <RefreshProbe />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>,
    )

    // The restore effect already resyncs via /auth/me on mount.
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('newname'))
    expect(JSON.parse(localStorage.getItem('gpms_user')).username).toBe('newname')
    expect(meCalls).toBe(1)

    // A manual resync (the Users page calls this after editing your own row).
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'resync' }))
    await waitFor(() => expect(meCalls).toBe(2))
  })
})
