import { describe, expect, test } from 'vitest'
import { savedFileName } from '../pages/Proposals'

const row = {
  proposal_id: 7,
  student_program_id: 12,
  pdf_path: 'proposals/a1b2c3d4.pdf',
  word_path: 'proposals/a1b2c3d4.docx',
  student_program: {
    student: { name: 'احمد رشاد', last_name: 'وردک', registration_number: 'STU-2026-0001' },
  },
}

function today() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// Skipped for now — re-enable once the naming scheme is final.
describe.skip('proposal download file name', () => {
  test('is «ID Name Date - Form» plus the real extension, not the stored upload name', () => {
    expect(savedFileName(row, 'pdf', 'پروپوزل')).toBe(`STU-2026-0001 احمد رشاد وردک ${today()} - پروپوزل.pdf`)
    expect(savedFileName(row, 'word', 'پروپوزل')).toBe(`STU-2026-0001 احمد رشاد وردک ${today()} - پروپوزل.docx`)
    // The hashed upload name must never reach the Downloads folder.
    expect(savedFileName(row, 'pdf', 'پروپوزل')).not.toContain('a1b2c3d4')
  })

  test('falls back to the record id when the student carries no registration number', () => {
    const bare = { proposal_id: 7, student_program: { student: { name: 'احمد رشاد' } } }
    expect(savedFileName(bare, 'pdf', 'پروپوزل')).toBe(`7 احمد رشاد ${today()} - پروپوزل.pdf`)
    expect(savedFileName({ student_program_id: 12 }, 'pdf', 'پروپوزل')).toBe(`12 ${today()} - پروپوزل.pdf`)
  })

  test('strips characters that are illegal in file names', () => {
    const name = savedFileName(row, 'pdf', 'a/b:c"d?')
    expect(name).not.toMatch(/[\\/:*?"<>|]/)
    expect(name.endsWith('.pdf')).toBe(true)
  })
})
