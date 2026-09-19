import { calendarMonthName, parseGregorian, toCalendarParts, toLocalDigits } from './calendars'

// Weekday keys indexed by JS Date#getDay() (0 = Sunday).
const WEEKDAY_KEYS = [
  'dash.weekdaySun', 'dash.weekdayMon', 'dash.weekdayTue', 'dash.weekdayWed',
  'dash.weekdayThu', 'dash.weekdayFri', 'dash.weekdaySat',
]

/**
 * Build the X-axis labels for the trend chart from the bucket end-dates.
 *
 * The API sends `dates` (ISO 'YYYY-MM-DD', one per bucket) and a
 * `granularity`; the label for each bucket is rendered in the user's
 * calendar and language:
 *   day   → weekday name         (Sat / شنبه)
 *   week  → day + month          (12 Asad / ۱۲ اسد)
 *   month → month name           (Mizan / میزان); the year is appended when
 *           the series spans more than one calendar year
 *   year  → calendar year        (1404 / ۱۴۰۴)
 *
 * Falls back to the API's English `labels` when no dates are available
 * (older cached payloads).
 */
export function trendAxisLabels({ dates, labels, granularity }, { calendar, lang, t }) {
  if (!Array.isArray(dates) || dates.length === 0) return Array.isArray(labels) ? labels : []

  const parts = dates.map((iso) => {
    const g = parseGregorian(iso)
    return g ? { g, c: toCalendarParts(g, calendar) } : null
  })
  const digits = (n) => toLocalDigits(n, lang)

  if (granularity === 'day') {
    return parts.map((p, i) => {
      if (!p) return labels?.[i] ?? ''
      const dow = new Date(p.g.year, p.g.month - 1, p.g.day).getDay()
      return t(WEEKDAY_KEYS[dow])
    })
  }
  if (granularity === 'week') {
    return parts.map((p, i) => (p ? `${digits(p.c.day)} ${calendarMonthName(calendar, lang, p.c.month)}` : labels?.[i] ?? ''))
  }
  if (granularity === 'year') {
    return parts.map((p, i) => (p ? digits(p.c.year) : labels?.[i] ?? ''))
  }
  // month (default)
  const years = new Set(parts.filter(Boolean).map((p) => p.c.year))
  const withYear = years.size > 1
  return parts.map((p, i) => {
    if (!p) return labels?.[i] ?? ''
    const name = calendarMonthName(calendar, lang, p.c.month)
    return withYear ? `${name} ${digits(String(p.c.year).slice(-2))}` : name
  })
}
