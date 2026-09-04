import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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

const LIST = {
  success: true,
  data: { data: [], current_page: 1, last_page: 1, total: 0, from: 0, to: 0 },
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

/** Find the <input> that a Field renders under its <label> inside the modal. */
function fieldInput(dialog, labelText) {
  const label = within(dialog).getAllByText(labelText).find((el) => el.tagName === 'LABEL')
  return label.closest('div').querySelector('input')
}

const PHONE_ERROR = /Numbers only/

describe('Students contact fields — real-time number validation', () => {
  it('flags text typed into Contact Information, blocks save, clears live on fix', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    const user = userEvent.setup()
    let posts = 0
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) {
        if ((opts?.method ?? 'GET') === 'POST') {
          posts += 1
          return { body: { success: true, data: { student_id: 1 } } }
        }
        return { body: LIST }
      }
      return { body: LIST }
    })
    renderStudents()

    await user.click(await screen.findByRole('button', { name: 'Add Student' }))
    const dialog = screen.getByRole('dialog', { name: 'Add Student' })
    const contact = fieldInput(dialog, 'Contact Information')
    expect(contact).toBeTruthy()

    // No error while empty, appears the moment a letter is typed.
    expect(within(dialog).queryByText(PHONE_ERROR)).not.toBeInTheDocument()
    await user.type(contact, 'abc')
    expect(within(dialog).getByText(PHONE_ERROR)).toBeInTheDocument()

    // Save must not fire while the field is invalid.
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(posts).toBe(0)
    expect(within(dialog).getByText(PHONE_ERROR)).toBeInTheDocument()

    // The error clears as soon as the value is phone-shaped again.
    await user.clear(contact)
    await user.type(contact, '0700 123-456')
    expect(within(dialog).queryByText(PHONE_ERROR)).not.toBeInTheDocument()

    // Save succeeds now.
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(posts).toBe(1)
  })

  it('validates Relative Phone the same way, allowing a leading +', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    const user = userEvent.setup()
    let posts = 0
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) {
        if ((opts?.method ?? 'GET') === 'POST') {
          posts += 1
          return { body: { success: true, data: { student_id: 1 } } }
        }
        return { body: LIST }
      }
      return { body: LIST }
    })
    renderStudents()

    await user.click(await screen.findByRole('button', { name: 'Add Student' }))
    const dialog = screen.getByRole('dialog', { name: 'Add Student' })
    const relativePhone = fieldInput(dialog, 'Relative Phone')
    expect(relativePhone).toBeTruthy()

    await user.type(relativePhone, '+93 70 012 3456')
    expect(within(dialog).queryByText(PHONE_ERROR)).not.toBeInTheDocument()

    await user.type(relativePhone, 'x')
    expect(within(dialog).getByText(PHONE_ERROR)).toBeInTheDocument()

    // Fixing the offending character is enough for the error to go away.
    await user.type(relativePhone, '{Backspace}')
    expect(within(dialog).queryByText(PHONE_ERROR)).not.toBeInTheDocument()
  })
})
