/**
 * Calendar utility — Gregorian, Solar Hijri (Shamsi / Jalali) and Lunar
 * Hijri (Qamari) conversions plus localized date formatting.
 *
 * The backend stores every date as a Gregorian 'YYYY-MM-DD' string; this
 * module only converts for *display* and for the date *picker* wheels.
 * Calendars:
 *   gregorian — proleptic Gregorian
 *   shamsi    — Solar Hijri (jalali-js algorithm, well-tested 1221..1633)
 *   qamari    — Lunar Hijri (arithmetic "civil" tabular calendar,
 *               epoch 1 Muharram 1 AH = JD 1948440)
 */

// ---------------------------------------------------------------------------
// Julian day number (proleptic Gregorian)
// ---------------------------------------------------------------------------

export function gregorianToJd(year, month, day) {
  const a = Math.floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  )
}

export function jdToGregorian(jd) {
  const a = jd + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((146097 * b) / 4)
  const d = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * d) / 4)
  const m = Math.floor((5 * e + 2) / 153)
  const day = e - Math.floor((153 * m + 2) / 5) + 1
  const month = m + 3 - 12 * Math.floor(m / 10)
  const year = 100 * b + d - 4800 + Math.floor(m / 10)
  return { year, month, day }
}

// ---------------------------------------------------------------------------
// Solar Hijri (Shamsi / Jalali) — jalaali-js algorithm
// ---------------------------------------------------------------------------

const JALALI_BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178]

// Truncating division/modulo — matches jalaali-js exactly (important for the
// negative k branch of jdToJalaali).
const div = (a, b) => ~~(a / b)
const mod = (a, b) => a - ~~(a / b) * b

function jalCal(jy) {
  const gy = jy + 621
  let leapJ = -14
  let jp = JALALI_BREAKS[0]
  let jump = 0
  let n = 0
  let i
  for (i = 1; i < JALALI_BREAKS.length; i += 1) {
    const jm = JALALI_BREAKS[i]
    jump = jm - jp
    if (jy < jm) break
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4)
    jp = jm
  }
  n = jy - jp
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4)
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150
  const march = 20 + leapJ - leapG
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33
  let leap = mod(mod(n + 1, 33) - 1, 4)
  if (leap === -1) leap = 4
  return { leap, gy, march }
}

export function jalaaliToJd(jy, jm, jd) {
  const r = jalCal(jy)
  return gregorianToJd(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1
}

export function jdToJalaali(jd) {
  // d2j from jalaali-js (https://github.com/jalaali/jalaali-js).
  const gy = jdToGregorian(jd).year
  let jy = gy - 621
  const r = jalCal(jy)
  const jdn1f = gregorianToJd(gy, 3, r.march)
  let k = jd - jdn1f
  if (k >= 0) {
    if (k <= 185) {
      // The first 6 months (each 31 days).
      return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 }
    }
    k -= 186
  } else {
    // Previous Jalaali year.
    jy -= 1
    k += 179
    if (r.leap === 1) k += 1
  }
  return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 }
}

export function isJalaaliLeapYear(jy) {
  return jalCal(jy).leap === 0
}

export function jalaaliMonthLength(jy, jm) {
  if (jm <= 6) return 31
  if (jm <= 11) return 30
  return isJalaaliLeapYear(jy) ? 30 : 29
}

// ---------------------------------------------------------------------------
// Lunar Hijri (Qamari) — arithmetic tabular calendar
// ---------------------------------------------------------------------------

const ISLAMIC_EPOCH = 1948440 // 1 Muharram 1 AH

function islamicLeapYear(iy) {
  return mod(14 + 11 * iy, 30) < 11
}

export function islamicToJd(iy, im, id) {
  return id + Math.ceil(29.5 * (im - 1)) + (iy - 1) * 354 + Math.floor((3 + 11 * iy) / 30) + ISLAMIC_EPOCH - 1
}

export function jdToIslamic(jd) {
  const iy = Math.floor((30 * (jd - ISLAMIC_EPOCH) + 10646) / 10631)
  const im = Math.min(12, Math.ceil((jd - (29 + islamicToJd(iy, 1, 1))) / 29.5) + 1)
  const id = jd - islamicToJd(iy, im, 1) + 1
  return { iy, im, id }
}

export function islamicMonthLength(iy, im) {
  if (im === 12) return islamicLeapYear(iy) ? 30 : 29
  return im % 2 === 1 ? 30 : 29
}

// ---------------------------------------------------------------------------
// Month names (en / fa / ps)
// ---------------------------------------------------------------------------

export const MONTHS = {
  gregorian: {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    enLong: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    fa: ['جنوری', 'فبروری', 'مارچ', 'اپریل', 'می', 'جون', 'جولای', 'اگست', 'سپتمبر', 'اکتوبر', 'نومبر', 'دسمبر'],
    ps: ['جنوري', 'فبروري', 'مارچ', 'اپريل', 'مۍ', 'جون', 'جولای', 'اګست', 'سپتمبر', 'اکتوبر', 'نومبر', 'ډسمبر'],
  },
  shamsi: {
    // Solar Hijri months (Dari spellings, as used by the institution).
    fa: ['حمل', 'ثور', 'جوزا', 'سرطان', 'اسد', 'سنبله', 'میزان', 'عقرب', 'قوس', 'جدی', 'دلو', 'حوت'],
    en: ['Hamal', 'Saur', 'Jawza', 'Saratan', 'Asad', 'Sunbula', 'Mizan', 'Aqrab', 'Qaws', 'Jadi', 'Dalw', 'Hut'],
    ps: ['وری', 'غویی', 'غبرګولی', 'چنګاښ', 'زمری', 'وږی', 'تله', 'لړم', 'ليندۍ', 'مرغومی', 'سلواغه', 'کب'],
  },
  qamari: {
    fa: ['محرم', 'صفر', 'ربیع الاول', 'ربیع الثانی', 'جمادی الاول', 'جمادی الثانی', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذی القعده', 'ذی الحجه'],
    en: ['Muharram', 'Safar', "Rabi' I", "Rabi' II", 'Jumada I', 'Jumada II', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu'l-Qi'dah", "Dhu'l-Hijjah"],
    ps: ['محرم', 'صفر', 'ربیع الاول', 'ربیع الثانی', 'جمادی الاول', 'جمادی الثانی', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذی القعده', 'ذی الحجه'],
  },
}

// ---------------------------------------------------------------------------
// Digits: Western → Eastern-Arabic (used for Dari / Pashto)
// ---------------------------------------------------------------------------

const EASTERN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

export function toEasternArabic(value) {
  return String(value).replace(/\d/g, (d) => EASTERN_DIGITS[Number(d)])
}

export function toLocalDigits(value, lang) {
  return lang === 'en' ? String(value) : toEasternArabic(value)
}

// ---------------------------------------------------------------------------
// Unified calendar helpers
// ---------------------------------------------------------------------------

export const CALENDAR_KEYS = ['gregorian', 'shamsi', 'qamari']

/** Resolve a raw preference ('auto' | calendar key) for a language. */
export function resolveCalendar(pref, lang) {
  if (pref && pref !== 'auto' && CALENDAR_KEYS.includes(pref)) return pref
  return lang === 'en' ? 'gregorian' : 'shamsi'
}

/** Parse a Gregorian date value ('YYYY-MM-DD' or Date) into local parts. */
export function parseGregorian(value) {
  if (!value) return null
  let y
  let m
  let d
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    ;[y, m, d] = value.split('-').map(Number)
  } else {
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return null
    y = date.getFullYear()
    m = date.getMonth() + 1
    d = date.getDate()
  }
  if (!y || !m || !d) return null
  return { year: y, month: m, day: d }
}

export function gregorianToIso(g) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${g.year}-${pad(g.month)}-${pad(g.day)}`
}

/** Convert Gregorian parts to the parts of the given calendar. */
export function toCalendarParts(g, calendar) {
  const jd = gregorianToJd(g.year, g.month, g.day)
  if (calendar === 'shamsi') {
    const { jy, jm, jd: day } = jdToJalaali(jd)
    return { year: jy, month: jm, day }
  }
  if (calendar === 'qamari') {
    const { iy, im, id } = jdToIslamic(jd)
    return { year: iy, month: im, day: id }
  }
  return { year: g.year, month: g.month, day: g.day }
}

/** Convert parts of the given calendar back to Gregorian parts. */
export function fromCalendarParts(parts, calendar) {
  if (calendar === 'shamsi') {
    return jdToGregorian(jalaaliToJd(parts.year, parts.month, Math.min(parts.day, jalaaliMonthLength(parts.year, parts.month))))
  }
  if (calendar === 'qamari') {
    return jdToGregorian(islamicToJd(parts.year, parts.month, Math.min(parts.day, islamicMonthLength(parts.year, parts.month))))
  }
  const days = new Date(parts.year, parts.month, 0).getDate()
  return { year: parts.year, month: parts.month, day: Math.min(parts.day, days) }
}

export function calendarMonthLength(calendar, year, month) {
  if (calendar === 'shamsi') return jalaaliMonthLength(year, month)
  if (calendar === 'qamari') return islamicMonthLength(year, month)
  return new Date(year, month, 0).getDate()
}

/**
 * Convert a Gregorian year to the year in `calendar`. Uses a fixed
 * reference date (1 July of the Gregorian year — safely inside the calendar
 * year it maps to), so the mapping is deterministic and strictly increasing.
 * Used by the year-only picker (graduation year).
 */
export function gregorianYearToCalendar(year, calendar) {
  if (calendar === 'shamsi') return jdToJalaali(gregorianToJd(year, 7, 1)).jy
  if (calendar === 'qamari') return jdToIslamic(gregorianToJd(year, 7, 1)).iy
  return year
}

/**
 * Convert a year of `calendar` back to the Gregorian year stored by the
 * app — the exact inverse of gregorianYearToCalendar. Shamsi/Qamari years
 * start mid-Gregorian-year, so the matching Gregorian year is the one whose
 * 1 July reference falls inside the calendar year (found by a bounded
 * correction, since the conversion is monotonic and bijective over the
 * supported range).
 */
export function calendarYearToGregorian(year, calendar) {
  if (calendar === 'shamsi') return jdToGregorian(jalaaliToJd(year, 1, 1)).year
  if (calendar === 'qamari') {
    let gy = jdToGregorian(Math.floor(islamicToJd(year, 1, 1) + 180)).year
    while (gregorianYearToCalendar(gy, calendar) < year) gy += 1
    while (gregorianYearToCalendar(gy, calendar) > year) gy -= 1
    return gy
  }
  return year
}

/** Localized month name (short form, used in the picker wheel). */
export function calendarMonthName(calendar, lang, month) {
  const list = MONTHS[calendar]?.[lang] ?? MONTHS[calendar]?.en ?? []
  return list[month - 1] ?? String(month)
}

/**
 * Localized date string for a Gregorian value, rendered in `calendar` for
 * language `lang`. Formats:
 *   en + gregorian → "Aug 12, 2026"
 *   fa/ps + any    → "۱۲ اسد ۱۴۰۵" (day, month name, year — Eastern digits)
 *   en + shamsi    → "21 Asad 1405"
 *   en + qamari    → "28 Safar 1448"
 */
export function formatCalendarDate(value, calendar, lang) {
  const g = parseGregorian(value)
  if (!g) return '—'
  const parts = toCalendarParts(g, calendar)
  const digits = (n) => toLocalDigits(n, lang)
  if (calendar !== 'gregorian' || lang !== 'en') {
    return `${digits(parts.day)} ${calendarMonthName(calendar, lang, parts.month)} ${digits(parts.year)}`
  }
  return `${MONTHS.gregorian.en[parts.month - 1]} ${parts.day}, ${parts.year}`
}
