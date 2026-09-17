import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Roles from '../pages/Roles'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['Super Admin'],
    permissions: ['role.update', 'role.assign-permission'],
  },
}

const ROLE = {
  role_id: 7,
  role_name: 'University Admin',
  description: 'University level administrator',
  permissions_count: 1,
}

const PERMISSIONS = [
  { permission_id: 1, permission_name: 'user.update', description: 'Update user accounts' },
  { permission_id: 2, permission_name: 'student.view', description: 'View students' },
  { permission_id: 3, permission_name: 'student.create', description: 'Create students' },
]

function listPayload(rows) {
  return {
    success: true,
    data: {
      data: rows,
      current_page: 1,
      last_page: 1,
      total: rows.length,
      from: rows.length ? 1 : 0,
      to: rows.length,
    },
  }
}

function renderRoles() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <Roles />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

/** Open the edit modal and return its dialog. */
async function openEditModal(user) {
  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  return screen.findByRole('dialog', { name: 'Edit Role' })
}

describe('Roles — permission search inside the edit modal', () => {
  beforeEach(() => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    mockApi((url) => {
      const u = String(url)
      if (u.includes('/auth/me')) return { body: ME }
      if (u.includes('/permissions')) return { body: { success: true, data: { data: PERMISSIONS } } }
      // The role's assigned permissions arrive from the detail endpoint.
      if (u.includes('/roles/7')) return { body: { success: true, data: { permissions: ['user.update'] } } }
      if (u.includes('/roles')) return { body: listPayload([ROLE]) }
      return { body: listPayload([]) }
    })
  })

  it('filters the permission list by code, label and description', async () => {
    const user = userEvent.setup()
    renderRoles()

    const dialog = await openEditModal(user)
    const filter = within(dialog).getByLabelText('Search permissions…')

    // The assigned permission shows checked before any filtering. Rows render
    // the translated permission label only (permDesc lines were removed).
    await waitFor(() => expect(within(dialog).getAllByRole('checkbox')).toHaveLength(3))
    expect(within(dialog).getByText('Update User').closest('label').querySelector('input')).toBeChecked()

    await user.type(filter, 'student')
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(dialog).queryByText('Update User')).not.toBeInTheDocument()

    // Case-insensitive.
    await user.clear(filter)
    await user.type(filter, 'STUDENT')
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2)

    // Code match, with the dot treated as a space ("user update" → user.update).
    await user.clear(filter)
    await user.type(filter, 'user update')
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1)
    expect(within(dialog).getByText('Update User')).toBeInTheDocument()

    // Description match — descriptions are no longer rendered, but the filter
    // still matches them: "create students" only exists in the API description
    // of student.create, so exactly that row survives the filter.
    await user.clear(filter)
    await user.type(filter, 'create students')
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1)
    expect(within(dialog).getByText('Create Student')).toBeInTheDocument()
  })

  it('shows an empty state when nothing matches', async () => {
    const user = userEvent.setup()
    renderRoles()

    const dialog = await openEditModal(user)
    await waitFor(() => expect(within(dialog).getAllByRole('checkbox')).toHaveLength(3))

    await user.type(within(dialog).getByLabelText('Search permissions…'), 'no-such-permission')

    expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0)
    expect(within(dialog).getByText('No permissions match your search')).toBeInTheDocument()
  })

  it('resets the filter when the modal is reopened', async () => {
    const user = userEvent.setup()
    renderRoles()

    let dialog = await openEditModal(user)
    await user.type(within(dialog).getByLabelText('Search permissions…'), 'student')
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2)

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    dialog = await openEditModal(user)

    expect(within(dialog).getByLabelText('Search permissions…')).toHaveValue('')
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(3)
  })
})
