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

const verifiedForm = {
  ...form,
  student_program: {
    ...form.student_program,
    committee_decision: {
      approved_topic_id: 1,
      approved_topic: { topic_name: 'نقش هوش مصنوعی در آموزش' },
      approved_supervisor: {
        supervisor_teacher: { name: 'رحمت الله', academic_rank: 'pohandoy' },
      },
      chairman_verification: 'VERIFIED',
    },
  },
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
    // No student to name → the title is just the form's own name.
    expect(empty).toContain('<title>فورم پیشنهاد عنوان تیزس و انتخاب استاد رهنما</title>')
  })

  test('names the saved PDF «ID Name YYYY-MM-DD - Form» through the document title', () => {
    const titled = buildSuggestionFormPdfHtml(
      {
        ...form,
        student_program: {
          ...form.student_program,
          student: { ...form.student_program.student, registration_number: 'STU-2026-0001' },
        },
      },
      new Map(),
    )
    const title = titled.match(/<title>([^<]*)<\/title>/)?.[1]
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    // The browser derives the «Save as PDF» file name from the <title>.
    expect(title).toBe(`STU-2026-0001 احمد رشاد ${date} - فورم پیشنهاد عنوان تیزس و انتخاب استاد رهنما`)
    expect(title).not.toMatch(/[\\/:*?"<>|]/)
  })

  test('shows تایید in the تعیین استاد رهنما ملاحظات cell when the chairman verified the decision', () => {
    const html = buildSuggestionFormPdfHtml(verifiedForm, new Map([[10, 'پوهندوی رحمت الله']]))
    expect(html).toContain('تعیین استاد رهنما')
    expect(html).toMatch(/تعیین استاد رهنما<\/td>\s*<td>پوهندوی رحمت الله<\/td>\s*<td>تأیید<\/td>/)
  })

  test('shows رد in the تعیین استاد رهنما ملاحظات cell when the chairman did not verify', () => {
    const rejected = buildSuggestionFormPdfHtml(
      {
        ...verifiedForm,
        student_program: {
          ...verifiedForm.student_program,
          committee_decision: {
            ...verifiedForm.student_program.committee_decision,
            chairman_verification: 'NOT_VERIFIED',
          },
        },
      },
      new Map([[10, 'پوهندوی رحمت الله']]),
    )
    expect(rejected).toMatch(/تعیین استاد رهنما<\/td>\s*<td>پوهندوی رحمت الله<\/td>\s*<td>رد<\/td>/)
  })

  test('leaves the تعیین استاد رهنما ملاحظات cell empty when no supervisor is determined', () => {
    const noSupervisor = buildSuggestionFormPdfHtml(form, new Map([[10, 'پوهندوی رحمت الله']]))
    expect(noSupervisor).toMatch(/تعیین استاد رهنما<\/td>\s*<td>&nbsp;<\/td>\s*<td>&nbsp;<\/td>/)
  })
})
