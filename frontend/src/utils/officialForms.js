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
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Tahoma, 'Noto Naskh Arabic', 'Noto Sans', sans-serif; margin: 0; background: #eef1f5; color: #111827; }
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
  .totalbar { display: flex; gap: 12px; margin: 14px 0 4px; }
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
    if (pct >= 93) return { text: 'بسیار خوب', color: '#22c55e' }
    if (pct >= 80) return { text: 'خوب', color: '#f59e0b' }
    if (pct >= 70) return { text: 'متوسط', color: '#f97316' }
    if (pct >= 60) return { text: 'ضعیف', color: '#ef4444' }
    if (pct >= 50) return { text: 'بسیار ضعیف', color: '#dc2626' }
    return { text: 'مردود', color: '#991b1b' }
  }
  const grade = getGrade(percentage)

  const body = `
    <table class="info">
      <tr><td class="k">${esc(t('fields.student'))}</td><td>${esc(student.name ?? '—')}</td>
          <td class="k">${esc(t('fields.registrationNumber'))}</td><td>${esc(student.registration_number ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.degree'))}</td><td>${esc(degreeLabel(sp.degree, t))}</td>
          <td class="k">${esc(t('fields.department'))}</td><td>${esc(orgLine || '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.supervisorTeacher'))}</td><td>${esc(sp.supervisor_teacher?.name ?? '—')}</td>
          <td class="k">${esc(t('fields.defenseDate'))}</td><td>${esc(fmtDate(evalData?.defense_date))}</td></tr>
      <tr><td class="k">${esc(t('fields.location'))}</td><td colspan="3">${esc(evalData?.location?.location_name ?? '—')}</td></tr>
    </table>

    <table class="data">
      <thead><tr><th style="width:5%">#</th><th>${esc(t('fields.category'))}</th><th>${esc(t('pages.defenseEvaluations.criterionText'))}</th>
        <th style="width:14%">${esc(t('fields.maximumScore'))}</th><th style="width:14%">${esc(t('fields.score'))}</th></tr></thead>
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

    <div class="totalbar">
      <div class="box"><div class="lbl">${esc(t('fields.totalScore'))}</div><div class="val">${scoreSum} / ${maxSum}</div></div>
      <div class="box"><div class="lbl">${esc(t('fields.status'))}</div><div class="val">${esc(localizedStatus(evalData?.status ?? '—', t))}</div></div>
      <div class="box"><div class="lbl">میزان توانایی</div><div class="val" style="color:${grade.color}">${grade.text}</div></div>
    </div>

    <div style="display:flex;gap:8px;margin:14px 0 8px;flex-wrap:wrap;align-items:center">
      <span style="font-size:12px;font-weight:600;color:#475569;margin-right:4px">میزان توانایی:</span>
      <span style="padding:6px 14px;border-radius:8px;font-size:12px;font-weight:700;${percentage >= 93 ? 'background:#111827;color:#fff' : 'background:#e5e7eb;color:#6b7280'}">بسیار خوب (100-93)</span>
      <span style="padding:6px 14px;border-radius:8px;font-size:12px;font-weight:700;${percentage >= 80 && percentage < 93 ? 'background:#111827;color:#fff' : 'background:#e5e7eb;color:#6b7280'}">خوب (93-80)</span>
      <span style="padding:6px 14px;border-radius:8px;font-size:12px;font-weight:700;${percentage >= 70 && percentage < 80 ? 'background:#111827;color:#fff' : 'background:#e5e7eb;color:#6b7280'}">متوسط (80-70)</span>
      <span style="padding:6px 14px;border-radius:8px;font-size:12px;font-weight:700;${percentage >= 60 && percentage < 70 ? 'background:#111827;color:#fff' : 'background:#e5e7eb;color:#6b7280'}">ضعیف (70-60)</span>
      <span style="padding:6px 14px;border-radius:8px;font-size:12px;font-weight:700;${percentage >= 50 && percentage < 60 ? 'background:#111827;color:#fff' : 'background:#e5e7eb;color:#6b7280'}">بسیار ضعیف (60-50)</span>
    </div>

    ${referees.length ? `
    <table class="data">
      <thead><tr><th style="width:6%">#</th><th>${esc(t('fields.referees'))}</th><th style="width:34%">${esc(t('fields.signature'))}</th></tr></thead>
      <tbody>${referees.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.referee?.supervisor_teacher?.name ?? r.referee?.name ?? '—')}</td><td></td></tr>`).join('')}</tbody>
    </table>` : ''}

    <div class="sign">
      <div class="col"><div class="line">${esc(t('fields.studentSignature'))}</div></div>
      <div class="col"><div class="line">${esc(t('fields.supervisorSignature'))}</div></div>
      <div class="col"><div class="line">${esc(t('fields.committeeSignature'))}</div></div>
    </div>
  `

  return shell({
    title: t('forms.defense.title'),
    subtitle: t('forms.defense.subtitle'),
    university: uni,
    langDir,
    body,
    generatedBy: `${t('forms.generatedBy')} ${t('app.short')}`,
    footerNote: t('forms.generatedOn') + ' ' + new Date().toLocaleString(),
    letterheadSub: t('forms.letterheadSub'),
  })
}

/**
 * Official Verification form — reproduces the scanned verification sheet.
 * form: the payload from GET /verification-forms/{id} (show).
 */
export function buildVerificationFormHtml(form, t, langDir, fmtDate = rawDate) {
  const sp = form?.student_program ?? {}
  const student = sp.student ?? {}
  const uni = sp.department?.faculty?.university?.university_name ?? 'University'
  const orgLine = [sp.department?.department_name, sp.department?.faculty?.faculty_name]
    .filter(Boolean)
    .join(' — ')
  const referees = form?.referees ?? []

  const body = `
    <table class="info">
      <tr><td class="k">${esc(t('fields.student'))}</td><td>${esc(student.name ?? '—')}</td>
          <td class="k">${esc(t('fields.registrationNumber'))}</td><td>${esc(student.registration_number ?? '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.degree'))}</td><td>${esc(degreeLabel(sp.degree, t))}</td>
          <td class="k">${esc(t('fields.department'))}</td><td>${esc(orgLine || '—')}</td></tr>
      <tr><td class="k">${esc(t('fields.supervisorTeacher'))}</td><td>${esc(sp.supervisor_teacher?.name ?? '—')}</td>
          <td class="k">${esc(t('fields.verificationDate'))}</td><td>${esc(fmtDate(form?.verification_date))}</td></tr>
       <tr><td class="k">${esc(t('fields.defenseDate'))}</td><td>${esc(fmtDate(form?.defense_date))}</td>
           <td class="k">${esc(t('fields.status'))}</td><td>${esc(localizedStatus(form?.status ?? '—', t))}</td></tr>
      <tr><td class="k">${esc(t('fields.remarks'))}</td><td colspan="3">${esc(form?.remarks ?? '—')}</td></tr>
    </table>

    ${referees.length ? `
    <table class="data">
      <thead><tr><th style="width:6%">#</th><th>${esc(t('fields.referees'))}</th><th style="width:34%">${esc(t('fields.signature'))}</th></tr></thead>
      <tbody>${referees.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.supervisor_teacher?.name ?? r.name ?? '—')}</td><td></td></tr>`).join('')}</tbody>
    </table>` : ''}

    <div class="sign">
      <div class="col"><div class="line">${esc(t('fields.studentSignature'))}</div></div>
      <div class="col"><div class="line">${esc(t('fields.supervisorSignature'))}</div></div>
      <div class="col"><div class="line">${esc(t('fields.committeeSignature'))}</div></div>
    </div>
  `

  return shell({
    title: t('forms.verification.title'),
    subtitle: t('forms.verification.subtitle'),
    university: uni,
    langDir,
    body,
    generatedBy: `${t('forms.generatedBy')} ${t('app.short')}`,
    footerNote: t('forms.generatedOn') + ' ' + new Date().toLocaleString(),
    letterheadSub: t('forms.letterheadSub'),
  })
}

/** Open a print window with the given HTML and trigger the print dialog. */
/**
 * Open a print window with the given HTML and trigger the print dialog.
 * The 400ms delay lets the browser finish rendering the iframe before
 * the print dialog opens (otherwise it may print a blank page on slow
 * machines or large documents).
 */
export function openPrintWindow(html) {
  const w = window.open('', '_blank', 'width=920,height=780')
  if (!w) return false
  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 400)
  return true
}
