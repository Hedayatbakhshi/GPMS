import { describe, expect, test } from 'vitest'
import { buildCommitmentFormHtml } from '../utils/commitmentFormPrint'

describe('commitment form print builder', () => {
  const form = {
    commitment_form_id: 1,
    father_name: 'عمر',
    job_title: 'مدیر',
    workplace: 'پوهنتون تعلیم و تربیه',
    ministry: 'تحصیلات عالی',
    verified: true,
    student_program: {
      student: { name: 'ابراهیم', registration_number: 'REG-1' },
      degree: { degree_name: "Master's", level: 'masters' },
      department: { faculty: { university_name: 'پوهنتون تعلیم و تربیه کابل' } },
    },
  }

  test('produces a complete A4 pledge document with filled blanks', () => {
    const html = buildCommitmentFormHtml(form, () => '', 'rtl')
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('تعهد نامه محصلان جدیدالشمول')
    expect(html).toContain('(ابراهیم)')
    expect(html).toContain('(عمر)')
    expect(html).toContain('(مدیر)')
    expect(html).toContain('(پوهنتون تعلیم و تربیه)')
    expect(html).toContain('(تحصیلات عالی)')
    expect(html).toContain('همه‌ی محصلان ملزم')
    expect(html).toContain('امضأ محصل و تاریخ')
    expect(html).toContain('یک کاپی اسناد دیپلوم')
    expect(html).toContain('@page { size: A4 portrait')
  })

  test('leaves blanks unfilled when the record has no snapshot values', () => {
    const html = buildCommitmentFormHtml({ student_program: { student: {} } }, () => '', 'rtl')
    expect(html).toContain('تعهد نامه محصلان جدیدالشمول')
    expect(html).toContain('امضأ محصل و تاریخ')
  })

  test('merges the ریاست and وزارت blanks into a single ریاست/وزارت blank', () => {
    const html = buildCommitmentFormHtml(
      { student_program: { student: { ministry: 'وزارت معارف' } } },
      () => '',
      'rtl',
    )
    expect(html).toContain('ریاست/وزارت (وزارت معارف)')
    expect(html).not.toContain('ریاست (وزارت معارف) وزارت (وزارت معارف)')
  })
})
