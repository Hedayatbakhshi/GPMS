import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Students from '../pages/Students'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['student.create', 'student.update', 'student.delete', 'student.view'],
  },
}

/** In-memory student store the mock list/PUT handlers read and mutate. */
let store = []

function listPayload() {
  return {
    success: true,
    data: {
      data: store,
      current_page: 1,
      last_page: 1,
      total: store.length,
      from: store.length ? 1 : 0,
      to: store.length,
    },
  }
}

function renderStudents() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <Students />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

/** Find the <input> under a Field label inside the dialog. */
function fieldInput(dialog, labelText) {
  const label = within(dialog).getAllByText(labelText).find((el) => el.tagName === 'LABEL')
  return label.closest('div').querySelector('input')
}

describe('Students edit flow', () => {
  beforeEach(() => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    store = [
      {
        student_id: 1,
        registration_number: 'STU-2026-0001',
        name: 'Ahmad',
        last_name: 'Wardak',
        email: 'a@gpms.local',
        contact_information: '0700123456',
        workplace: 'Kabul Uni',
        emergency_contact_phone: null,
      },
    ]
  })

  it('sends the edited value in the PUT payload and shows it after save + reopen', async () => {
    const user = userEvent.setup()
    const putPayloads = []
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) {
        const method = opts?.method ?? 'GET'
        if (method === 'POST' && String(url).includes('_method=PUT')) {
          // The real request is multipart FormData — read it like the server would.
          const body = opts.body
          const snapshot = {}
          if (body instanceof FormData) {
            for (const key of body.keys()) snapshot[key] = body.get(key)
          }
          putPayloads.push(snapshot)
          store = store.map((s) => (s.student_id === 1 ? { ...s, ...snapshot } : s))
          return { body: { success: true, data: { id: 1 } } }
        }
        return { body: listPayload() }
      }
      return { body: listPayload() }
    })
    renderStudents()

    // 1. Open edit for the seeded student.
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    let dialog = screen.getByRole('dialog', { name: 'Edit Student' })
    const workplace = fieldInput(dialog, 'Workplace')
    expect(workplace.value).toBe('Kabul Uni')

    // 2. Change the value and save.
    await user.clear(workplace)
    await user.type(workplace, 'Herat Uni')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    // 3. Modal closes after a successful update.
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit Student' })).not.toBeInTheDocument()
    })

    // 4. The edited value was actually in the PUT payload.
    expect(putPayloads).toHaveLength(1)
    expect(putPayloads[0].workplace).toBe('Herat Uni')

    // 5. Reopen edit — the form must show the persisted (new) value.
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    dialog = screen.getByRole('dialog', { name: 'Edit Student' })
    await waitFor(() => {
      expect(fieldInput(dialog, 'Workplace').value).toBe('Herat Uni')
    })
  })
})
