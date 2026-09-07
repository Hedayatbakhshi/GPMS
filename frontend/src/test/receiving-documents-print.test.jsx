import { describe, expect, it, beforeEach } from 'vitest'
import { buildReceivingDocumentPrintHtml } from '../utils/receivingDocumentsPrint'
import { parseGregorian, toCalendarParts } from '../utils/calendars'

const DOC = {
  received_date: '2026-09-01',
  student_program: {
    student: { name: 'Ahmad', last_name: 'Wardak' },
    department: { department_name: 'CS', faculty: { faculty_name: 'F1', university: { university_name: 'U1' } } },
    suggested_topic: { topic_name: 'AI' },
  },
  teacher: { name: 'Dr. X' },
  approvals: [
    { library: { library_type: 'faculty', library_name: 'FacLib' }, librarian: { librarian_name: 'علی احمد' }, approval_date: '2026-09-02', status: 'approved' },
    { library: { library_type: 'university', library_name: 'UniLib' }, librarian: { librarian_name: 'زلمی خان' }, approval_date: '2026-09-03', status: 'approved' },
  ],
}

/** The Shamsi date string exactly as the print builder formats it. */
function shamsi(dateStr) {
  const p = toCalendarParts(parseGregorian(dateStr), 'shamsi')
  return `${p.year}/${String(p.month).padStart(2, '0')}/${String(p.day).padStart(2, '0')} هـ. ش`
}

describe('receiving document print — library approval boxes', () => {
  beforeEach(() => {
    localStorage.setItem('gpms_lang', 'en')
  })

  it('fills the faculty library box from the faculty-type approval', () => {
    const html = buildReceivingDocumentPrintHtml(DOC)
    expect(html).toContain('کتابخانه پوهنځی')
    expect(html).toContain('اسم: علی احمد')
    expect(html).toContain(`تاریخ: ${shamsi('2026-09-02')}`)
  })

  it('fills the university library box from the university-type approval', () => {
    const html = buildReceivingDocumentPrintHtml(DOC)
    expect(html).toContain('کتابخانه پوهنتون')
    expect(html).toContain('اسم: زلمی خان')
    expect(html).toContain('امضای آمر:')
    expect(html).toContain(`تاریخ: ${shamsi('2026-09-03')}`)
  })

  it('leaves the boxes blank when there are no approvals', () => {
    const html = buildReceivingDocumentPrintHtml({ ...DOC, approvals: [] })
    expect(html).toContain('کتابخانه پوهنځی')
    expect(html).toContain('اسم: ')
    expect(html).toContain('تاریخ: ')
  })
})
