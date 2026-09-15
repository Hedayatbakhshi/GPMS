import { describe, it, expect } from 'vitest'
import { buildStudentInfoFormHtml } from '../utils/studentFormPrint'

const student = {
  registration_number: 'STU-2026-0001',
  name: 'احمد رشاد',
  father_name: 'محمد یوسف',
  grandfather_name: 'عبدالقدیر',
  last_name: 'وردک',
  name_english: 'Ahmad Rashad Wardak',
  email: 'a.wardak@example.com',
  contact_information: '0700123456',
  date_of_birth: '1999-04-10',
  birthplace_dari: 'کابل',
  birthplace_english: 'Kabul',
  province_dari: 'کابل',
  province_english: 'Kabul',
  permanent_province: 'میدان وردک',
  permanent_district: 'جلریز',
  permanent_village: 'مرکز',
  current_province: 'کابل',
  current_district: 'شهرنو',
  current_village: 'گذر سوم',
  tazkira_number: '123456789',
  tazkira_volume: '۱',
  tazkira_page: '۲',
  tazkira_registration_number: '1400-789',
  tazkira_electronic: 'AF-88-1234',
  bachelor_field: 'کمپیوتر ساینس',
  bachelor_institution: 'پوهنتون کابل',
  bachelor_graduation_year: 1402,
  admission_year: 1403,
  concours_score: '85.50',
  job_title: 'ملازم',
  workplace: 'ریاست منابع بشری',
  ministry: 'وزارت مخابرات',
  office_location: 'کابل',
  emergency_contact_name: 'سمیع الله',
  emergency_contact_relationship: 'برادر',
  emergency_contact_phone: '0777111222',
  emergency_contact_address: 'میدان وردک',
  photo_path: 'students/p1.jpg',
  student_programs: [
    {
      academic_status: 'active',
      // The PhD print slot reads phd_concours_id (masters reads concours_id —
      // see buildStudentInfoFormHtml's letterhead).
      phd_concours_id: 'CON-2026-0001',
      concours_id: 'CON-2026-0001',
      degree: { level: 'phd', degree_name: 'ریاضی تطبیقی' },
      department: {
        department_name: 'دیپارتمنت ریاضی',
        faculty: { faculty_name: 'پوهنځی علوم', university: { university_name: 'پوهنتون تعلیم و تربیه کابل' } },
      },
    },
  ],
}

describe('buildStudentInfoFormHtml (جدول شهرت)', () => {
  const html = buildStudentInfoFormHtml(student, () => '', 'rtl')

  it('emits the letterhead and title', () => {
    expect(html).toContain('وزارت تحصیلات عالی')
    expect(html).toContain('آمریت تحصیلات فوق\u200cلیسانس')
    expect(html).toContain('جدول شهرت')
    expect(html).toContain('@page { size: A4 portrait;')
    expect(html).not.toContain('امارت اسلامی افغانستان')
  })

  it("fills the title's parenthetical with the department from the program FK", () => {
    expect(html).toContain('برنامه دوکتورا ( دیپارتمنت ریاضی)')
    expect(html).not.toContain('برنامه دوکتورا ( ریاضی تطبیقی)')
  })

  it('shows ماستری in the title for masters students', () => {
    const masters = buildStudentInfoFormHtml(
      {
        ...student,
        student_programs: [
          { ...student.student_programs[0], degree: { level: 'masters', degree_name: 'ریاضی' } },
        ],
      },
      () => '',
      'rtl',
    )
    expect(masters).toContain('برنامه ماستری ( دیپارتمنت ریاضی)')
  })

  it('fills رشته دوکتورا with the department name only for PhD students', () => {
    expect(html).toContain('رشته دوکتورا')
    expect(html).toContain('رشته دوکتورا</td><td colspan="2" class="val" style="height:12.7mm"><span class="fval">دیپارتمنت ریاضی</span>')
  })

  it('leaves رشته دوکتورا empty for non-PhD students', () => {
    const masters = buildStudentInfoFormHtml(
      {
        ...student,
        student_programs: [
          { ...student.student_programs[0], degree: { level: 'masters', degree_name: 'ریاضی' } },
        ],
      },
      () => '',
      'rtl',
    )
    expect(masters).toContain('رشته دوکتورا')
    expect(masters).toContain('رشته دوکتورا</td><td colspan="2" class="val" style="height:12.7mm"><span class="fval">&nbsp;</span>')
  })

  it("never prints the template's hardcoded ریاضی تطبیقی when there is no program", () => {
    const noProgram = buildStudentInfoFormHtml(
      { ...student, student_programs: [] },
      () => '',
      'rtl',
    )
    expect(noProgram).toContain('برنامه دوکتورا ( )')
    expect(noProgram).not.toContain('برنامه دوکتورا ( ریاضی تطبیقی)')
    expect(noProgram).not.toContain('ریاضی تطبیقی')
    // The registration number is a separate identifier — it must never be
    // substituted into the concours slot.
    expect(noProgram).not.toContain('STU-2026-0001')
  })

  it("prints the program's concours ID in the letterhead's ID کانکور slot", () => {
    expect(html).toContain('شماره ID کانکور دوکتورا : (CON-2026-0001)')
    // The registration number is a separate identifier — it must never be
    // substituted into the concours slot.
    expect(html).not.toContain('شماره ID کانکور دوکتورا : (STU-2026-0001)')
  })

  it('drops the تعهد‌نامه section but keeps the note under the جدول', () => {
    expect(html).toContain('یاداشت: معلومات خویش را مطابق اسناد رسمی')
    expect(html).not.toContain('تعهد نامه محصلان')
    expect(html).not.toContain('در پایان!')
    expect(html).not.toContain('امضأ محصل و تاریخ')
    expect(html).not.toContain('یک کاپی اسناد دیپلوم')
  })

  it('keeps the template grid labels verbatim', () => {
    for (const label of ['نمبر حاضری', 'شهرت به دری', 'شهرت به انگلیسی', 'ایمل ادرس', 'تذکره', 'سکونت اصلی', 'وظیفه اقارب']) {
      expect(html).toContain(label)
    }
  })

  it('fills the existing student fields into the grid', () => {
    for (const value of ['احمد رشاد', 'محمد یوسف', 'Ahmad Rashad Wardak', 'a.wardak@example.com', '0700123456', 'کابل', 'میدان وردک', 'جلریز', 'شهرنو', '85.50', 'دیپارتمنت ریاضی', '0777111222', 'سمیع الله']) {
      expect(html, `expected ${value}`).toContain(value)
    }
  })

  it('prints the paper-tazkira شماره ثبت from tazkira_registration_number', () => {
    expect(html).toContain('1400-789')
    // The electronic tazkira number has its own sub-row under تذکره.
    expect(html).toContain('تذکره الکترونیکی')
    expect(html).toContain('AF-88-1234')
  })

  it('splits the birth date into شمسی and میلادی cells', () => {
    // 1999-04-10 ≈ 1378/01/21 شمسی
    expect(html).toContain('1378')
    expect(html).toContain('01')
    expect(html).toContain('21')
    expect(html).toContain('1999')
    expect(html).toContain('04')
    expect(html).toContain('10')
  })

  it('prints the student photo when one exists', () => {
    expect(html).toContain('/storage/students/p1.jpg')
  })

  it('shows the signature phrase with a horizontal signing rectangle', () => {
    expect(html).toContain('امضأ محصل حتمی است')
    expect(html).toMatch(/class="sig-box"/)
  })

  it('leaves no unfilled tokens behind', () => {
    expect(html).not.toMatch(/%%[A-Z_]+%%/)
  })

  it('handles a record with no data gracefully', () => {
    const empty = buildStudentInfoFormHtml({}, () => '', 'rtl')
    expect(empty).toContain('وزارت تحصیلات عالی')
    expect(empty).toContain('<table class="sf-grid">')
    expect(empty).not.toContain('امارت اسلامی افغانستان')
    expect(empty).not.toMatch(/%%[A-Z_]+%%/)
  })
})
