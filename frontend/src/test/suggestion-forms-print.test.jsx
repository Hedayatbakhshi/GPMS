import { describe, expect, test } from 'vitest'
import { buildSuggestionFormPdfHtml } from '../utils/suggestionFormPrint'

const form = {
  suggestion_form_id: 1,
  student_program: {
    student: { name: 'احمد رشاد', father_name: 'محمد عارف', gender: 'ذکور' },
    department: { department_name: 'دیپارتمنت کمپیوتر ساینس' },
    degree: { degree_name: 'ماستری' },
    class: { class_name: 'اول' },
    semester: { semester_number: 1 },
  },
  topics: [
    { suggested_topic_id: 1, topic_name: 'نقش هوش مصنوعی در آموزش' },
    { suggested_topic_id: 2, topic_name: 'تأثیر شبکه های اجتماعی' },
  ],
  suggested_supervisors: [{ supervisor_teacher_id: 10 }],
}

describe('buildSuggestionFormPdfHtml (فورم پیشنهاد عنوان تیزس)', () => {
  const html = buildSuggestionFormPdfHtml(form, new Map([[10, 'پوهندوی رحمت الله']]))

  test('produces a complete A4 sheet', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('@page { size: A4 portrait;')
    expect(html).toContain('<html dir="rtl">')
  })

  test('fills the رشته cell with the department name from the student program', () => {
    expect(html).toContain('دیپارتمنت کمپیوتر ساینس')
    // The degree name must not be used for رشته anymore
    expect(html).not.toContain('ماستری')
  })

  test('fills student, father, class and semester cells', () => {
    expect(html).toContain('احمد رشاد')
    expect(html).toContain('محمد عارف')
    expect(html).toContain('ذکور')
    expect(html).toContain('اول')
    expect(html).toContain('سمستر')
  })

  test('renders thesis titles and resolved supervisor names', () => {
    expect(html).toContain('نقش هوش مصنوعی در آموزش')
    expect(html).toContain('تأثیر شبکه های اجتماعی')
    expect(html).toContain('پوهندوی رحمت الله')
  })

  test('handles a record with no data gracefully', () => {
    const empty = buildSuggestionFormPdfHtml({}, new Map())
    expect(empty).toContain('فورم پیشنهاد عنوان تیزس')
    expect(empty).toContain('&nbsp;')
  })
})
