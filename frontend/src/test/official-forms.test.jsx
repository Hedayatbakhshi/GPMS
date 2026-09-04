import { describe, expect, it } from 'vitest'
import { translations } from '../i18n/translations'
import { buildDefenseFormHtml, buildVerificationFormHtml, dariNumberWords } from '../utils/officialForms'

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

  it('spells Dari number words per the canonical 1–100 list', () => {
    expect(dariNumberWords(1)).toBe('یک')
    expect(dariNumberWords(11)).toBe('یازده')
    expect(dariNumberWords(19)).toBe('نوزده')
    expect(dariNumberWords(21)).toBe('بیست و یک')
    expect(dariNumberWords(42)).toBe('چهل و دو')
    expect(dariNumberWords(50)).toBe('پنجاه')
    expect(dariNumberWords(92)).toBe('نود و دو')
    expect(dariNumberWords(100)).toBe('صد')
    expect(dariNumberWords(0)).toBe('صفر')
    // Totals are capped at 100 — anything above falls back to raw digits.
    expect(dariNumberWords(175)).toBe('175')
    expect(dariNumberWords('')).toBe('')
  })

  it('prints digit and Dari word beside each prose total on the defense form', () => {
    const html = buildDefenseFormHtml(
      {
        student_program: SAMPLE_PROGRAM,
        defense_date: '2026-06-15',
        total_score: 92,
        max_score: 100,
        status: 'completed',
        thesis_scores: [{ score: 42 }],
        scores: [{ score: 50, criterion: { criterion_name: 'Content', maximum_score: 60 } }],
        referees: [],
      },
      t,
      'ltr',
    )

    expect(html).toContain('(42 - چهل و دو)')
    expect(html).toContain('(50 - پنجاه)')
    expect(html).toContain('(92 - نود و دو)')
  })

  it('labels the three signature columns with the committee roles', () => {
    const html = buildDefenseFormHtml(
      { student_program: SAMPLE_PROGRAM, scores: [], thesis_scores: [], referees: [] },
      t,
      'rtl',
    )

    expect(html).toContain('مناقش اول')
    expect(html).toContain('منشی کمیته فوق لیسانس')
    expect(html).toContain('مناقش دوم')
    expect(html).not.toContain('ارزیابی کننده:')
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

  it('right-aligns appendix headings and guideline paragraph in RTL', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM },
      t,
      'rtl',
    )

    // ضمیمه شماره (3)/(4) headings and the guideline paragraph are start-aligned
    // to the right in the RTL document instead of centered.
    expect(html).toContain('<h3 style="text-align:right;font-size:14px;color:#0f172a;margin:0 0 6px;font-weight:700">ضمیمه شماره (3) گزارش تحقیق</h3>')
    expect(html).toContain('<h3 style="text-align:right;font-size:14px;color:#0f172a;margin:12px 0 6px;font-weight:700">ضمیمه شماره (4) فورم تأییدی از تکمیل پروژه تحقیقی تیزس/ دیزیرتیشن</h3>')
    expect(html).toContain('<p style="text-align:right;font-size:12px;color:#475569;margin:0 0 18px;line-height:1.6">تهیه و ترتیب محتوا')
  })

  it('keeps the supervisor letter text in one connected paragraph', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM },
      t,
      'rtl',
    )

    // The sentence starting with براساس must not start a new paragraph/line
    // after «تحت عنوان (…)» — the two halves stay connected.
    expect(html).toContain('براساس منابع علمی و معتبر تحت رهنمایی بنده')
    expect(html).not.toMatch(/<\/p>\s*<p[^>]*>براساس/)
  })

  it.each([
    // [active calendar, expected suffix on the closing date line]
    ['shamsi', 'هـ. ش'],
    ['qamari', 'هـ. ق'],
    ['gregorian', '2026/06/15 م'],
  ])('labels the closing registration date with the %s suffix', (calendar, expected) => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM, defense_date: '2026-06-15' },
      t,
      'rtl',
      undefined,
      calendar,
    )

    expect(html).toMatch(new RegExp(`<p[^>]*>تاریخ و شماره ثبت پروژه تیزس\\/ دیزیرتیشن.*${expected}<\\/p>`))
  })

  it('defaults the closing registration date suffix to Solar Hijri', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM, defense_date: '2026-06-15' },
      t,
      'rtl',
    )

    expect(html).toMatch(/<p[^>]*>تاریخ و شماره ثبت پروژه تیزس\/ دیزیرتیشن.*هـ\. ش<\/p>/)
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
