import { describe, expect, it } from 'vitest'
import { translations } from '../i18n/translations'
import { buildChecklistTemplateHtml, buildDefenseFormHtml, buildProgressReportFormHtml, buildVerificationFormHtml, dariNumberWords } from '../utils/officialForms'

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
  it('embeds the print webfont so PDFs do not depend on installed OS fonts', () => {
    const html = buildDefenseFormHtml(
      { student_program: SAMPLE_PROGRAM, scores: [], thesis_scores: [], referees: [] },
      t,
      'rtl',
    )
    expect(html).toContain('@font-face')
    expect(html).toContain("font-family: 'GPMS Print'")
    expect(html).toContain("'GPMS Print', 'Noto Sans Arabic'")
    expect(html).toMatch(/\/fonts\/noto-sans-arabic-arabic\.woff2/)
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

  it('titles each appendix table and nests its text in a div subfield', () => {
    const html = buildVerificationFormHtml(
      { student_program: SAMPLE_PROGRAM },
      t,
      'rtl',
    )

    // ضمیمه شماره (3)/(4) are the title rows (th) of their own tables and the
    // paragraph under each lives in a div inside the content cell (td).
    expect(html).toMatch(/<table class="appendix">\s*<tr><th>ضمیمه شماره \(3\) گزارش تحقیق<\/th><\/tr>/)
    expect(html).toMatch(/<table class="appendix">\s*<tr><th>ضمیمه شماره \(4\) فورم تأییدی از تکمیل پروژه تحقیقی تیزس\/ دیزیرتیشن<\/th><\/tr>/)
    expect(html).toMatch(/<td><div[^>]*text-align:right[^>]*>تهیه و ترتیب محتوا/)
    expect(html).toMatch(/<td><div[^>]*>محترم \( Ahmad Wardak \)/)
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

  it('titles the checklist as a table title row wrapping its content in a div', () => {
    const html = buildChecklistTemplateHtml({
      studentData: { name: 'احمد' },
      categories: [{ category_id: 1, category_name: 'بخش الف' }],
      questions: [{ question_id: 10, question_text: 'سوال اول', category: { category_id: 1 } }],
      answers: { 10: 'yes' },
    })

    // Appendix 7 title is the th of its own appendix table; the student info
    // and criteria table live inside the content cell's div.
    expect(html).toMatch(/<table class="appendix">\s*<tr><th>ضمیمه شماره \(7\): چک لیست تیزس\/دیزرتیشن ماستری و دکتورا<\/th><\/tr>/)
    expect(html).toMatch(/<tr><td>\s*<div>/)
    expect(html).toContain('اسم و تخلص محقق')
    expect(html).toContain('☑')
    // The old standalone heading and separate info block are gone.
    expect(html).not.toContain('<h2 class="doctitle">')
  })

  it('styles the progress report titles with a #EEF1F5 background', () => {
    const html = buildProgressReportFormHtml(
      { student_program: SAMPLE_PROGRAM },
      dariT,
      'rtl',
    )

    // Both appendix titles and the table header share the #EEF1F5 background.
    expect(html).toContain('ضمیمه شماره (1) پروپوزل تحقیق')
    expect(html).toContain('background:#EEF1F5;border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px')
    expect(html).not.toContain('background:#E5E7EB;border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px')
    // ضمیمه شماره (2) is a standalone heading like appendix 1, separate from
    // the table; the table keeps its گزارش دهی ماهوار title header row.
    const subtitleIdx = html.indexOf('ضمیمه شماره (2) گزارش دهی از پیشرفت کارهای تحقیقی روش تیزس ودیزتریشن به استاد رهنما')
    const tableStart = html.indexOf('<table class="info">')
    expect(subtitleIdx).toBeGreaterThan(-1)
    expect(subtitleIdx).toBeLessThan(tableStart)
    expect(html).toContain('گزارش دهی ماهوار از فعالیت‌های تحقیقی و نوشتن تیزس/دیزتریشن به استاد رهنما')
    expect(html).toMatch(/<table class="info progress-grid">\s*<colgroup>/)
    expect(html).toMatch(/<table class="info progress-grid">\s*<colgroup>[\s\S]*?<col style="width:18%">/)
  })
})
