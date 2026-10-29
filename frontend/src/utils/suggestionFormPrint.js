/**
 * Printable «فورم پیشنهاد عنوان تیزس و انتخاب استاد رهنما» — faithful HTML
 * reproduction of the institution's Word template
 * (frontend/public/فورم پیشنهاد عنوان تیزس وانتخاب استاد رهنما توسط محصل -1-.docx):
 *   - A4 portrait, RTL, the template's own two header logos in their exact
 *     positions (top-right = suggestion_form_logo_right.png, top-left =
 *     suggestion_form_logo_left.png — bytes extracted from the docx),
 *   - centered org lines (university / deputy / directorate / committee),
 *   - the 8-column student info grid (اسم، ولد، رشته، صنف، سمستر، گروپ، جنسیت، ملاحظات),
 *   - the thesis titles table (اول/دوم/سوم) with the merged side label,
 *   - supervisor selection row, «بااحترام / محل امضاء محصل» lines,
 *   - the committee opinion table (عنوان تائید شده / ملاحظات / تعیین استاد رهنما),
 *   - «امضای رئیس / منشی کمیته برنامه های فوق لیسانس» footer line.
 *
 * Live data:
 *   - student name / father name / gender → form.student_program.student
 *   - رشته / صنف / سمستر             → form.student_program (department,
 *                                        class, semester); گروپ stays blank.
 *   - thesis titles                     → form.topics[] (1..3)
 *   - supervisors                       → form.supervisors[] (names resolved
 *                                        via the page's supervisor map)
 */

import { formatCalendarDate } from './calendars'
import { formatSupervisorName } from './formatters'
import { buildPdfFileTitle } from './pdfFileTitle'
import { PRINT_FONT_STACK_OFFICIAL, printFontCss } from './printFonts'

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Absolute URL for a public asset (the print window is about:blank). */
function assetUrl(name) {
  const base = typeof window !== 'undefined' && window.location ? window.location.origin : ''
  return `${base}/${name}`
}

/**
 * form            – payload from GET /suggestion-forms/{id} (student_program
 *                   eager-loaded with student / degree / class / semester, plus topics
 *                   and supervisors).
 * supervisorNames – Map<supervisor_teacher_id, name> built on the page.
 */
export function buildSuggestionFormPdfHtml(form, supervisorNames) {
  const sp = form?.student_program ?? {}
  const student = sp?.student ?? {}
  const department = sp?.department ?? {}
  const class_ = sp?.class ?? {}

  const studentName = student.name || student.name_dari || ''
  const fatherName = student.father_name ?? ''
  const departmentName = department?.department_name ?? ''
  const className = class_?.class_name ?? ''
  const semesterNumber = sp?.semester?.semester_number ?? ''
  const semesterLabel =
    { 1: 'اول', 2: 'دوم', 3: 'سوم', 4: 'چهارم' }[semesterNumber] ?? semesterNumber

  const rawGender = student?.gender ?? ''
  const genderLabel =
    rawGender === 'ذکور' || rawGender === 'male' ? 'ذکور'
    : rawGender === 'اناث' || rawGender === 'female' ? 'اناث'
    : rawGender

  const topics = Array.isArray(form?.topics) ? form.topics : []
  const title1 = esc(topics[0]?.topic_name ?? '')
  const title2 = esc(topics[1]?.topic_name ?? '')
  const title3 = esc(topics[2]?.topic_name ?? '')

  // API serializes the relation in snake_case (suggested_supervisors).
  const supervisors = Array.isArray(form?.suggested_supervisors)
    ? form.suggested_supervisors
    : Array.isArray(form?.supervisors)
      ? form.supervisors
      : []
  // Prefer the teacher embedded on the row (show/index eager-load it); the
  // page-built map is a fallback for payloads without the relation.
  const supervisorList = supervisors
    .map((s) => esc(formatSupervisorName(s.supervisor_teacher) || supervisorNames?.get(s.supervisor_teacher_id) || ''))
    .filter(Boolean)
    .join(', ')

  // Approved topic / supervisor come from the student program's committee
  // decision (FK chain: student_program.decision_id → committee_decisions →
  // approved_topic / approved_supervisor → supervisor_teacher).
  const decision = sp?.committee_decision ?? {}
  const approvedTitle = decision?.approved_topic?.topic_name ?? ''
  const committeeRemarks = decision?.remarks ?? ''
  const approvedTeacher = decision?.approved_supervisor?.supervisor_teacher ?? {}
  const determinedSupervisor = formatSupervisorName(approvedTeacher)

  // Which proposed topic the committee approved: the ملاحظات cell of that
  // row gets «تأیید» when the chairman verified it, «رد» when explicitly
  // rejected, and stays blank while verification is still pending (null).
  // (matches by suggested_topic_id).
  const approvedTopicId = decision?.approved_topic_id ?? null
  const chairmanVerification = decision?.chairman_verification ?? null
  const isApproved = (tp) =>
    tp?.suggested_topic_id != null && Number(tp.suggested_topic_id) === Number(approvedTopicId)
  const remarkFor = (tp) => {
    if (!isApproved(tp)) return '&nbsp;'
    if (chairmanVerification === 'VERIFIED') return 'تأیید'
    if (chairmanVerification === 'NOT_VERIFIED') return 'رد'
    return '&nbsp;'
  }
  // The ملاحظات cell of the «تعیین استاد رهنما» row mirrors the topic rows:
  // shows «تأیید»/«رد» only once the chairman verification is set, blank
  // while pending.
  const supervisorRemark = (() => {
    if (!determinedSupervisor) return '&nbsp;'
    if (chairmanVerification === 'VERIFIED') return 'تأیید'
    if (chairmanVerification === 'NOT_VERIFIED') return 'رد'
    return '&nbsp;'
  })()

  const dateLabel = formatCalendarDate(new Date(), 'shamsi', 'fa')

  // «Save as PDF» file name — see utils/pdfFileTitle.js. The browser derives
  // it from the print window's <title>.
  const fileTitle = buildPdfFileTitle({
    // The student's ID: the registrar's شماره ثبت when one exists,
    // otherwise the student program's record id.
    id: student.registration_number || sp.student_program_id || form.suggestion_form_id || '',
    name: [studentName, student.last_name].filter(Boolean).join(' ').trim(),
    formTitle: 'فورم پیشنهاد عنوان تیزس و انتخاب استاد رهنما',
  })

  return `<!doctype html><html dir="rtl"><head><meta charset="utf-8">
<title>${esc(fileTitle)}</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 12mm 22mm 10mm 22mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #dfe3e8; color: #000;
         font-family: ${PRINT_FONT_STACK_OFFICIAL}; }
  .doc { width: 210mm; min-height: 297mm; margin: 8mm auto; background: #fff;
         padding: 10mm 16mm 12mm; box-shadow: 0 0 6mm rgba(15, 23, 42, 0.25); }

  /* ---- header: the template's own logos, right + left, centre empty ---- */
  table.head { width: 100%; border-collapse: collapse; }
  table.head td { vertical-align: middle; }
  table.head td.logo { text-align: center; }
  table.head td:first-child { width: 23%; }
  table.head td:nth-child(2) { width: 54%; }
  table.head td:last-child { width: 23%; }
  table.head img { height: 26mm; width: auto; }

  .org-line { text-align: center; font-size: 14pt; font-weight: 700; line-height: 1.4; margin-top: 1mm; }
  .org-line.small { font-size: 12pt; }
  .committee-blank {
    display: none;
  }

  .form-title-row {
    display: flex;
    align-items: baseline;
    gap: 4mm;
    margin: 4mm 0 3mm;
    padding: 2mm 0;
  }
  .form-date {
    font-size: 11pt;
    font-weight: 700;
    white-space: nowrap;
  }
  .form-title {
    flex: 1;
    text-align: center;
    font-weight: 700;
    font-size: 13pt;
  }

  /* ---- student info grid (7 columns, template order) ---- */
  table.grid {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin-bottom: 4mm;
  }
  table.grid th, table.grid td {
    border: 1px solid #000;
    padding: 2.5mm 1mm;
    text-align: center;
    vertical-align: middle;
    font-size: 11pt;
  }
  table.grid th { font-weight: 700; font-size: 10pt; }

  .section-title {
    text-align: center;
    font-weight: 700;
    font-size: 12.5pt;
    margin: 4mm 0 2mm;
  }

  /* ---- thesis titles table (4 columns; side label vertically merged) ---- */
  table.topics {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin-bottom: 3mm;
  }
  table.topics th, table.topics td {
    border: 1px solid #000;
    padding: 2.5mm 1mm;
    text-align: center;
    vertical-align: middle;
    font-size: 11pt;
  }
  table.topics th { font-weight: 700; font-size: 10pt; }
  table.topics td.side {
    font-weight: 700;
    vertical-align: middle;
  }
  table.topics td.sig-cell { padding: 5mm 1mm 10mm 1mm; }

  .respect-line { text-align: center; font-weight: 700; margin: 3mm 0 0; }
.sig-line {
    height: 8mm;
    margin: 1mm 0 3mm;
  }

  /* ---- committee opinion table (3 columns) ---- */
  table.committee {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin: 3mm 0;
  }
  table.committee th, table.committee td {
    border: 1px solid #000;
    padding: 2.5mm 1mm;
    text-align: center;
    vertical-align: middle;
    font-size: 11pt;
  }
  table.committee th {
    font-weight: 700;
    font-size: 10pt;
    background: #e5e7eb;
  }
  table.committee td.side { font-weight: 700; background: #e5e7eb; }
  table.committee th { font-weight: 700; font-size: 10pt; background: #e5e7eb; }

  .final-sig {
    text-align: center;
    font-weight: 700;
    font-size: 12.5pt;
    margin: 4mm 0 0;
  }

  @media print {
    body { background: #fff; }
    .doc { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
  }
</style></head><body>
<div class="doc" dir="rtl">

<table class="head">
  <tr>
    <td class="logo"><img src="${esc(assetUrl('suggestion_form_logo_right.png'))}" alt="" /></td>
    <td>
      <div class="org-line">پوهنتون تعلیم و تربیه کابل</div>
      <div class="org-line">معاونیت امور علمی</div>
      <div class="org-line">آمریت تحصیلات فوق لیسانس</div>
      <div class="org-line">کمیته برنامه های فوق لیسانس <span class="committee-blank">&nbsp;</span></div>
    </td>
    <td class="logo"><img src="${esc(assetUrl('suggestion_form_logo_left.png'))}" alt="" /></td>
  </tr>
</table>

<div class="form-title-row">
  <div class="form-title">فورم پیشنهاد عنوان تیزس وتعیین استاد رهنما توسط محصل</div>
  <span class="form-date">تاریخ: ${esc(dateLabel)}</span>
</div>

<table class="grid">
  <tr>
    <th style="width:14%;background:#e5e7eb">اسم</th>
    <th style="width:14%;background:#e5e7eb">ولد</th>
    <th style="width:16%;background:#e5e7eb">رشته</th>
    <th style="width:12%;background:#e5e7eb">صنف</th>
    <th style="width:10%;background:#e5e7eb">سمستر</th>
    <th style="width:10%;background:#e5e7eb">گروپ</th>
    <th style="width:10%;background:#e5e7eb">جنسیت</th>
    <th style="width:14%;background:#e5e7eb">ملاحظات</th>
  </tr>
  <tr>
    <td>${esc(studentName) || '&nbsp;'}</td>
    <td>${esc(fatherName) || '&nbsp;'}</td>
    <td>${esc(departmentName) || '&nbsp;'}</td>
    <td>${esc(className) || '&nbsp;'}</td>
    <td>${esc(semesterLabel) || '&nbsp;'}</td>
    <td>&nbsp;</td>
    <td>${esc(genderLabel) || '&nbsp;'}</td>
    <td>&nbsp;</td>
  </tr>
</table>

<div class="section-title">عناوین پیشنهادی تیزس وانتخاب استاد رهنما توسط محصل</div>

<table class="topics">
  <tr>
    <td class="side" rowspan="3" style="background:#e5e7eb">عناوین پیشنهادی تیزس</td>
    <td>عنوان پیشنهادی اول</td>
    <td>${title1 || '&nbsp;'}</td>
    <td>${remarkFor(topics[0])}</td>
  </tr>
  <tr>
    <td>عنوان پیشنهادی دوم</td>
    <td>${title2 || '&nbsp;'}</td>
    <td>${remarkFor(topics[1])}</td>
  </tr>
  <tr>
    <td>عنوان پیشنهادی سوم</td>
    <td>${title3 || '&nbsp;'}</td>
    <td>${remarkFor(topics[2])}</td>
  </tr>
  <tr>
    <td class="side" style="background:#e5e7eb;font-weight:700">انتخاب استاد رهنما</td>
    <td colspan="3">${supervisorList || '&nbsp;'}</td>
  </tr>
  <tr>
    <td colspan="4" class="sig-cell">
      <div class="respect-line">بااحترام</div>
      <div class="respect-line">محل امضاء محصل</div>
      <div class="sig-line"></div>
    </td>
  </tr>
</table>

<div class="section-title">نظر اعضای کمیته برنامه های فوق لیسانس</div>

<table class="committee">
  <tr>
    <th class="side" rowspan="2" style="width:28%">عنوان تائید شده برای تیزس محصل</th>
    <td rowspan="2">${esc(approvedTitle) || '&nbsp;'}</td>
    <th>ملاحظات</th>
  </tr>
  <tr>
    <td>${esc(committeeRemarks) || '&nbsp;'}</td>
  </tr>
  <tr>
    <td class="side">تعیین استاد رهنما</td>
    <td>${esc(determinedSupervisor) || '&nbsp;'}</td>
    <td>${supervisorRemark}</td>
  </tr>
  <tr>
    <td class="side">نوت</td>
    <td colspan="2" style="color:#b91c1c;text-align:center">در صورت تکرار موضوع، موضوع رد خواهد شد.</td>
  </tr>
</table>

<div class="final-sig">امضای رئیس / منشی کمیته برنامه های فوق لیسانس</div>

</div>
</body></html>`
}
