import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import DocumentApprovals from '../pages/DocumentApprovals'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['document.approve'],
  },
}

const LIBRARIES = [{ library_id: 5, library_name: 'کتابخانه اسلامی' }]
const LIBRARIANS = [{ librarian_id: 1, librarian_name: 'دولت نظر' }]

function row(status) {
  return {
    approval_id: 1,
    receiving_document_id: 3,
    library_id: 5,
    librarian_id: 1,
    status,
    approval_date: status === 'pending' ? null : '2026-09-01',
    remarks: null,
    receiving_document: {
      student_program: {
        student: { name: 'Ahmad', registration_number: 'STU-2026-0001' },
        suggested_topic: { topic_name: 'AI' },
      },
    },
    library: LIBRARIES[0],
    librarian: LIBRARIANS[0],
  }
}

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

function renderApprovals() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <DocumentApprovals />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

/** The combobox trigger a Field renders under its <label> inside the dialog, or null. */
function fieldCombobox(dialog, labelText) {
  const label = within(dialog).queryAllByText(labelText).find((el) => el.tagName === 'LABEL')
  return label ? label.closest('div').querySelector('button') : null
}

describe('DocumentApprovals — library/librarian editable only while pending', () => {
  beforeEach(() => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
  })

  it('pending approval: pickers are shown and the PUT carries the assignment', async () => {
    const user = userEvent.setup()
    const updates = []
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/document-approvals')) {
        const method = opts?.method ?? 'GET'
        if (method === 'PUT') {
          updates.push(JSON.parse(opts.body))
          return { body: { success: true, data: { id: 1 } } }
        }
        return { body: listPayload([row('pending')]) }
      }
      if (String(url).includes('/receiving-documents')) return { body: listPayload([]) }
      if (String(url).includes('/librarians')) return { body: { success: true, data: LIBRARIANS } }
      if (String(url).includes('/libraries')) return { body: { success: true, data: LIBRARIES } }
      return { body: listPayload([]) }
    })
    renderApprovals()

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Approval' })

    const library = fieldCombobox(dialog, 'Library')
    const librarian = fieldCombobox(dialog, 'Librarian')
    expect(library).toBeTruthy()
    expect(librarian).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit Approval' })).not.toBeInTheDocument()
    })
    expect(updates).toHaveLength(1)
    expect(updates[0].library_id).toBe(5)
    expect(updates[0].librarian_id).toBe(1)
  })

  it('finalized approval: pickers are hidden and the PUT omits the assignment', async () => {
    const user = userEvent.setup()
    const updates = []
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/document-approvals')) {
        const method = opts?.method ?? 'GET'
        if (method === 'PUT') {
          updates.push(JSON.parse(opts.body))
          return { body: { success: true, data: { id: 1 } } }
        }
        return { body: listPayload([row('approved')]) }
      }
      if (String(url).includes('/receiving-documents')) return { body: listPayload([]) }
      if (String(url).includes('/librarians')) return { body: { success: true, data: LIBRARIANS } }
      if (String(url).includes('/libraries')) return { body: { success: true, data: LIBRARIES } }
      return { body: listPayload([]) }
    })
    renderApprovals()

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Approval' })

    expect(fieldCombobox(dialog, 'Library')).toBeNull()
    expect(fieldCombobox(dialog, 'Librarian')).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit Approval' })).not.toBeInTheDocument()
    })
    expect(updates).toHaveLength(1)
    expect(updates[0].library_id).toBeUndefined()
    expect(updates[0].librarian_id).toBeUndefined()
  })
})
