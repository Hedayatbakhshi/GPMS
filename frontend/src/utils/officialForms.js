/**
 * FR-218 — official report forms.
 *
 * docs/09_Report Generating Documents.pdf (13 scanned pages) are visual
 * templates. These builders reproduce their printed structure/layout as
 * closely as practical and populate the dynamic fields from GPMS data.
 * Handwritten annotations are not requirements.
 *
 * Each builder returns an HTML string for a standalone print window —
 * the user can "Save as PDF" from the browser dialog (RTL-aware).
 */

import { degreeLabel } from './degrees'
import { parseGregorian, toCalendarParts } from './calendars'
import { formatSupervisorName } from './formatters'
import { printFontCss, PRINT_FONT_STACK } from './printFonts'

// HTML-escape for safe injection into template literals.
// All dynamic values in the form builders pass through this.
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
  return value ? String(value).slice(0, 10) : '—'
}

// Dari number words (0–100) — the canonical spellings used by the ministry.
// Printed beside the digits in official prose — e.g. (42 - چهل و دو) — so a
// figure cannot be altered silently after the form is signed. Totals are on
// a 100-point scale, so anything out of range falls back to the raw digits.
const DARI_UNITS = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه']
const DARI_TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده']
const DARI_TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود']

export function dariNumberWords(n) {
  if (n === '' || n === null || n === undefined) return String(n ?? '')
  const value = Math.trunc(Number(n))
  if (!Number.isFinite(value) || value < 0 || value > 100) return String(n)
  if (value === 0) return 'صفر'
  if (value === 100) return 'صد'
  if (value < 10) return DARI_UNITS[value]
  if (value < 20) return DARI_TEENS[value - 10]
  const tens = Math.floor(value / 10)
  const ones = value % 10
  return ones ? `${DARI_TENS[tens]} و ${DARI_UNITS[ones]}` : DARI_TENS[tens]
}

const STATUS_KEYS = {
  draft: 'fields.statusDraft',
  submitted: 'fields.statusSubmitted',
  under_review: 'fields.statusUnderReview',
  pending: 'fields.statusPending',
  approved: 'fields.statusApproved',
  verified: 'fields.statusVerified',
  rejected: 'fields.statusRejected',
  completed: 'fields.statusCompleted',
}

function localizedStatus(value, t) {
  return t(STATUS_KEYS[value] ?? value)
}

/**
 * Shared official-document shell — returns a complete HTML page for a
 * standalone print window. Includes:
 *  - A4 page sizing (210×297mm) with 16mm margins
 *  - University letterhead with GPMS seal
 *  - Print CSS that removes shadows/margins on actual print
 *  - RTL support via the `dir` attribute (Dari/Pashto)
 *  - Footer with generator name and timestamp
 */
function shell({ title, subtitle, university, langDir, body, generatedBy, footerNote, letterheadSub }) {
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<style>${printFontCss()}
  * { box-sizing: border-box; }
  body { font-family: ${PRINT_FONT_STACK}; margin: 0; background: #eef1f5; color: #111827; }
  .page { width: 210mm; min-height: 297mm; margin: 12mm auto; background: #fff; padding: 16mm 18mm; box-shadow: 0 4px 24px rgba(15,23,42,.12); }
  .letterhead { display: flex; align-items: center; gap: 12px; border-bottom: 3px solid #4f46e5; padding-bottom: 10px; }
  .letterhead .seal { width: 46px; height: 46px; border-radius: 50%; background: #4f46e5; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 12px; letter-spacing: .5px; }
  .letterhead h1 { margin: 0; font-size: 20px; color: #1e293b; }
  .letterhead p { margin: 2px 0 0; font-size: 12px; color: #64748b; }
  h2.doctitle { text-align: center; font-size: 17px; margin: 14px 0 4px; color: #0f172a; }
  p.docsub { text-align: center; font-size: 11.5px; color: #64748b; margin: 0 0 16px; }
  .info { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  .info td { padding: 6px 8px; border: 1px solid #cbd5e1; font-size: 12.5px; }
  .info td.k { background: #f1f5f9; font-weight: 600; width: 26%; color: #334155; }
  table.data { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12.5px; }
  table.data th { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; padding: 8px 10px; text-align: start; font-size: 12px; }
  table.data td { border: 1px solid #cbd5e1; padding: 7px 10px; }
  table.data tr:nth-child(even) td { background: #f8fafc; }
  .totalbar { display: flex; gap: 12px; margin: 14px 0 4px; direction: ltr; }
  .totalbar .box { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; text-align: center; background: #f8fafc; }
  .totalbar .box .lbl { font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; color: #64748b; }
  .totalbar .box .val { font-size: 18px; font-weight: 800; color: #0f172a; }
  .sign { display: flex; justify-content: space-between; gap: 20px; margin-top: 42px; }
  .sign .col { flex: 1; text-align: center; font-size: 12px; color: #475569; }
  .sign .line { border-top: 1px solid #94a3b8; margin-top: 52px; padding-top: 6px; }
  .foot { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10.5px; color: #94a3b8; display: flex; justify-content: space-between; }
  @media print { body { background: #fff; } .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 10mm 12mm; } }
</style></head><body>
<div class="page">
  <div class="letterhead">
    <div class="seal">GPMS</div>
    <div>
      <h1>${esc(university)}</h1>
      <p>${esc(letterheadSub)}</p>
    </div>
  </div>
  <h2 class="doctitle">${esc(title)}</h2>
  <p class="docsub">${esc(subtitle)}</p>
  ${body}
  <div class="foot"><span>${esc(generatedBy)}</span><span>GPMS · ${esc(footerNote)}</span></div>
</div>
</body></html>`
}

/**
 * Official Defense Evaluation form (reproduces the scanned evaluation sheet).
 * eval: the payload from GET /defense-evaluations/{id} (show) — includes
 * studentProgram.student, location, scores.criterion, referees.
 */
export function buildDefenseFormHtml(evalData, t, langDir, fmtDate = rawDate) {
  const sp = evalData?.student_program ?? {}
  const student = sp.student ?? {}
  const uni = sp.department?.faculty?.university?.university_name ?? 'University'
  const orgLine = [sp.department?.department_name, sp.department?.faculty?.faculty_name]
    .filter(Boolean)
    .join(' — ')

  const scores = (evalData?.scores ?? []).map((s) => ({
    category: s.criterion?.category ?? '—',
    name: s.criterion?.criterion_name ?? '—',
    max: s.criterion?.maximum_score ?? '—',
    score: s.score ?? '—',
  }))
  const scoreSum = evalData?.total_score ?? 0
  const maxSum = evalData?.max_score ?? 0
  const percentage = maxSum > 0 ? (scoreSum / maxSum) * 100 : 0
  const referees = evalData?.referees ?? []

  // Performance grade (matching form.html)
  function getGrade(pct) {
    if (pct >= 90) return { text: 'ممتاز', color: '#22c55e' }
    if (pct >= 80) return { text: 'جید جدا', color: '#84cc16' }
    if (pct >= 60) return { text: 'جید', color: '#f59e0b' }
    return { text: 'رد', color: '#dc2626' }
  }
  const grade = getGrade(percentage)

  // نظریات section
  const defenseDate = evalData?.defense_date ?? ''
  let solarDay = '', solarMonth = '', solarYear = ''
  if (defenseDate) {
    const g = parseGregorian(defenseDate)
    if (g) {
      const p = toCalendarParts(g, 'shamsi')
      solarDay = String(p.day).padStart(2, '0')
      solarMonth = String(p.month).padStart(2, '0')
      solarYear = String(p.year)
    }
  }
  const thesisTotal = (evalData?.thesis_scores ?? []).reduce((sum, ts) => sum + (Number(ts.score) || 0), 0)
  const criteriaTotal = (evalData?.scores ?? []).reduce((sum, sc) => sum + (Number(sc.score) || 0), 0)
  const grandTotal = scoreSum
  const opinionHtml = `
    <div style="margin-top:24px;font-size:13px;line-height:2.2;color:#1e293b;direction:rtl;text-align:right">
      <p style="margin:0"><span style="font-weight:700;font-size:14px">نظریات: </span>محترم ( ${esc(student.name ?? '—')} ) فرزند ( ${esc(student.father_name ?? '—')} ) محصل برنامه ${esc(degreeLabel(sp.degree, t))} بتاریخ ${esc(solarDay)} / ${esc(solarMonth)} / ${esc(solarYear)} هـ.ش جلسه دفاعیه تیزس شان تدویر یافت و در حضور داشت هیئت ژوری و کمیته فوق لیسانس و کمیته تحقیق پوهنځی علوم اسلامی موفقانه دفاع نموده و از دفاع تیزس شان (${esc(String(thesisTotal))} - ${esc(dariNumberWords(thesisTotal))}) نمره و از ترتیب تیزس خود (${esc(String(criteriaTotal))} - ${esc(dariNumberWords(criteriaTotal))}) نمره که مجموع آن (${esc(String(grandTotal))} - ${esc(dariNumberWords(grandTotal))}) نمره میشود کسب نموده اند و به تقدیر ( ${esc(grade.text)} ) نایل آمده اند.</p>
    </div>
  `

  const body = `
    <table class="info">
      <tr><td class="k">${esc('ارائه کننده:')}</td><td>${esc(student.name ?? '—')}</td>
          <td class="k">${esc(t('fields.registrationNumber'))}</td><td>${esc(student.registration_number ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.supervisorTeacher'))}</td><td>${esc(formatSupervisorName(sp.supervisor_teacher) || '—')}</td>
          <td class="k">${esc(t('fields.defenseDate'))}</td><td>${esc(fmtDate(evalData?.defense_date))}</td></tr>
      <tr><td class="k">${esc('عنوان پروژه')}</td><td colspan="3">${esc(sp.suggested_topic?.topic_name ?? sp.thesis_topic ?? '—')}</td></tr>
      <tr><td class="k">${esc('ارزیابی کننده ها')}</td><td colspan="3">${esc(referees.map((r) => formatSupervisorName(r.referee?.supervisor_teacher) || r.referee?.name || '').filter(Boolean).join('، ') || '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.location'))}</td><td colspan="3">${esc(evalData?.location?.location_name ?? '—')}</td></tr>
    </table>

    <table class="data">
      <thead><tr><th style="width:5%">#</th><th>${esc(t('fields.category'))}</th><th>${esc(t('pages.defenseEvaluations.criterionText'))}</th>
        <th style="width:14%">${esc(t('fields.maximumScore'))}</th><th style="width:14%">${esc('میزان توانایی')}<div style="margin-top:4px;display:flex;flex-direction:column;gap:2px;align-items:flex-start"><span style="display:inline-block;padding:1px 8px;border-radius:4px;background:#e5e7eb;font-size:9px;font-weight:500;color:#6b7280">${esc('1 = بسیار ضعیف')}</span><span style="display:inline-block;padding:1px 8px;border-radius:4px;background:#e5e7eb;font-size:9px;font-weight:500;color:#6b7280">${esc('2 = ضعیف')}</span><span style="display:inline-block;padding:1px 8px;border-radius:4px;background:#e5e7eb;font-size:9px;font-weight:500;color:#6b7280">${esc('3 = متوسط')}</span><span style="display:inline-block;padding:1px 8px;border-radius:4px;background:#e5e7eb;font-size:9px;font-weight:500;color:#6b7280">${esc('4 = خوب')}</span><span style="display:inline-block;padding:1px 8px;border-radius:4px;background:#e5e7eb;font-size:9px;font-weight:500;color:#6b7280">${esc('5 = بسیار خوب')}</span></div></th></tr></thead>
      <tbody>
        ${scores
          .map(
            (s, i) => `<tr><td>${i + 1}</td><td>${esc(s.category)}</td><td>${esc(s.name)}</td><td style="text-align:center">${s.max}</td><td style="text-align:center;font-weight:bold">${s.score}</td></tr>`,
          )
          .join('') || `<tr><td colspan="5" style="text-align:center;color:#94a3b8">—</td></tr>`}
      </tbody>
      <tfoot>
        <tr style="font-weight:bold;border-top:2px solid #4f46e5">
          <td colspan="3" style="padding:8px 10px;text-align:right">مجموع:</td>
          <td style="text-align:center;padding:8px 10px">${maxSum}</td>
          <td style="text-align:center;padding:8px 10px;font-size:14px;color:#4f46e5">${scoreSum}</td>
        </tr>
      </tfoot>
    </table>

    ${referees.length ? `
    <table class="data">
      <thead><tr><th style="width:6%">#</th><th>${esc(t('fields.referees'))}</th><th style="width:34%">${esc(t('fields.signature'))}</th></tr></thead>
      <tbody>${referees.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(formatSupervisorName(r.referee?.supervisor_teacher) || r.referee?.name || '—')}</td><td></td></tr>`).join('')}</tbody>
    </table>` : ''}

    ${opinionHtml}

    <div class="sign">
      <div class="col"><div class="line">${esc('مناقش اول')}</div></div>
      <div class="col"><div class="line">${esc('منشی کمیته فوق لیسانس')}</div></div>
      <div class="col"><div class="line">${esc('مناقش دوم')}</div></div>
    </div>
  `

  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>${esc(t('forms.defense.title'))}</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 10mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: ${PRINT_FONT_STACK}; margin: 0; background: #eef1f5; color: #111827; }
  .page { width: 210mm; min-height: 297mm; margin: 12mm auto; background: #fff; padding: 4mm 14mm; box-shadow: 0 4px 24px rgba(15,23,42,.12); }
  h2.doctitle { text-align: right; font-size: 17px; margin: 0 0 10px; padding-bottom: 6px; border-bottom: 3px solid #4f46e5; color: #0f172a; }
  .info { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  .info td { padding: 6px 8px; border: 1px solid #cbd5e1; font-size: 12.5px; }
  .info td.k { background: #f1f5f9; font-weight: 600; width: 26%; color: #334155; }
  table.data { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12.5px; }
  table.data th { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; padding: 8px 10px; text-align: center; font-size: 12px; }
  table.data td { border: 1px solid #cbd5e1; padding: 7px 10px; }
  table.data tr:nth-child(even) td { background: #f8fafc; }
  .totalbar { display: flex; gap: 12px; margin: 14px 0 4px; direction: ltr; }
  .totalbar .box { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; text-align: center; background: #f8fafc; }
  .totalbar .box .lbl { font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; color: #64748b; }
  .totalbar .box .val { font-size: 18px; font-weight: 800; color: #0f172a; }
  .sign { display: flex; justify-content: space-between; gap: 20px; margin-top: 42px; }
  .sign .col { flex: 1; text-align: center; font-size: 12px; color: #475569; }
  .sign .line { border-top: 1px solid #94a3b8; margin-top: 52px; padding-top: 6px; }
  .foot { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10.5px; color: #94a3b8; display: flex; justify-content: space-between; }
  @media print { body { background: #fff; } .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; } }
</style></head><body>
<div class="page">
  <h2 class="doctitle">${esc('ضمیمه شماره (۵) ارزیابی ارائه و دفاع تیزس / دیزرتیشن')}</h2>
  ${body}

</div>
</body></html>`
}

/**
 * Official Verification form — reproduces the scanned verification sheet.
 * form: the payload from GET /verification-forms/{id} (show).
 */
export function buildVerificationFormHtml(form, _t, langDir, fmtDate = rawDate, calendar = 'shamsi') {
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  const sp = form?.student_program ?? {}
  const student = sp.student ?? {}
  const studentName = student.name ?? ''
  const fatherName = student.father_name ?? ''
  const dept = sp.department?.department_name ?? ''
  // The thesis title comes from the program's suggested topic (FK) — this
  // fills the (عنوان …) placeholders in the printed text.
  const thesisTopic = sp.suggested_topic?.topic_name ?? ''
  const supervisor = formatSupervisorName(sp.supervisor_teacher)
  const defenseDate = form?.defense_date ?? ''
  const referees = form?.referees ?? []
  const degreeLevel = sp.degree?.level ?? ''
  const degreeLabel = degreeLevel === 'phd' ? 'دکتورا' : 'ماستری'

  // Convert Gregorian defense date to Solar Hijri (هـ.ش) and Lunar Hijri (هـ.ق)
  function fmtHijri(dateStr, calendar) {
    if (!dateStr) return '/ /'
    const g = parseGregorian(dateStr)
    if (!g) return '/ /'
    const p = toCalendarParts(g, calendar)
    const pad = (n) => String(n).padStart(2, '0')
    return `${p.year}/${pad(p.month)}/${pad(p.day)}`
  }
  const solarDate = fmtHijri(defenseDate, 'shamsi')
  const lunarDate = fmtHijri(defenseDate, 'qamari')
  // The closing «تاریخ و شماره ثبت…» date follows the reader's active
  // calendar (language 'auto' or the forced preference) and carries the
  // matching era suffix: شمسي → هـ.ش، قمري → هـ.ق، میلادي → م.
  const CALENDAR_SUFFIX = { shamsi: 'هـ. ش', qamari: 'هـ. ق', gregorian: 'م' }
  const closingCalendar = CALENDAR_SUFFIX[calendar] ? calendar : 'shamsi'
  const closingDate = fmtHijri(defenseDate, closingCalendar)

  const body = `
    <table class="appendix">
      <tr><th>ضمیمه شماره (3) گزارش تحقیق</th></tr>
      <tr><td><div style="text-align:right;font-size:12px;color:#475569;line-height:1.8">تهیه و ترتیب محتوا، منابع و سایر مسائل مربوط به تیزس/ دیزیرتیشن باید مطابق رهنمود نگارش، تهیه آثار و رساله های علمی و تحقیقی ریاست تحقیق، تألیف و ترجمه وزارت تحصیلات عالی صورت گیرد.</div></td></tr>
    </table>

    <table class="appendix">
      <tr><th>ضمیمه شماره (4) فورم تأییدی از تکمیل پروژه تحقیقی تیزس/ دیزیرتیشن</th></tr>
      <tr><td><div style="font-size:12.5px;color:#1e293b;line-height:2;text-align:right;padding-bottom:12mm">محترم ( ${esc(studentName)} ) فرزند ( ${esc(fatherName)} ) محصل/ سکالر دیپارتمنت ( ${esc(dept)} ) پروژه تحقیقی تیزس / دیزیرتیشن خود را تحت عنوان ( ${esc(thesisTopic)} ) براساس منابع علمی و معتبر تحت رهنمایی بنده تهیه و تکمیل نموده است و پس از بررسی و ارزیابی های که روی اثر مزبور صورت گرفت از جانب من مورد تأیید است.
      <p style="font-size:12.5px;color:#1e293b;line-height:2;direction:rtl;text-align:center;font-weight:600">با احترام</p>
      <div style="display:flex;justify-content:center;direction:rtl;gap:60px">
        <div style="text-align:center">
          <div style="font-size:12px;color:#475569">اسم استاد رهنما ( ${esc(supervisor)} )</div>
        </div>
        <div style="text-align:center">
          <div style="font-size:12px;color:#475569">امضاء (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</div>
        </div>
      </div></div></td></tr>
    </table>
    <br/>
    <p style="font-size:12.5px;color:#1e293b;line-height:2;direction:rtl">اعضای هیئت ژوروی پروژه تحقیقی تیزس/ دیزیرتیشن و تاریخ دفاع ${esc(lunarDate)} هـ. ق مطابق ${esc(solarDate)} هـ. ش</p>
    <table class="info">
      <tr><td class="k" style="width:5%">1</td><td class="k" style="width:45%">اسم ( ${esc(formatSupervisorName(referees[0]?.supervisor_teacher) || referees[0]?.name || '')} )</td><td style="width:50%"><div style="min-height:30px"></div><div style="border-top:1px solid #94a3b8;padding-top:4px;font-size:11px;color:#475569;text-align:center">امضاء</div></td></tr>
      <tr><td class="k">2</td><td class="k">اسم ( ${esc(formatSupervisorName(referees[1]?.supervisor_teacher) || referees[1]?.name || '')} )</td><td><div style="min-height:30px"></div><div style="border-top:1px solid #94a3b8;padding-top:4px;font-size:11px;color:#475569;text-align:center">امضاء</div></td></tr>
      <tr><td class="k">3</td><td class="k">اسم ( ${esc(formatSupervisorName(referees[2]?.supervisor_teacher) || referees[2]?.name || '')} )</td><td><div style="min-height:30px"></div><div style="border-top:1px solid #94a3b8;padding-top:4px;font-size:11px;color:#475569;text-align:center">امضاء</div></td></tr>
    </table>
    <br/>
    <p style="font-size:12.5px;color:#1e293b;line-height:2;direction:rtl">به این ترتیب تیزس/ دیزیرتیشن دوره فوق لسانس ( ${esc(degreeLabel)} ) محترم ( ${esc(studentName)} ) فرزند ( ${esc(fatherName)} ) تأیید است.</p>
    <p style="font-size:12.5px;color:#1e293b;line-height:2;direction:rtl">تاریخ و شماره ثبت پروژه تیزس/ دیزیرتیشن<span style="display:inline-block;width:24px"></span>${esc(closingDate)} ${esc(CALENDAR_SUFFIX[closingCalendar])}</p>
  `

  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>ضمایم</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 10mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: ${PRINT_FONT_STACK}; margin: 0; background: #eef1f5; color: #111827; }
  .page { width: 210mm; min-height: 297mm; margin: 12mm auto; background: #fff; padding: 16mm 18mm; box-shadow: 0 4px 24px rgba(15,23,42,.12); }
  .info { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  .info td { padding: 6px 8px; border: 1px solid #cbd5e1; font-size: 12.5px; }
  .info td.k { background: #f1f5f9; font-weight: 600; color: #334155; }
  table.appendix { width: 100%; border-collapse: collapse; margin: 0 0 22px; }
  table.appendix th { background: #F1F5F9; color: #000; border: 1px solid #cbd5e1; padding: 10px 14px; font-size: 13.5px; font-weight: 700; text-align: center; }
  table.appendix td { border: 1px solid #cbd5e1; padding: 12px 14px; }
  .foot { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10.5px; color: #94a3b8; display: flex; justify-content: space-between; }
  @media print { body { background: #fff; } .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; } }
</style></head><body>
<div class="page">
  ${body}
</div>
</body></html>`
}

/**
 * Official Progress Report form — reproduces Appendix No. 2:
 * "گزارش دهی ماهوار از فعالیت‌های تحقیقی و نوشتن تیزس/دیزتریشن به استاد رهنما"
 *
 * report: the payload from GET /progress-reports/{id} (show) — includes
 * studentProgram.student, studentProgram.department, etc.
 */
export function buildProgressReportFormHtml(report, t, langDir, fmtDate = rawDate) {
  const sp = report?.student_program ?? {}
  const student = sp.student ?? {}

  const body = `
    <h3 style="text-align:center;font-size:14px;color:#000;margin:0 0 6px;font-weight:700;background:#EEF1F5;border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px">${esc(t('forms.progressReport.appendix1Title'))}</h3>
    <p style="text-align:center;font-size:12px;color:#000;margin:0 0 48px;line-height:1.6">${esc(t('forms.progressReport.appendix1Desc'))}</p>
    <h3 style="text-align:center;font-size:14px;color:#000;margin:12px 0 6px;font-weight:700;background:#EEF1F5;border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px">${esc(t('forms.progressReport.subtitle'))}</h3>
    <table class="info progress-grid">
      <colgroup>
        <col style="width:18%"><col style="width:30%"><col style="width:18%"><col style="width:34%">
      </colgroup>
      <tr><td colspan="4" style="text-align:center;font-weight:700;font-size:13px;background:#EEF1F5;color:#000;padding:10px 8px">گزارش دهی ماهوار از فعالیت‌های تحقیقی و نوشتن تیزس/دیزتریشن به استاد رهنما</td></tr>
      <tr><td class="k">${esc(t('fields.student'))}</td><td>${esc(student.name ?? '—')}</td>
          <td class="k">${esc(t('fields.fatherName'))}</td><td>${esc(student.father_name ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.class'))}</td><td>${esc(sp.class?.class_name ?? sp.section ?? '—')}</td>
          <td class="k">${esc(t('fields.semester'))}</td><td>${esc(sp.semester?.semester_number ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.program'))}</td><td>${esc(degreeLabel(sp.degree, t))}</td>
          <td class="k">${esc(t('fields.department'))}</td><td>${esc(sp.department?.department_name ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.supervisorTeacher'))}</td><td>${esc(formatSupervisorName(sp.supervisor_teacher) || '—')}</td>
          <td class="k">${esc(t('fields.thesisTopic'))}</td><td>${esc(sp.suggested_topic?.topic_name ?? sp.thesis_topic ?? report?.thesis_topic ?? '—')}</td></tr>
      <tr><td class="k" colspan="2">${esc(t('fields.reportDate'))}</td><td colspan="2" style="text-align:center">${esc(fmtDate(report?.report_date))}</td></tr>
    </table>

    <table class="info">
      <tr><td class="k" style="width:30%">${esc(t('fields.researchType'))}</td><td>${esc(report?.research_type ?? '—')}</td></tr>
      <tr><td class="k" style="width:30%">${esc(t('forms.progressReport.summaryTitle'))}</td><td>${esc(report?.remarks ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.supervisorOpinion'))}</td><td>${esc(report?.supervisor_opinion ?? '—')}</td></tr>
    </table>

    <div style="margin-top:40px;text-align:right;font-size:12px;color:#000">
      <div style="display:inline-block;border-top:1px solid #94a3b8;margin-top:52px;padding-top:6px;width:280px">محل امضا</div>
    </div>
  `

  // Custom header for the official appendix format — no GPMS seal,
  // centered "ضمایم" title with university name above it.
  const dir = langDir === 'rtl' ? 'rtl' : 'ltr'
  const headerHtml = `
    <div style="text-align:center;margin-bottom:18px;border-bottom:3px solid #4f46e5;padding-bottom:12px">
      <h1 style="margin:0;font-size:26px;color:#000;font-weight:900">${esc(t('forms.progressReport.appendixTitle'))}</h1>
    </div>
  `

  return `<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>${esc(t('forms.progressReport.appendixTitle'))}</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 10mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: ${PRINT_FONT_STACK}; margin: 0; background: #eef1f5; color: #000; }
  .page { width: 210mm; min-height: 297mm; margin: 12mm auto; background: #fff; padding: 16mm 18mm; box-shadow: 0 4px 24px rgba(15,23,42,.12); }
  .info { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  .info td { padding: 9px 10px; border: 1px solid #cbd5e1; font-size: 13px; }
  .info td.k { background: #f1f5f9; font-weight: 600; width: 26%; color: #000; }
  .info.progress-grid { table-layout: fixed; }
  .info.progress-grid td { vertical-align: middle; }
  .info.progress-grid td.k { width: auto; }
  .foot { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10.5px; color: #94a3b8; display: flex; justify-content: space-between; }
  @media print { body { background: #fff; } .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; } }
</style></head><body>
<div class="page">
  ${headerHtml}
  ${body}
</div>
</body></html>`
}

/**
 * Thesis/dissertation checklist template in Dari.
 * Generates a printable A4 page with header fields, category sections pulled
 * from the system, each question as a row, and pre-filled yes/no checkboxes
 * based on the student's existing answers.
 *
 * opts.studentData: { name, father_name, department, faculty, university, graduation_year }
 * opts.categories:  [{ category_id, category_name }]
 * opts.questions:   [{ question_id, question_text, category: { category_id, category_name } }]
 * opts.answers:     { [question_id]: 'yes' | 'no' }
 */
export function buildChecklistTemplateHtml(opts) {
  const s = opts.studentData ?? {}
  const categories = opts.categories ?? []
  const questions = opts.questions ?? []
  const answers = opts.answers ?? {}

  // Group questions by category — only include categories that have questions
  const grouped = []
  categories.forEach((cat) => {
    const items = questions.filter((q) => q.category?.category_id === cat.category_id)
    if (items.length > 0) {
      grouped.push({ category: cat.category_name, items })
    }
  })
  // Include uncategorized questions
  const uncategorized = questions.filter((q) => !q.category?.category_id)
  if (uncategorized.length > 0) {
    grouped.push({ category: 'بدون بخش', items: uncategorized })
  }

  // Render one continuous table so the column headers (شماره / معیارهای
  // ارزیابی / بلی / نخیر) appear only once — not repeated for every section.
  const rows = grouped.map((group) => {
    const catRow = `<tr class="cat-row"><td colspan="4">${esc(group.category)}</td></tr>`
    let rowNum = 0
    const itemRows = group.items.map((q) => {
      rowNum++
      const ans = answers[q.question_id]
      const yesChecked = ans === 'yes' ? '<span style="font-size:18px">☑</span>' : '<span style="font-size:18px">☐</span>'
      const noChecked = ans === 'no' ? '<span style="font-size:18px">☑</span>' : '<span style="font-size:18px">☐</span>'
      return `<tr><td style="text-align:center;width:6%">${rowNum}</td><td style="width:68%">${esc(q.question_text)}</td><td style="text-align:center;width:13%">${yesChecked}</td><td style="text-align:center;width:13%">${noChecked}</td></tr>`
    }).join('')
    return catRow + itemRows
  }).join('')

  const sectionHtml = `
    <table class="appendix">
      <tr><th>ضمیمه شماره (7): چک لیست تیزس/دیزرتیشن ماستری و دکتورا</th></tr>
      <tr><td>
        <div>
    <table class="info">
      <tr>
        <td class="k">اسم و تخلص محقق</td><td style="width:30%">${esc(s.name ?? '')}</td>
        <td class="k">ولد</td><td style="width:30%">${esc(s.father_name ?? '')}</td>
      </tr>
      <tr>
        <td class="k">دیپارتمنت</td><td>${esc(s.department ?? '')}</td>
        <td class="k">پوهنځی</td><td>${esc(s.faculty ?? '')}</td>
      </tr>
      <tr>
        <td class="k">سال فراغت</td><td>${esc(s.graduation_year ?? '')}</td>
        <td class="k">پوهنتون</td><td>${esc(s.university ?? '')}</td>
      </tr>
    </table>
    <table class="data">
      <tbody>
        <tr class="hdr-row">
          <td rowspan="2" style="width:6%;vertical-align:middle">شماره</td>
          <td rowspan="2" style="width:68%;vertical-align:middle">معیارهای ارزیابی</td>
          <td colspan="2" style="width:26%">مشاهدات</td>
        </tr>
        <tr class="hdr-row">
          <td style="width:13%">بلی</td>
          <td style="width:13%">نخیر</td>
        </tr>
        ${rows}
      </tbody>
    </table>
        </div>
      </td></tr>
    </table>
  `

  return `<!doctype html><html dir="rtl"><head><meta charset="utf-8">
<title>چک لیست تیزس/دیزرتیشن</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 8mm 10mm; }
  * { box-sizing: border-box; }
  body { font-family: ${PRINT_FONT_STACK}; margin: 0; background: #eef1f5; color: #111827; }
  .page { width: 210mm; min-height: 297mm; margin: 12mm auto; background: #fff; padding: 12mm 14mm; box-shadow: 0 4px 24px rgba(15,23,42,.12); }
  table.appendix { width: 100%; border-collapse: collapse; margin: 0; }
  table.appendix th { background: #EEF2FF; color: #000; border: 1px solid #cbd5e1; padding: 10px 14px; font-size: 13.5px; font-weight: 700; text-align: center; }
  table.appendix td { border: 1px solid #cbd5e1; padding: 10px 12px; }
  .info { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  .info td { padding: 6px 8px; border: 1px solid #cbd5e1; font-size: 12px; }
  .info td.k { background: #f1f5f9; font-weight: 600; width: 17%; color: #334155; text-align: right; }
  table.data { width: 100%; border-collapse: separate; border-spacing: 0; margin: 0 0 8px; font-size: 11.5px; }
  table.data tr { break-inside: avoid; }
  table.data th { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; padding: 6px 8px; text-align: center; font-size: 11px; }
  table.data td { border: 1px solid #cbd5e1; padding: 5px 8px; }
  table.data tr:nth-child(even) td { background: #f8fafc; }
  table.data tr.hdr-row td { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; padding: 6px 8px; text-align: center; font-size: 11px; font-weight: 700; }
  table.data tr.cat-row td { background: #f1f5f9; font-weight: 700; text-align: center; color: #1e293b; padding: 6px 8px; }
  @media print { body { background: #fff; } .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; } }
</style></head><body>
<div class="page">
  ${sectionHtml}
</div>
</body></html>`
}

/**
 * Open the printable document in a dedicated popup print window (sized for
 * an A4 preview) and trigger the print dialog inside it — not a new browser
 * tab.
 *
 * The 400ms delay lets the browser finish rendering before the print
 * dialog opens (otherwise it may print a blank page on slow machines).
 * Only ONE print window is ever created: the named target makes the browser
 * reuse it (content replaced, refocused) instead of opening another, so
 * double-clicks or repeated calls can't stack windows.
 */
let lastPrintWindow = null

/**
 * Wait for any images (photos, logos, signatures) AND the embedded print font
 * to finish loading before opening the print dialog — otherwise the printout
 * can capture blank image areas, or the fallback font instead of Noto Sans
 * Arabic (which would then be embedded in the saved PDF).
 */
function printWhenReady(w) {
  const doc = w.document
  const pending = Array.from(doc.images || []).filter((img) => !img.complete)
  let fired = false
  const finish = () => {
    if (fired) return
    fired = true
    w.print()
  }
  const imagesDone =
    pending.length === 0
      ? Promise.resolve()
      : new Promise((resolve) => {
          let left = pending.length
          const one = () => {
            if (--left === 0) resolve()
          }
          pending.forEach((img) => {
            img.addEventListener('load', one, { once: true })
            img.addEventListener('error', one, { once: true })
          })
        })
  const fontsDone = Promise.resolve(doc.fonts?.ready).catch(() => {})
  // Safety net: never leave the dialog unopened if an image or font hangs.
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000))
  Promise.race([Promise.all([imagesDone, fontsDone]), timeout]).then(finish)
}

export function openPrintWindow(html) {
  // Window features → a popup print window, not a regular tab. Sized to fit
  // an A4 preview (~794px wide at 96dpi) on a 1080p screen.
  const features = 'popup=yes,width=880,height=1120,resizable=yes,scrollbars=yes'
  let w = lastPrintWindow && !lastPrintWindow.closed ? lastPrintWindow : window.open('', 'gpms-print', features)
  if (!w) return false
  lastPrintWindow = w
  // Reviewing the printed form in this popup is genuine session activity:
  // the opener tab is hidden and its own listeners never see the scroll /
  // pointer events happening here, so they are forwarded to the shared
  // activity heartbeat (same origin, same localStorage) to keep the session
  // alive. One-time wiring per window (the popup is reused across prints).
  if (!w._gpmsActivityWired) {
    w._gpmsActivityWired = true
    const forward = () => touchActivity()
    ;['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart'].forEach((ev) =>
      w.document.addEventListener(ev, forward, true),
    )
  }
  w.document.open()
  w.document.write(html)
  w.document.close()
  // Declare an empty favicon so the browser never uses a document image
  // (e.g. a student photo) as the window icon.
  const head = w.document.head
  if (head && !head.querySelector('link[rel="icon"]')) {
    const link = head.ownerDocument.createElement('link')
    link.rel = 'icon'
    link.href = 'data:,'
    head.appendChild(link)
  }
  // Focusing the opener first forces a window Z-order bump, which makes
  // w.focus() reliably re-raise an already-open popup in Chrome.
  w.opener?.focus?.()
  w.focus()
  if (w._printTimer) clearTimeout(w._printTimer)
  // Let the browser render first, then wait for images before printing.
  w._printTimer = setTimeout(() => printWhenReady(w), 400)
  return true
}
