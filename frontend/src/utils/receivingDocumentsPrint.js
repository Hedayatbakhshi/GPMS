/**
 * FR — Receiving Documents print form (ضمیمه شماره (6)).
 *
 * Reproduction of public/ضمیمه شماره 6.docx. No extra fields, no i18n.
 *
 * doc: payload from GET /receiving-documents/{id} (show).
 */

import { parseGregorian, toCalendarParts } from './calendars'
import { formatSupervisorName } from './formatters'
import { printFontCss, PRINT_FONT_STACK } from './printFonts'

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

let lastPrintWindow = null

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
  // Wait for the embedded print font too, or the saved PDF keeps the fallback.
  const fontsDone = Promise.resolve(doc.fonts?.ready).catch(() => {})
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000))
  Promise.race([Promise.all([imagesDone, fontsDone]), timeout]).then(finish)
}

export function openPrintWindow(html) {
  const features = 'popup=yes,width=880,height=1120,resizable=yes,scrollbars=yes'
  let w = lastPrintWindow && !lastPrintWindow.closed ? lastPrintWindow : window.open('', 'gpms-print', features)
  if (!w) return false
  lastPrintWindow = w
  w.document.open()
  w.document.write(html)
  w.document.close()
  const head = w.document.head
  if (head && !head.querySelector('link[rel="icon"]')) {
    const link = head.ownerDocument.createElement('link')
    link.rel = 'icon'
    link.href = 'data:,'
    head.appendChild(link)
  }
  w.opener?.focus?.()
  w.focus()
  if (w._printTimer) clearTimeout(w._printTimer)
  w._printTimer = setTimeout(() => printWhenReady(w), 400)
  return true
}

export function buildReceivingDocumentPrintHtml(doc) {
  const sp = doc?.student_program ?? {}
  const student = sp?.student ?? {}
  const studentFullName = [student?.name, student?.last_name].filter(Boolean).join(' ')
  const topic = sp?.suggested_topic ?? {}
  const dept = sp?.department ?? {}
  const faculty = dept?.faculty ?? {}
  const university = faculty?.university ?? {}

  const teacher = doc?.teacher ?? {}

  // User's preferred calendar (matches LanguageContext behaviour).
  const lang = typeof window !== 'undefined' ? localStorage.getItem('gpms_lang') || 'en' : 'en'
  const calendar = lang === 'fa' ? 'shamsi' : lang === 'ps' ? 'qamari' : 'shamsi'
  const CALENDAR_SUFFIX = { shamsi: 'هـ. ش', qamari: 'هـ. ق', gregorian: 'م' }

  function fmtDate(dateStr) {
    if (!dateStr) return ''
    const g = parseGregorian(dateStr)
    if (!g) return ''
    const p = toCalendarParts(g, calendar)
    const pad = (n) => String(n).padStart(2, '0')
    return `${p.year}/${pad(p.month)}/${pad(p.day)}`
  }

  const thesisTitle = topic?.topic_name ?? sp?.thesis_topic ?? ''

  // Signature date — auto-fill with today if blank
  const todayStr = new Date().toLocaleDateString('en-CA') // YYYY-MM-DD

  // The two library boxes are filled from the document-approval records:
  // each approval names a librarian and an approval date for one library
  // (faculty-type goes to کتابخانه پوهنځی, university-type to پوهنتون).
  const approvals = doc?.approvals ?? []
  const facultyApproval = approvals.find((a) => a.library?.library_type === 'faculty')
  const universityApproval = approvals.find((a) => a.library?.library_type === 'university')

  function approvalRow(approval, nameLabel, signLabel) {
    const name = esc(approval?.librarian?.librarian_name ?? '')
    const date = approval?.approval_date
      ? `${esc(fmtDate(approval.approval_date))} ${CALENDAR_SUFFIX[calendar]}`
      : ''
    return `
      <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">${nameLabel}: ${name}</div>
      <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">${signLabel}:</div>
      <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">تاریخ: ${date}</div>`
  }

  const body = `
    <div style="text-align:center;font-size:15px;font-weight:700;color:#0f172a;margin:0 0 14px">
      ضمیمه شماره (6) سند بدست آوردن گزارش تأییدی پروژه تحقیقی تیزس/ دیزرتیشن
    </div>

    <table style="width:100%;border-collapse:collapse;margin-bottom:14px">
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#eef2ff;font-weight:700;color:#3730a3;font-size:12.5px;width:26%">اسم محصل/ اسکالر</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-size:12.5px">${esc(student?.name ?? '')}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#eef2ff;font-weight:700;color:#3730a3;font-size:12.5px">اسم استاد رهنما</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-size:12.5px">${esc(formatSupervisorName(teacher) || formatSupervisorName(sp?.supervisor_teacher) || '')}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#eef2ff;font-weight:700;color:#3730a3;font-size:12.5px">دیپارتمنت</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-size:12.5px">${esc(dept?.department_name ?? '')}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#eef2ff;font-weight:700;color:#3730a3;font-size:12.5px">پوهنځی</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-size:12.5px">${esc(faculty?.faculty_name ?? '')}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#eef2ff;font-weight:700;color:#3730a3;font-size:12.5px">پوهنتون</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-size:12.5px">${esc(university?.university_name ?? '')}</td>
      </tr>
      <tr>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;background:#eef2ff;font-weight:700;color:#3730a3;font-size:12.5px">عنوان تیرس/ دیزرتیشن</td>
        <td style="padding:6px 10px;border:1px solid #cbd5e1;font-size:12.5px">${esc(thesisTitle)}</td>
      </tr>
    </table>

    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;margin:14px 0 6px;padding:10px 12px;font-size:13px;line-height:1.9;color:#000;font-weight:700">
      بدین وسیله تأیید میشود که اینجانب (${Array(50).fill('&nbsp;').join('')})
      از محترم(${esc(studentFullName ?? '')}) دارنده مشخصات فوق، یک کاپی از گزارش چاپ شده( تیزس/ دیزرتیشن) و یک کاپی سافت pdf/word
      را دریافت کردم.
    </div>

    <table style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <tr>
        <td style="padding:6px 12px;font-size:12.5px;width:50%;vertical-align:top;border-right:2px solid #cbd5e1">
          <div style="background:#eef2ff;color:#3730a3;font-weight:700;text-align:center;margin-bottom:6px;border-radius:6px;padding:6px 0;font-size:12.5px">استاد رهنما</div>
          <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">اسم: ${esc(formatSupervisorName(teacher) || formatSupervisorName(sp?.supervisorTeacher) || '')}</div>
          <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">امضا:</div>
          <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">تاریخ: ${esc(fmtDate(doc?.received_date))}${fmtDate(doc?.received_date) ? ' ' + CALENDAR_SUFFIX[calendar] : ''}</div>
        </td>
        <td style="padding:6px 12px;font-size:12.5px;width:50%;vertical-align:top">
          <div style="background:#eef2ff;color:#3730a3;font-weight:700;text-align:center;margin-bottom:6px;border-radius:6px;padding:6px 0;font-size:12.5px">آمریت دیپارتمنت</div>
          <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">اسم:</div>
          <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">امضا:</div>
          <div style="background:#f8fafc;margin-bottom:4px;border-radius:6px;padding:8px 6px;border:1px solid #e2e8f0;font-size:12px">تاریخ:</div>
        </td>
      </tr>
      <tr>
        <td style="padding:6px 12px;font-size:12.5px;width:50%;vertical-align:top;border-right:2px solid #cbd5e1;border-top:1px solid #e2e8f0">
          <div style="background:#eef2ff;color:#3730a3;font-weight:700;text-align:center;margin-bottom:6px;border-radius:6px;padding:6px 0;font-size:12.5px">کتابخانه پوهنځی</div>
          ${approvalRow(facultyApproval, 'اسم', 'امضا')}
        </td>
        <td style="padding:6px 12px;font-size:12.5px;width:50%;vertical-align:top;border-top:1px solid #e2e8f0">
          <div style="background:#eef2ff;color:#3730a3;font-weight:700;text-align:center;margin-bottom:6px;border-radius:6px;padding:6px 0;font-size:12.5px">کتابخانه پوهنتون</div>
          ${approvalRow(universityApproval, 'اسم', 'امضای آمر')}
        </td>
      </tr>
    </table>
  `

  return `<!doctype html>
<html dir="rtl">
<head>
<meta charset="utf-8">
<title>ضمیمه شماره (6) سند بدست آوردن گزارش تأییدی پروژه تحقیقی تیزس/ دیزرتیشن</title>
<style>${printFontCss()}
  @page { size: A4 portrait; margin: 15mm 15mm; }
  * { box-sizing: border-box; }
  body {
    font-family: ${PRINT_FONT_STACK};
    margin: 0; background: #eef1f5; color: #111827; direction: rtl;
  }
  .page {
    width: 210mm; min-height: 297mm; margin: 8mm auto; background: #fff;
    padding: 16mm 18mm; box-shadow: 0 2px 12px rgba(0,0,0,.15);
  }
  @media print {
    body { background: #fff; }
    .page { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; }
  }
</style>
</head>
<body>
<div class="page">
  ${body}
</div>
</body>
</html>`
}
