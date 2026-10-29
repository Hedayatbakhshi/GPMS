/**
 * Printable official «جدول شهرت اشتراک‌کننده‌گان دفاع تیزس ماستری» form.
 *
 * A faithful HTML reproduction of the institution's Word template
 * (frontend/public/لیست اشتراک کننده گان در ماستری.docx.docx):
 *   - A4 portrait, RTL, the template's own two header logos in their exact
 *     positions (top-right = participants_form_logo_right.png, top-left =
 *     participants_form_logo_left.png — bytes extracted from the docx),
 *   - live university / faculty / department names where the template has
 *     placeholders («(اسم دیپارتمنت)», etc.),
 *   - the thesis topic and student name filled into the title blanks,
 *   - a dynamic table: participants from the backend fill rows 1..N —
 *     the numbering matches the real participant count, no blank padding.
 *     The page blocks printing entirely when no participant exists yet.
 *
 * data: payload from GET /participant-tables/{id} (show) — includes
 * studentProgram.student / suggestedTopic / department.faculty.university
 * and the participants list.
 */

import { PRINT_FONT_STACK_OFFICIAL, printFontCss } from './printFonts'

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Fallback raw formatter (used when no calendar-aware formatter is passed).
function rawDate(value) {
  return value ? String(value).slice(0, 10) : ''
}

/** Unnumbered blank row — keeps the sheet printable when no participant exists yet. */
const EMPTY_ROW =
  '<tr><td class="num"></td><td class="name"></td><td></td><td></td><td class="sig"></td></tr>'

/** Absolute URL for a public asset (the print window is about:blank). */
function assetUrl(name) {
  const base = typeof window !== 'undefined' && window.location ? window.location.origin : ''
  return `${base}/${name}`
}

const DEGREE_WORD = { masters: 'ماستری', phd: 'دکتورا' }

// Verbatim template title wording (spelling kept from the docx, including
// its «اشتراک کننده گاه» quirk); dynamic values replace the blanks.
const TITLE =
  'جدول شهرت اشتراک کننده گاه دفاع تیزس ماستری تحت عنوان (                                       ) محترم (  ) برنامه ماستری اسم دیپارتمنت پوهنځی علوم اسلامی پوهنتون تعلیم و تربیه کابل'

export function buildParticipantsFormHtml(data, _t, langDir, fmtDate = rawDate) {
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  const table = data ?? {}
  const sp = table.student_program ?? {}
  const student = sp.student ?? {}
  const department = sp.department ?? {}
  const faculty = department.faculty ?? {}
  const university = faculty.university ?? {}

  // Live names; fall back to the template's own text when missing.
  const universityName = university.university_name || 'پوهنتون تعلیم و تربیه کابل'
  const facultyName = faculty.faculty_name || 'پوهنځی علوم اسلامی'
  const departmentName = department.department_name || ''
  const degreeWord = DEGREE_WORD[sp.degree?.level] || 'ماستری'
  const topic = sp.suggested_topic?.topic_name ?? ''
  // «محترم ( نام + تخلص )» — first name (Dari fallback) plus last name.
  const studentName = [student.name || student.name_dari, student.last_name].filter(Boolean).join(' ')

  // ---- title paragraph (template wording, blanks filled from data) ----
  let title = TITLE
  if (topic) title = title.replace('(                                       )', `(${esc(topic)})`)
  if (studentName) title = title.replace('(  )', `(${esc(studentName)})`)
  if (degreeWord !== 'ماستری') title = title.replace('برنامه ماستری', `برنامه ${degreeWord}`)
  if (departmentName) title = title.replace('اسم دیپارتمنت', esc(departmentName))
  if (faculty.faculty_name) title = title.replace('پوهنځی علوم اسلامی', esc(facultyName))
  if (university.university_name) title = title.replace('پوهنتون تعلیم و تربیه کابل', esc(universityName))

  // ---- «مورخ:» line with today's date in the reader's calendar ----
  const morakh = fmtDate(new Date())
  const dateLine = `مورخ: ${morakh}`

  // ---- dynamic table rows: one numbered row per participant ----
  // The count matches the participants registered in the system — no blank
  // padding — so the printed numbers are exactly 1..N of real people.
  const participants = Array.isArray(table.participants) ? table.participants : []
  const rows = []
  for (let i = 0; i < participants.length; i += 1) {
    const p = participants[i] ?? {}
    const fullName = [p.name, p.last_name].filter(Boolean).join(' ')
    rows.push(
      `<tr>` +
        `<td class="num">${i + 1}</td>` +
        `<td class="name">${esc(fullName)}</td>` +
        `<td>${esc(p.job ?? '')}</td>` +
        `<td>${esc(p.workplace ?? '')}</td>` +
        `<td class="sig"></td>` +
        `</tr>`,
    )
  }
  if (participants.length === 0) rows.push(EMPTY_ROW)

  const body = `
    <div class="doc">
      <table class="head">
        <tr>
          <td class="logo"><img src="${esc(assetUrl('participants_form_logo_right.png'))}" alt="" /></td>
          <td></td>
          <td class="logo"><img src="${esc(assetUrl('participants_form_logo_left.png'))}" alt="" /></td>
        </tr>
      </table>

      <div class="org-line">${esc(universityName)}</div>
      <div class="org-line">${esc(facultyName)}</div>
      <div class="dept-line">برنامه ${esc(degreeWord)} ${departmentName ? esc(departmentName) : 'اسم دیپارتمنت'}</div>

      <div class="doc-title">${title}</div>
      <div class="date-line">${esc(dateLine)}</div>

      <table class="rows">
        <!-- Header row lives in the body on purpose: a table-header element
             would be repeated by browsers on every printed page. It must
             appear once at the top, with continuation pages rows only. -->
        <tbody>
          <tr class="hdr">
            <td class="num">شماره</td>
            <td class="name">نام و تخلص</td>
            <td>وظیفه</td>
            <td>محل وظیفه</td>
            <td class="sig">امضأ</td>
          </tr>
          ${rows.join('')}
        </tbody>
      </table>
    </div>
  `

  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>جدول شهرت اشتراک‌کننده‌گان دفاع تیزس ماستری</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 10mm 12mm 8mm 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #eef1f5; color: #000;
         font-family: ${PRINT_FONT_STACK_OFFICIAL}; }
  .doc { width: 210mm; min-height: 297mm; margin: 8mm auto; background: #fff;
         padding: 4mm 12mm 8mm; box-shadow: 0 0 6mm rgba(15, 23, 42, 0.25); }

  /* ---- header logos (docx positions: right + left, centre empty) ---- */
  table.head { width: 100%; border-collapse: collapse; }
  table.head td { vertical-align: middle; }
  table.head td.logo { text-align: center; }
  table.head td:first-child { width: 23%; }
  table.head td:nth-child(2) { width: 54%; }
  table.head td:last-child { width: 23%; }
  table.head img { height: 30mm; width: auto; }

  /* ---- organisation lines (docx: bold, centred) ---- */
  .org-line { text-align: center; font-size: 16pt; font-weight: 700; line-height: 1.35; margin-top: 1mm; }
  .dept-line { text-align: center; font-size: 16pt; font-weight: 700; line-height: 1.35; margin-top: 0.5mm; }

  .doc-title { font-size: 12.5pt; line-height: 1.8; text-align: right; margin: 2.5mm 0 1.5mm; }
  .date-line { font-size: 12.5pt; text-align: right; margin-bottom: 1.5mm; }

  /* ---- participants table ---- */
  table.rows { width: 100%; border-collapse: collapse; table-layout: fixed; }
  table.rows td { border: 0.75pt solid #000; }
  table.rows td.hdr { font-weight: 700; font-size: 12pt; padding: 1.2mm 1mm; text-align: center; }
  table.rows td { font-size: 12pt; padding: 2.2mm 1mm; text-align: center; vertical-align: middle; }
  /* Keep each row intact if the table breaks across pages — no orphan rows. */
  table.rows tr { break-inside: avoid; }
  table.rows td.name { text-align: right; padding-inline-start: 3mm; }
  table.rows td.num { width: 6%; }
  table.rows td.sig { width: 17%; }

  @media print {
    body { background: #fff; }
    .doc { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
  }
</style></head><body>
${body}
</body></html>`
}