import { describe, expect, test } from 'vitest'
import { buildCommitmentFormHtml } from '../utils/commitmentFormPrint'

describe('commitment form print builder', () => {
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
