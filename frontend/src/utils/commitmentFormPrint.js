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
 * The pledge text blocks that can be customized via «Manage Commitments».
 * Indexes of STUDENT_FORM_PARAGRAPHS (docx defaults): [2] title,
 * [3..11] clauses, [12] «در پایان!», [13] sig line 1, [14] sig line 2,
 * [15] signature/date line, [16] note title, [17] note body.
 */
export function commitmentDocumentDefaults() {
  const d = STUDENT_FORM_PARAGRAPHS.slice(2)
  return {
    title: d[0] ?? '',
    clauses: d.slice(1, 10),
    ending: d[10] ?? '',
    sig_line_1: d[11] ?? '',
    sig_line_2: d[12] ?? '',
    sig_date: d[13] ?? '',
    note_title: d[14] ?? '',
    note_body: d[15] ?? '',
  }
}

/**
 * form: payload from GET /commitment-forms/{id} — attributes plus
 * student_program eager-loaded with student / degree / department.
 * settings: optional row from GET /commitment-documents — the editable
 * document template; any empty field falls back to the docx default text.
 */
export function buildCommitmentFormHtml(form, settings, _t, langDir) {
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  const f = form ?? {}
  const sp = f.student_program ?? {}
  const student = sp.student ?? {}
  const degree = sp.degree ?? null
  const levelWord = degree?.level === 'phd' ? 'دوکتورا' : degree?.level === 'masters' ? 'ماستری' : ''
  const degreeName = degree?.degree_name ?? ''
  const s = settings && typeof settings === 'object' ? settings : {}
  const def = commitmentDocumentDefaults()
  // Only the title and conditions are editable via «Manage Commitments»;
  // the closing line, signature lines and note are always the hardcoded
  // docx defaults and only appear in the printed document.
  const title = s.title && String(s.title).trim() ? s.title : def.title
  const clauses = Array.isArray(s.clauses) && s.clauses.length ? s.clauses.filter((c) => c != null) : def.clauses
  const ending = def.ending
  const sigLine1 = fillBlanks(def.sig_line_1, [student.name || student.name_dari, f.father_name, f.job_title])
  const sigLine2 = fillBlanks(def.sig_line_2, [f.workplace, f.ministry, degreeName || levelWord])
  const sigDate = def.sig_date
  const noteTitle = def.note_title
  const noteBody = def.note_body

  const clauseHtml = clauses
    .map((c) => `<p class="pledge-clause">${esc(c)}</p>`)
    .join('\n')

  const body = `
    <div class="doc">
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
