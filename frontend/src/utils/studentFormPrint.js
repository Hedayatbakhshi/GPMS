/**
 * Printable official «جدول شهرت جدیدالشمولان» (student information form).
 *
 * The layout is a faithful HTML reproduction of the institution's Word
 * template (frontend/public/Students.docx — see utils/studentFormGrid.js,
 * AUTO-GENERATED from that file). This module only:
 *   - draws the letterhead + title exactly like the paper,
 *   - fills the grid cells from the EXISTING Student record (plus the
 *     student's current StudentProgram where available),
 *   - prints the تعهد‌نامه section verbatim below the table.
 *
 * It creates no new fields: any cell without a stored value stays blank.
 */

import { STUDENT_FORM_TABLE, STUDENT_FORM_PARAGRAPHS } from './studentFormGrid'
import { parseGregorian, toCalendarParts } from './calendars'
import { buildPdfFileTitle } from './pdfFileTitle'
import { printDigitsFontCss, printFontCss, PRINT_FONT_STACK_OFFICIAL_WESTERN_DIGITS } from './printFonts'
import { toWesternDigits } from './validation'

function esc(value) {
  return toWesternDigits(String(value ?? ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** Absolute URL for a public asset (the print window is about:blank). */
function assetUrl(name) {
  const base = typeof window !== 'undefined' && window.location ? window.location.origin : ''
  return `${base}/${name}`
}

/**
 * Suggested PDF file name — see utils/pdfFileTitle.js. The browser takes it
 * from the print window's <title>, so «Print → Save as PDF» offers
 * «<ID> <Name> <YYYY-MM-DD> - <Form title>.pdf».
 */
function pdfFileTitle(s) {
  return buildPdfFileTitle({
    // The student's ID: the registrar's شماره ثبت when one exists,
    // otherwise the record's primary key.
    id: s.registration_number || s.student_id || '',
    name: [s.name || s.name_dari, s.last_name].filter(Boolean).join(' ').trim(),
    formTitle: 'فورم شهرت محصل',
  })
}

/**
 * student: payload from GET /students/{id} — attributes plus student_programs
 * eager-loaded with department.faculty.university / degree /
 * supervisorTeacher / suggestedTopic.
 */
export function buildStudentInfoFormHtml(student, _t, langDir) {
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  const s = student ?? {}
  const programs = Array.isArray(s.student_programs) ? s.student_programs : []
  const sp = programs.find((p) => p.academic_status === 'active') ?? programs[0] ?? {}
  const degree = sp.degree ?? null
  const levelWord =
    degree?.level === 'phd' ? 'دوکتورا' : degree?.level === 'masters' ? 'ماستری' : 'دوکتورا'
  // The title's parenthetical is the student's DEPARTMENT (via the
  // students-program FK); the «رشته دوکتورا» grid cell also shows the
  // department name, but only when the degree level is PhD.
  const departmentName = sp.department?.department_name ?? ''
  const universityRaw = sp.department?.faculty?.university?.university_name ?? ''
  // The stored university name usually reads «تعلیم و تربیه کابل» — always
  // display it with the «پوهنتون» prefix (no double prefix if already present).
  const university = universityRaw && !universityRaw.includes('پوهنتون')
    ? `پوهنتون ${universityRaw}`
    : universityRaw
  const tpl = STUDENT_FORM_PARAGRAPHS[0] // title paragraph (template literal)

  // ---- date of birth → Solar & Gregorian parts ----
  let shamsi = { year: '', month: '', day: '' }
  let greg = { year: '', month: '', day: '' }
  const dob = s.date_of_birth ? String(s.date_of_birth).slice(0, 10) : ''
  const g0 = dob ? parseGregorian(dob) : null
  if (g0) {
    const p = toCalendarParts(g0, 'shamsi')
    shamsi = { year: String(p.year), month: pad2(p.month), day: pad2(p.day) }
    // DB dates are stored Gregorian — take the parts straight from the ISO value.
    greg = { year: String(g0.year), month: pad2(g0.month), day: pad2(g0.day) }
  }
  const today = parseGregorian(new Date())
  const thisYear = today ? String(toCalendarParts(today, 'shamsi').year) : ''

  const para = (...parts) => parts.filter((x) => x).join('\n')

  const values = {
    NAME: s.name || s.name_dari,
    SURNAME: s.last_name,
    FATHER: s.father_name,
    GRANDFATHER: s.grandfather_name,
    NAME_EN: s.name_english || s.name_dari || '',
    SURNAME_EN: s.last_name_english,
    FATHER_EN: s.father_name_english,
    GRANDFATHER_EN: s.grandfather_name_english,
    EMAIL: s.email,
    WHATSAPP: s.contact_information,
    PROVINCE_DARI: s.province_dari || s.province_english || '',
    PROVINCE_ENGLISH: s.province_english || s.province_dari || '',
    DEGREE_FIELD: degree?.level === 'phd' ? departmentName : '',
    BIRTHPLACE_DARI: s.birthplace_dari || s.birthplace || '',
    BIRTHPLACE_ENGLISH: s.birthplace_english || '',
    ADMISSION_YEAR: s.admission_year,
    CONCOURS: s.concours_score,
    BIRTH_S_YEAR: shamsi.year,
    BIRTH_S_MONTH: shamsi.month,
    BIRTH_S_DAY: shamsi.day,
    BIRTH_G_YEAR: greg.year,
    BIRTH_G_MONTH: greg.month,
    BIRTH_G_DAY: greg.day,
    TAZKIRA_SERIAL: s.tazkira_number,
    TAZKIRA_VOL: s.tazkira_volume,
    TAZKIRA_PAGE: s.tazkira_page,
    TAZKIRA_NO: s.tazkira_registration_number,
    TAZKIRA_ELECTRONIC: s.tazkira_electronic,
    BACHELOR_INFO: para(
      s.bachelor_field,
      s.bachelor_institution,
      s.bachelor_graduation_year ? `سال فراغت: ${s.bachelor_graduation_year}` : '',
    ),
    MASTER_INFO: para(
      s.master_field,
      s.master_institution,
      s.master_graduation_year ? `سال فراغت: ${s.master_graduation_year}` : '',
    ),
    PERM_PROV: s.permanent_province,
    PERM_DIST: s.permanent_district,
    PERM_VILLAGE: s.permanent_village,
    CURR_PROV: s.current_province,
    CURR_DIST: s.current_district,
    CURR_VILLAGE: s.current_village,
    JOB_TITLE: s.job_title,
    WORKPLACE: s.workplace,
    MINISTRY: s.ministry,
    EMERG_NAME: s.emergency_contact_name,
    EMERG_JOB: s.emergency_contact_relationship,
    EMERG_OFFICE: s.emergency_contact_address,
    EMERG_PHONE: s.emergency_contact_phone,
  }

  let grid = STUDENT_FORM_TABLE
  // Remove the static «عکس» header — the photo cell shows either the photo
  // (scaled to fit the designated area) or the «محل عکس» placeholder when
  // the student has no uploaded photo, decided below.
  grid = grid.replace(/<div class="ph-label">[^<]*<\/div>/, '')
  grid = grid.replace(/%%PHOTO%%/g, () => {
    if (!s.photo_path) {
      return '<div class="ph-empty">محل عکس</div>'
    }
    // Absolute URL: the form opens in its own tab (about:blank), so a
    // relative "/storage/..." path would not resolve in some browsers.
    const base = typeof window !== 'undefined' && window.location ? window.location.origin : ''
    return `<img class="sf-photo" src="${esc(`${base}/storage/${String(s.photo_path).replace(/^\/+/, '')}`)}" alt="" />`
  })
  grid = grid.replace(/%%([A-Z_]+)%%/g, (_, key) => {
    const v = values[key]
    return v === undefined || v === null || v === '' ? '&nbsp;' : esc(v).replace(/\n/g, '<br/>')
  })

  // ---- title line: template text, adapted only where live data exists ----
  let title = tpl
  if (degree) title = title.replace('دوکتورا', levelWord)
  // The parenthetical is the student's DEPARTMENT (students-program FK). The
  // template's hardcoded «ریاضی تطبیقی» must never print for another
  // student — the slot stays blank when there is no program/department.
  const deptSlot = departmentName ? `( ${departmentName})` : '( )'
  title = title.replace('( ریاضی تطبیقی)', deptSlot)
  if (university) title = title.replace('پوهنتون تعلیم و تربیه کابل', university)
  if (thisYear) title = title.replace(/(\d{4})$/, thisYear)

// ---- letterhead (امارت اسلامی افغانستان header, as the template reads now) ----
  const kancoorLine = degree?.level === 'masters' ? 'ماستری' : 'دوکتورا'
  // The «شماره ID کانکور» slot prints the program's registrar-entered
  // concours ID — Master's uses concours_id, PhD uses phd_concours_id.
  const rawId = degree?.level === 'phd' ? sp.phd_concours_id : sp.concours_id
  const idValue = rawId ? esc(rawId) : '&nbsp;'.repeat(10)
  // KEU logo sits on the physical top-left, MOHE logo on the physical top-right.
  // The flex wrapper forces direction:ltr so the order is fixed in every
  // language; the center column keeps its own rtl to render the Dari text.
  const letterhead = `
    <div class="lh">
      <div class="lh-top">
        <div class="lh-brand lh-brand-left"><img src="${esc(assetUrl('KEU_LOGO.jpeg'))}" alt="" /></div>
        <div class="lh-center">
          <div class="lh-line lh-2">وزارت تحصیلات عالی</div>
          <div class="lh-line lh-3">${university ? esc(university) : 'پوهنتون تعلیم و تربیه کابل'}</div>
          <div class="lh-line lh-4">معاونیت امور علمی</div>
          <div class="lh-line lh-5">آمریت تحصیلات فوق لیسانس</div>
        </div>
        <div class="lh-brand lh-brand-right"><img src="${esc(assetUrl('MOHE_LOGO.png'))}" alt="" /></div>
      </div>
      <div class="lh-row">
        <span class="lh-id">شماره ID کانکور ${kancoorLine} : (${idValue})</span>
      </div>
    </div>`

  // Note under the جدول only — the تعهد‌نامه block has been dropped from the print.
  const note1 = STUDENT_FORM_PARAGRAPHS[1]
  const sigPhrase = 'امضأ محصل حتمی است'
  const sigIdx = note1.indexOf(sigPhrase)
  const noteText = sigIdx >= 0 ? note1.slice(0, sigIdx).trim() : note1.trim()

  const body = `
    <div class="doc">
      ${letterhead}
      <div class="doc-title">${esc(title)}</div>
      ${grid}
      <p class="doc-note">${esc(noteText)}</p>
      <div class="sig-row">
        <span class="sig-label">${sigPhrase} :</span>
        <span class="sig-box"></span>
      </div>
    </div>`

  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>${esc(pdfFileTitle(s))}</title>
<style>${printFontCss()}${printDigitsFontCss()}
  @page { size: A4 portrait; margin: 12mm 22mm 8mm 22mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #dfe3e8; color: #000;
         font-family: ${PRINT_FONT_STACK_OFFICIAL_WESTERN_DIGITS}; }
  .doc { width: 210mm; min-height: 297mm; margin: 8mm auto; background: #fff;
         padding: 12mm 22mm 8mm; box-shadow: 0 0 6mm rgba(15, 23, 42, 0.25); }
  /* The padding above mirrors the @page margins 1:1 so the on-screen tab
     looks exactly like the printed A4 sheet. */

  /* ---- letterhead ---- */
  .lh { margin-bottom: 1.5mm; }
  /* Fixed ltr row keeps KEU physically left and MOHE physically right in
     every language. */
  .lh-top { display: flex; align-items: center; justify-content: space-between; direction: ltr; }
  .lh-brand { width: 20%; flex: none; text-align: center; }
  /* Compact emblems (≤20mm) — they sit inside the letterhead's own vertical
     band, so the table never gets pushed onto a second printed page. */
  .lh-brand img { height: 20mm; width: auto; max-width: 100%; }
  .lh-center { flex: 1; text-align: center; direction: rtl; padding: 0 2mm; }
  .lh-line { line-height: 1.25; }
  .lh-2 { font-size: 10.5pt; font-weight: 700; }
  .lh-3 { font-size: 10.5pt; }
  .lh-4 { font-size: 10pt; }
  .lh-5 { font-size: 10pt; }
  .lh-row { margin-top: 0.6mm; font-size: 9.5pt; }

  .doc-title { text-align: center; font-size: 10.5pt; font-weight: 700; margin: 1.5mm 0 1.5mm; line-height: 1.4; }

  /* ---- grid (structure mirrors the Word template) ---- */
  table.sf-grid { width: 100%; border-collapse: collapse; table-layout: fixed;
                  border: 1.2pt solid #000; }
  table.sf-grid td { border: 0.75pt solid #000; padding: 0.6mm 0.4mm; vertical-align: middle;
                     text-align: center; font-size: 9.5pt; overflow: hidden; }
  table.sf-grid td.lab { font-weight: 700; font-size: 9pt; }
  table.sf-grid td.val { }
  table.sf-grid td .fval { display: inline-block; max-width: 100%; }
  table.sf-grid td.pad, table.sf-grid td.empty { }
  table.sf-grid td.photo { padding: 0.6mm; }
  .ph-slot { height: 33mm; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  /* Fixed box = the photo cell itself: every photo prints at exactly the
     same scale, whatever the source resolution (a 7680×4320 image is
     scaled down, a tiny thumbnail scaled up — always filling the slot). */
  .sf-photo { width: 100%; height: 100%; object-fit: cover; }
  .ph-empty { font-weight: 700; font-size: 11pt; color: #000; font-family: ${PRINT_FONT_STACK_OFFICIAL_WESTERN_DIGITS}; }

  /* ---- note + signature strip under the table ---- */
  .doc-note { font-size: 10pt; margin: 1.5mm 0 0; line-height: 1.5; }
  .sig-row { display: flex; align-items: center; gap: 3mm; margin-top: 1.5mm; }
  .sig-label { font-size: 10.5pt; font-weight: 700; white-space: nowrap; }
  .sig-box { width: 50mm; height: 14mm; border: 1.2pt solid #000; flex: none; }

  @media print {
    body { background: #fff; }
    .doc { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
  }
</style></head><body>
${body}
</body></html>`
}
