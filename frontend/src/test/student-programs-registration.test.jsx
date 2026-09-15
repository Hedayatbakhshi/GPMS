import { beforeAll, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import StudentPrograms from '../pages/StudentPrograms'
import Students from '../pages/Students'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

// cmdk calls Element.prototype.scrollIntoView when an item is selected;
// jsdom does not implement it.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
})

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: [
      'student-program.create', 'student-program.update', 'student-program.delete', 'student-program.view',
      'student.create', 'student.update', 'student.delete', 'student.view',
    ],
  },
}

const STUDENTS = [
  { student_id: 1, name: 'Ahmad', registration_number: 'STU-2026-0001' },
  { student_id: 2, name: 'Fatima', registration_number: 'STU-2026-0002' },
]
const DEPARTMENTS = [{ department_id: 1, department_name: 'Computer Science' }]
const DEGREES = [{ degree_id: 1, degree_name: 'MSc', level: 'masters' }]
const PLANS = [{ educational_plan_id: 1, plan_name: 'Plan 2026' }]

/** Envelope shape for option-list fetches (apiOptions consumers). */
function optionEnvelope(items) {
  return { success: true, data: { data: items } }
}

/** Paginated envelope for useCrud list endpoints. */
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

function renderPrograms() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <StudentPrograms />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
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

/**
 * The input or combobox trigger a Field renders under its <label> inside the
 * dialog. Searchable React Aria ComboBoxes render an <input role=combobox>;
 * non-searchable ones render a plain <button>.
 */
function fieldControl(dialog, labelText) {
  const label = within(dialog).getAllByText(labelText).find((el) => el.tagName === 'LABEL')
  return label.closest('div').querySelector('input, button')
}

/**
 * Open the combobox under `label` and pick the option with the given label.
 * The React Aria ComboBox opens its menu on INPUT (menuTrigger="input"), not
 * on click, so searchable comboboxes get the option label typed into the
 * field to open + filter the list; non-searchable ones (button trigger) open
 * on click and show every option.
 */
async function pickCombobox(user, dialog, labelText, optionLabel) {
  const control = fieldControl(dialog, labelText)
  await user.click(control)
  if (control.tagName === 'INPUT') {
    await user.type(control, optionLabel)
  }
  const listbox = await screen.findByRole('listbox')
  // findBy (not getBy): some comboboxes load their options asynchronously
  // (e.g. educational plans load after a department is picked).
  await user.click(await within(listbox).findByRole('option', { name: optionLabel }))
}

describe('StudentPrograms registration number (moved from Students form)', () => {
  beforeEach(() => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
  })

  it('prefills the number from the picked student and sends the edited value on enroll', async () => {
    const user = userEvent.setup()
    const created = []
    let programs = []
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) return { body: optionEnvelope(STUDENTS) }
      if (String(url).includes('/departments')) return { body: optionEnvelope(DEPARTMENTS) }
      if (String(url).includes('/degrees')) return { body: optionEnvelope(DEGREES) }
      if (String(url).includes('/educational-plans')) return { body: optionEnvelope(PLANS) }
      if (String(url).includes('/student-programs')) {
        const method = opts?.method ?? 'GET'
        if (method === 'POST') {
          created.push(JSON.parse(opts.body))
          programs = [{ student_program_id: 99, ...created[created.length - 1] }]
          return { body: { success: true, data: { id: 99 } } }
        }
        return { body: listPayload(programs) }
      }
      return { body: listPayload([]) }
    })
    renderPrograms()

    await user.click(await screen.findByRole('button', { name: 'Enroll Student' }))
    const dialog = screen.getByRole('dialog', { name: 'Enroll Student' })

    // Picking a student fills the Registration Number input with their number.
    await pickCombobox(user, dialog, 'Student', 'Ahmad — STU-2026-0001')
    const regNumber = fieldControl(dialog, 'Registration Number')
    expect(regNumber.value).toBe('STU-2026-0001')
    // Manual entry is mandatory — the number is never generated.
    expect(regNumber).toBeRequired()

    // The registrar can edit it — the payload must carry the edited value.
    await user.clear(regNumber)
    await user.type(regNumber, 'STU-2026-0009')

    await pickCombobox(user, dialog, 'Department', 'Computer Science')
    await pickCombobox(user, dialog, 'Degree', "Master's")
    // Plan options load only after a department is picked; pickCombobox's
    // findByRole waits out that fetch.
    await pickCombobox(user, dialog, 'Educational Plan', 'Plan 2026')

    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Enroll Student' })).not.toBeInTheDocument()
    })
    expect(created).toHaveLength(1)
    expect(created[0].registration_number).toBe('STU-2026-0009')
    expect(created[0].student_id).toBe(1)
  })

  it('prefills the number on edit and PUTs the changed value', async () => {
    const user = userEvent.setup()
    const updated = []
    let programs = [
      {
        student_program_id: 1,
        student_id: 1,
        student: { student_id: 1, name: 'Ahmad', registration_number: 'STU-2026-0001' },
        department_id: 1,
        degree_id: 1,
        educational_plan_id: 1,
        class_id: null,
        semester_id: null,
        academic_status: 'active',
        start_date: null,
        enrollment_date: null,
        graduation_year: null,
        section: null,
      },
    ]
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) return { body: optionEnvelope(STUDENTS) }
      if (String(url).includes('/departments')) return { body: optionEnvelope(DEPARTMENTS) }
      if (String(url).includes('/degrees')) return { body: optionEnvelope(DEGREES) }
      if (String(url).includes('/educational-plans')) return { body: optionEnvelope(PLANS) }
      if (String(url).includes('/student-programs')) {
        const method = opts?.method ?? 'GET'
        if (method === 'PUT') {
          updated.push(JSON.parse(opts.body))
          programs = [{ ...programs[0], ...updated[updated.length - 1] }]
          return { body: { success: true, data: { id: 1 } } }
        }
        return { body: listPayload(programs) }
      }
      return { body: listPayload([]) }
    })
    renderPrograms()

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Program' })

    const regNumber = fieldControl(dialog, 'Registration Number')
    expect(regNumber.value).toBe('STU-2026-0001')

    await user.clear(regNumber)
    await user.type(regNumber, 'STU-2026-0007')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit Program' })).not.toBeInTheDocument()
    })
    expect(updated).toHaveLength(1)
    expect(updated[0].registration_number).toBe('STU-2026-0007')
  })

  it('removes the Registration Number field from the Students form', async () => {
    const user = userEvent.setup()
    const students = [
      { student_id: 1, registration_number: 'STU-2026-0001', name: 'Ahmad' },
    ]
    mockApi((url, opts) => {
      if (String(url).includes('/auth/me')) return { body: ME }
      if (String(url).includes('/students')) {
        if ((opts?.method ?? 'GET') === 'POST') return { body: { success: true, data: { student_id: 1 } } }
        return { body: listPayload(students) }
      }
      return { body: listPayload([]) }
    })
    renderStudents()

    // Create mode: the optional "auto-generated" input is gone.
    await user.click(await screen.findByRole('button', { name: 'Add Student' }))
    const createDialog = screen.getByRole('dialog', { name: 'Add Student' })
    expect(within(createDialog).queryByPlaceholderText('Enter manually — e.g. MS-2026-0001')).not.toBeInTheDocument()

    // Edit mode: the read-only registration number badge next to the photo is gone.
    await user.click(within(createDialog).getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const editDialog = screen.getByRole('dialog', { name: 'Edit Student' })
    expect(within(editDialog).queryByText('STU-2026-0001')).not.toBeInTheDocument()
  })
})
