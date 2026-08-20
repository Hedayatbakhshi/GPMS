import { describe, expect, it } from 'vitest'
import { translations } from '../i18n/translations'
import { buildDefenseFormHtml, buildVerificationFormHtml } from '../utils/officialForms'

const t = (key) => translations.en[key] ?? key
const dariT = (key) => translations.fa[key] ?? key

const SAMPLE_PROGRAM = {
  student_program_id: 1,
  student: { name: 'Ahmad Wardak', registration_number: 'STU-2020-001' },
  degree: { degree_name: 'Master of Science' },
  department: {
    department_name: 'Computer Science',
    faculty: { faculty_name: 'Engineering', university: { university_name: 'Kabul University' } },
  },
  supervisor_teacher: { name: 'Dr. Rahimi' },
}

describe('officialForms (FR-218)', () => {
  it('builds a defense evaluation form with student, scores, total and grade', () => {
    const html = buildDefenseFormHtml(
      {
        student_program: SAMPLE_PROGRAM,
        location: { location_name: 'Hall A' },
        defense_date: '2026-06-15',
        total_score: 88.5,
        final_grade: 'A',
        status: 'completed',
        scores: [
          { score: 20, criterion: { criterion_name: 'Presentation', maximum_score: 20 } },
          { score: 18, criterion: { criterion_name: 'Content', maximum_score: 20 } },
        ],
        referees: [{ referee: { supervisor_teacher: { name: 'Dr. Noori' } } }],
      },
      t,
      'ltr',
    )

    expect(html).toContain('Kabul University')
    expect(html).toContain('Ahmad Wardak')
    expect(html).toContain('STU-2020-001')
    expect(html).toContain('Presentation')
    expect(html).toContain('38 / 40')
    expect(html).toContain('<div class="val">A</div>')
    expect(html).toContain('Dr. Noori')
    // RTL forms carry the dir attribute.
    expect(html).toContain('dir="ltr"')
  })

  it('renders the verification form with referees and remarks', () => {
    const html = buildVerificationFormHtml(
      {
        student_program: SAMPLE_PROGRAM,
        verification_date: '2026-05-01',
        defense_date: '2026-06-15',
        status: 'verified',
        remarks: 'All documents verified',
        referees: [{ supervisor_teacher: { name: 'Dr. Noori' } }],
      },
      t,
      'rtl',
    )

    expect(html).toContain('All documents verified')
    expect(html).toContain('Dr. Noori')
    expect(html).toContain('dir="rtl"')
    expect(html).toContain('2026-05-01')
  })

  it('localizes workflow status in a Dari verification form', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM, status: 'verified' },
      dariT,
      'rtl',
    )

    expect(html).toContain('تأیید شده')
    expect(html).not.toContain('Verified')
  })

  it('escapes HTML in dynamic fields', () => {
    const html = buildDefenseFormHtml(
      {
        student_program: {
          ...SAMPLE_PROGRAM,
          student: { name: '<script>alert(1)</script>', registration_number: 'X' },
        },
        scores: [],
        referees: [],
      },
      t,
      'ltr',
    )

    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
  })
})
