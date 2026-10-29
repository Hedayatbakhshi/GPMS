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
import { parseGregorian, toCalendarParts } from './calendars'
import { PRINT_FONT_STACK_OFFICIAL, printFontCss } from './printFonts'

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
 * Keep blank groups visually wide in print: HTML collapses runs of plain
 * spaces to one, so an empty `(          )` shrinks to `( )`. Rebind the
 * inner spaces to non-breaking ones of the same width.
 */
function widenBlanks(line) {
  return line.replace(/\(\s+\)/g, (m) => m.replace(/ /g, '\u00a0'))
}

/** Today's date in Solar Hijri (هـ.ش), matching the defense form's style. */
function todayShamsi() {
  const g = parseGregorian(new Date())
  if (!g) return null
  const p = toCalendarParts(g, 'shamsi')
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(p.day)} / ${pad(p.month)} / ${p.year} هـ.ش`
}

/**
 * The pledge text blocks that can be customized via «Manage Commitments».
 * Indexes of STUDENT_FORM_PARAGRAPHS (docx defaults): [2] title,
 * [3..11] clauses, [12] «در پایان!», [13] sig line 1, [14] sig line 2,
 * [15] signature/date line, [16] note title, [17] note body.
 */
export function commitmentDocumentDefaults() {
  const d = STUDENT_FORM_PARAGRAPHS.slice(2)
  // The docx signature line reads «ولد/ بنت» (son/daughter) — the office
  // prints only «ولد». Strip the alternative from the auto-generated text
  // here rather than editing studentFormGrid.js, which regeneration
  // would overwrite.
  const sigLine1 = (d[11] ?? '').replace('ولد/ بنت', 'ولد')
  return {
    title: d[0] ?? '',
    clauses: d.slice(1, 10),
    ending: d[10] ?? '',
    sig_line_1: sigLine1,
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
  // ریاست and وزارت blanks are filled from the STUDENT's Ministry field in real-time (not snapshot).
  // The two blanks print merged into a single «ریاست/وزارت» blank; both
  // previously held the same ministry value. If student.ministry is not
  // filled, leave the blank empty with 50 spaces.
  // برنامه دوکتورا blank is filled from the department name.
  const EMPTY_WIDE = '\u00a0'.repeat(50)
  const ministryRaw = student.ministry ?? ''  // Pull from live student record, not snapshot
  const ministryValue = ministryRaw ? esc(ministryRaw) : EMPTY_WIDE
  const departmentName = esc(sp.department?.department_name ?? '').trim()
  // Target each blank explicitly by its position in the text
  const sigLine2 = def.sig_line_2
    // Merged blank: ریاست/وزارت (               )
    .replace(/ریاست \(\s+\) وزارت \(\s+\)/, `ریاست/وزارت (${ministryValue})`)
    // برنامه دوکتورا blank: filled from the department name
    .replace(/برنامه\u200cی دوکتورا \(\s+\)/, `برنامه\u200cی دوکتورا (${departmentName || EMPTY_WIDE})`)
  // Auto-print today's date inside the signature/date blank and keep a
  // wide handwritten-signature gap (non-breaking spaces — plain ones
  // collapse in HTML). In RTL the date goes at the END of the blank (it
  // reads right-to-left, ending up left of the signature gap); in LTR it
  // leads. If the calendar conversion ever fails, keep the whole blank
  // wide instead.
  const today = todayShamsi()
  const SIG_GAP = '\u00a0'.repeat(60)
  const sigDate = today
    ? def.sig_date.replace(/\(\s+\)/, dir === 'rtl' ? `(${SIG_GAP}${today})` : `(${today}${SIG_GAP})`)
    : widenBlanks(def.sig_date)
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
      <p class="pledge-sig">${sigLine1} ${sigLine2}</p>
      <p class="pledge-sig pledge-date">${esc(sigDate)}</p>
      <p class="pledge-note-title">${esc(noteTitle)}</p>
      <p class="pledge-note">${esc(noteBody)}</p>
    </div>`

  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>تعهد نامه محصل</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 12mm 22mm 10mm 22mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #dfe3e8; color: #000;
         font-family: ${PRINT_FONT_STACK_OFFICIAL}; }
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
