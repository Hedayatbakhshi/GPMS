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
  it('builds a defense evaluation form with student, scores and total (1-5 scale)', () => {
    const html = buildDefenseFormHtml(
      {
        student_program: SAMPLE_PROGRAM,
        location: { location_name: 'Hall A' },
        defense_date: '2026-06-15',
        total_score: 9,
        max_score: 10,
        final_grade: null,
        status: 'completed',
        scores: [
          { score: 5, criterion: { criterion_name: 'Presentation', maximum_score: 5 } },
          { score: 4, criterion: { criterion_name: 'Content', maximum_score: 5 } },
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
    expect(html).toContain('9 / 10')
    expect(html).not.toContain('finalGrade')
    expect(html).toContain('Dr. Noori')
    // RTL forms carry the dir attribute.
    expect(html).toContain('dir="ltr"')
  })

  it('renders appendices 3 and 4 only', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM },
      t,
      'rtl',
    )

    expect(html).toContain('ضمایم')
    expect(html).toContain('ضمیمه شماره (3) گزارش تحقیق')
    expect(html).toContain('ضمیمه شماره (4) فورم تأییدی از تکمیل پروژه')
    expect(html).not.toContain('ضمیمه شماره (1)')
    expect(html).not.toContain('ضمیمه شماره (2)')
    expect(html).toContain('dir="rtl"')
  })

  it('fills parentheses from backend data, keeps signature empty', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM, referees: [] },
      t,
      'rtl',
    )

    expect(html).toContain('Ahmad Wardak')
    expect(html).toContain('Computer Science')
    expect(html).toContain('Dr. Rahimi')
    expect(html).toContain('امضاء')
    expect(html).not.toContain('محترم ( ) فرزند ( )')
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
