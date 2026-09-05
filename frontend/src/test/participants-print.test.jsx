import { describe, expect, test } from 'vitest'
import { buildParticipantsFormHtml } from '../utils/participantsFormPrint'

const table = {
  participant_table_id: 1,
  student_program: {
    student: { name: 'احمد رشاد', last_name: 'وردک', registration_number: 'STU-1' },
    degree: { level: 'masters' },
    suggested_topic: { topic_name: 'نقش تعلیم و تربیه در توسعه جامعه' },
    department: {
      department_name: 'دیپارتمنت فقه و قانون',
      faculty: { faculty_name: 'پوهنحی علوم اسلامی', university: { university_name: 'پوهنتون تعلیم و تربیه کابل' } },
    },
  },
  participants: [
    { name: 'کریم الله', last_name: 'احمدی', job: 'استاد', workplace: 'پوهنتون کابل' },
    { name: 'سمیع الله', last_name: '', job: '', workplace: '' },
    { name: 'فاطمه', last_name: 'حسینی', job: 'ملازم', workplace: 'وزارت معارف' },
  ],
}

describe('buildParticipantsFormHtml (جدول شهرت اشتراک‌کننده‌گان)', () => {
  const html = buildParticipantsFormHtml(table, () => '', 'rtl', (d) => `۱۲ اسد ۱۴۰۵`)

  test('produces a complete A4 sheet', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('@page { size: A4 portrait;')
    expect(html).toContain('<html dir="rtl">')
  })

  test('places the template logos in the header', () => {
    expect(html).toContain('participants_form_logo_right.png')
    expect(html).toContain('participants_form_logo_left.png')
  })

  test('fills title blanks with student full name (name + last name) and thesis topic', () => {
    expect(html).toContain('نقش تعلیم و تربیه در توسعه جامعه')
    expect(html).toContain('احمد رشاد وردک')
  })

  test('replaces template placeholders with live organisation names', () => {
    expect(html).toContain('دیپارتمنت فقه و قانون')
    expect(html).toContain('پوهنتون تعلیم و تربیه کابل')
    expect(html).toContain('پوهنحی علوم اسلامی')
    expect(html).not.toContain('(اسم دیپارتمنت)')
  })

  test('renders participant rows dynamically with numbering', () => {
    expect(html).toContain('کریم الله احمدی')
    expect(html).toContain('سمیع الله')
    expect(html).toContain('فاطمه حسینی')
    expect(html).toContain('استاد')
    expect(html).toContain('پوهنتون کابل')
    // First three rows numbered 1..3
    expect(html).toContain('<td class="num">1</td>')
    expect(html).toContain('<td class="num">2</td>')
    expect(html).toContain('<td class="num">3</td>')
  })

  test('prints the column header once, not on every page', () => {
    // The header row lives in the table body (not <thead>) so browsers
    // don't repeat it on continuation pages.
    expect(html.match(/<tr class="hdr">/g)).toHaveLength(1)
    expect(html).not.toContain('<thead>')
  })

  test('pads blank rows up to the template minimum of 25', () => {
    expect(html).toContain('<td class="num">25</td>')
    // Three participants + 22 blank rows = 25 numbered rows
    expect(html.match(/<td class="num">\d+<\/td>/g)).toHaveLength(25)
  })

  test('grows beyond 25 rows when there are more participants', () => {
    const many = {
      ...table,
      participants: Array.from({ length: 30 }, (_, i) => ({ name: `مهمان ${i + 1}` })),
    }
    const h = buildParticipantsFormHtml(many, () => '', 'rtl')
    expect(h).toContain('<td class="num">30</td>')
    expect(h.match(/<td class="num">\d+<\/td>/g)).toHaveLength(30)
  })

  test('fills the مورخ line with today’s date', () => {
    expect(html).toContain('مورخ: ۱۲ اسد ۱۴۰۵')
  })

  test('handles a record with no data gracefully', () => {
    const empty = buildParticipantsFormHtml({}, () => '', 'rtl')
    expect(empty).toContain('جدول شهرت')
    expect(empty).toContain('امضأ')
    expect(empty).toContain('<td class="num">25</td>')
  })
})