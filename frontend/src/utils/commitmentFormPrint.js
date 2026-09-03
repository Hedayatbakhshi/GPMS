/**
 * Printable official «تعهد نامه» (Declaration of Commitment) document.
 *
 * The text is a faithful reproduction of the pledge section that sits after
 * the جدول شهرت table in the institution's Word template
 * (frontend/public/Students.docx → utils/studentFormGrid.js,
 * STUDENT_FORM_PARAGRAPHS indexes 2..17 — AUTO-GENERATED, verbatim wording
 * and spelling kept, including the template's own quirks).
 *
 * The record (commitment form) holds snapshot copies of the pledge-relevant
 * identity details (father name / job title / workplace / ministry) taken
 * from the linked student at creation; the student's own name and program
 * (degree, university) are read live from the linked student program.
 */

import { STUDENT_FORM_PARAGRAPHS } from './studentFormGrid'

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Fill the first N `(   )` blank groups of a pledge line with values. */
function fillBlanks(line, values) {
  let out = line
  for (const v of values) {
    out = out.replace(/\(\s+\)/, () => `(${esc(v ?? '').trim() || '\u00a0\u00a0\u00a0'})`)
  }
  return out
}

/**
 * form: payload from GET /commitment-forms/{id} — attributes plus
 * student_program eager-loaded with student / degree / department.
 */
export function buildCommitmentFormHtml(form, _t, langDir) {
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  const f = form ?? {}
  const sp = f.student_program ?? {}
  const student = sp.student ?? {}
  const degree = sp.degree ?? null
  const levelWord = degree?.level === 'phd' ? 'دوکتورا' : degree?.level === 'masters' ? 'ماستری' : ''
  const degreeName = degree?.degree_name ?? ''
  const university =
    sp.department?.faculty?.university?.university_name || sp.department?.faculty?.university_name || 'پوهنتون تعلیم و تربیه کابل'

  // Pledge paragraphs from the Word template: [2] title, [3..11] clauses,
  // [12] «در پایان!», [13..15] signature lines, [16..17] note.
  const pledge = STUDENT_FORM_PARAGRAPHS.slice(2)
  const title = pledge[0]
  const clauses = pledge.slice(1, 10)
  const ending = pledge[10] // «در پایان!»
  const sigLine1 = fillBlanks(pledge[11] ?? '', [student.name || student.name_dari, f.father_name, f.job_title])
  const sigLine2 = fillBlanks(pledge[12] ?? '', [f.workplace, f.ministry, degreeName || levelWord])
  const sigDate = pledge[13] ?? '' // «امضأ محصل و تاریخ (...)»
  const noteTitle = pledge[14] ?? '' // «یاداشت:»
  const noteBody = pledge[15] ?? '' // «یک کاپی اسناد دیپلوم…»

  const letterhead = `
    <div class="lh">
      <div class="lh-center">
        <div class="lh-line lh-2">وزارت تحصیلات عالی</div>
        <div class="lh-line lh-3">${esc(university)}</div>
        <div class="lh-line lh-4">معاونیت امور علمی</div>
        <div class="lh-line lh-5">آمریت تحصیلات فوق‌لیسانس</div>
      </div>
    </div>`

  const clauseHtml = clauses
    .map((c) => `<p class="pledge-clause">${esc(c)}</p>`)
    .join('\n')

  const body = `
    <div class="doc">
      ${letterhead}
      <div class="doc-title">${esc(title)}</div>
      ${clauseHtml}
      <p class="pledge-end">${esc(ending)}</p>
      <p class="pledge-sig">${sigLine1}</p>
      <p class="pledge-sig">${sigLine2}</p>
      <p class="pledge-sig pledge-date">${esc(sigDate)}</p>
      <p class="pledge-note-title">${esc(noteTitle)}</p>
      <p class="pledge-note">${esc(noteBody)}</p>
    </div>`

  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>تعهد نامه محصل</title>
<style>
  @page { size: A4 portrait; margin: 12mm 22mm 10mm 22mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #dfe3e8; color: #000;
         font-family: 'B Nazanin', 'IranNaskh', 'Noto Naskh Arabic', 'Noto Sans Arabic', Tahoma, 'Segoe UI', sans-serif; }
  .doc { width: 210mm; min-height: 297mm; margin: 8mm auto; background: #fff;
         padding: 12mm 22mm 10mm; box-shadow: 0 0 6mm rgba(15, 23, 42, 0.25); }

  /* ---- letterhead (same style as the other official forms) ---- */
  .lh { margin-bottom: 4mm; }
  .lh-center { text-align: center; }
  .lh-line { line-height: 1.3; }
  .lh-2 { font-size: 11pt; font-weight: 700; }
  .lh-3 { font-size: 10.5pt; }
  .lh-4 { font-size: 10pt; }
  .lh-5 { font-size: 10pt; font-weight: 700; }

  .doc-title { text-align: center; font-size: 12.5pt; font-weight: 700;
               margin: 2mm 0 4mm; line-height: 1.5; }

  .pledge-clause { font-size: 10.5pt; line-height: 1.7; text-align: justify; margin: 0 0 2mm; }
  .pledge-end { font-size: 10.5pt; line-height: 1.7; margin: 2mm 0 2mm; font-weight: 700; }
  .pledge-sig { font-size: 11pt; line-height: 2; margin: 2mm 0 0; text-align: right; }
  .pledge-date { margin-top: 6mm; }
  .pledge-note-title { font-size: 10.5pt; font-weight: 700; margin: 5mm 0 0; }
  .pledge-note { font-size: 10.5pt; line-height: 1.6; margin: 1mm 0 0; text-align: justify; }

  @media print {
    body { background: #fff; }
    .doc { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
  }
</style></head><body>
${body}
</body></html>`
}
