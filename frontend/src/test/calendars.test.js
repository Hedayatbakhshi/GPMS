import { describe, expect, it } from 'vitest'
import {
  gregorianToJd,
  jdToGregorian,
  jalaaliToJd,
  jdToJalaali,
  islamicToJd,
  jdToIslamic,
  isJalaaliLeapYear,
  jalaaliMonthLength,
  islamicMonthLength,
  formatCalendarDate,
  parseGregorian,
  toCalendarParts,
  fromCalendarParts,
  resolveCalendar,
  calendarMonthLength,
  gregorianYearToCalendar,
  calendarYearToGregorian,
} from '../utils/calendars'

describe('gregorian <-> julian day', () => {
  it('matches the epoch 2000-01-01 = JD 2451545', () => {
    expect(gregorianToJd(2000, 1, 1)).toBe(2451545)
    expect(jdToGregorian(2451545)).toEqual({ year: 2000, month: 1, day: 1 })
  })

  it('round-trips dates', () => {
    const cases = [
      [2026, 8, 12],
      [1986, 2, 25],
      [622, 7, 19],
      [2024, 2, 29],
    ]
    for (const [y, m, d] of cases) {
      expect(jdToGregorian(gregorianToJd(y, m, d))).toEqual({ year: y, month: m, day: d })
    }
  })
})

describe('solar hijri (shamsi)', () => {
  it('matches the jalaali-js documented anchors', () => {
    // toJalaali(1986, 2, 25) === { jy: 1364, jm: 12, jd: 6 }
    expect(jdToJalaali(gregorianToJd(1986, 2, 25))).toEqual({ jy: 1364, jm: 12, jd: 6 })
    // toGregorian(1364, 12, 6) === { gy: 1986, gm: 2, gd: 25 }
    expect(jdToGregorian(jalaaliToJd(1364, 12, 6))).toEqual({ year: 1986, month: 2, day: 25 })
  })

  it('starts Nowruz on the right Gregorian day', () => {
    expect(jdToJalaali(gregorianToJd(2026, 3, 21))).toEqual({ jy: 1405, jm: 1, jd: 1 })
    expect(jdToJalaali(gregorianToJd(2024, 3, 20))).toEqual({ jy: 1403, jm: 1, jd: 1 })
  })

  it('round-trips every day of a sample year', () => {
    // Every day of 1405 should map back to the same Gregorian date.
    for (let jd = gregorianToJd(2026, 3, 21); jd < gregorianToJd(2027, 3, 21); jd += 1) {
      const { jy, jm, jd: day } = jdToJalaali(jd)
      expect(jdToGregorian(jalaaliToJd(jy, jm, day))).toEqual(jdToGregorian(jd))
    }
  })

  it('knows the leap-year pattern (jalaali-js test suite)', () => {
    expect(isJalaaliLeapYear(1393)).toBe(false)
    expect(isJalaaliLeapYear(1394)).toBe(false)
    expect(isJalaaliLeapYear(1403)).toBe(true)
    expect(isJalaaliLeapYear(1418)).toBe(false)
  })

  it('computes month lengths', () => {
    expect(jalaaliMonthLength(1403, 1)).toBe(31)
    expect(jalaaliMonthLength(1403, 7)).toBe(30)
    expect(jalaaliMonthLength(1403, 12)).toBe(30) // leap Esfand
    expect(jalaaliMonthLength(1404, 12)).toBe(29)
  })
})

describe('lunar hijri (qamari)', () => {
  it('starts at 1 Muharram 1 AH = 622-07-19 (JD 1948440)', () => {
    expect(gregorianToJd(622, 7, 19)).toBe(1948440)
    expect(jdToIslamic(1948440)).toEqual({ iy: 1, im: 1, id: 1 })
  })

  it('matches known tabular-calendar dates', () => {
    // 1 Muharram 1445 = 2023-07-19 in the arithmetic calendar.
    expect(jdToIslamic(gregorianToJd(2023, 7, 19))).toEqual({ iy: 1445, im: 1, id: 1 })
    expect(jdToGregorian(islamicToJd(1445, 1, 1))).toEqual({ year: 2023, month: 7, day: 19 })
    // 1 Ramadan 1444 = 2023-03-23.
    expect(jdToIslamic(gregorianToJd(2023, 3, 23))).toEqual({ iy: 1444, im: 9, id: 1 })
  })

  it('round-trips dates', () => {
    for (let jd = gregorianToJd(2020, 1, 1); jd <= gregorianToJd(2030, 12, 31); jd += 1) {
      const { iy, im, id } = jdToIslamic(jd)
      expect(jdToGregorian(islamicToJd(iy, im, id))).toEqual(jdToGregorian(jd))
    }
  })

  it('computes month lengths (alternating 30/29, 12th by leap year)', () => {
    expect(islamicMonthLength(1445, 1)).toBe(30)
    expect(islamicMonthLength(1445, 2)).toBe(29)
    expect(islamicMonthLength(1445, 12)).toBe(30)
    expect(islamicMonthLength(1446, 12)).toBe(29)
  })
})

describe('parseGregorian', () => {
  it('parses YYYY-MM-DD strings and Date objects, rejects junk', () => {
    expect(parseGregorian('2026-08-12')).toEqual({ year: 2026, month: 8, day: 12 })
    expect(parseGregorian(null)).toBeNull()
    expect(parseGregorian('nonsense')).toBeNull()
  })
})

describe('calendar parts helpers', () => {
  it('converts to and from each calendar', () => {
    const g = { year: 2026, month: 8, day: 12 }
    for (const cal of ['gregorian', 'shamsi', 'qamari']) {
      const parts = toCalendarParts(g, cal)
      expect(fromCalendarParts(parts, cal)).toEqual(g)
    }
  })

  it('clamps out-of-range days when converting back', () => {
    // 31 Esfand does not exist in the common year 1404 → clamps to 29.
    expect(fromCalendarParts({ year: 1404, month: 12, day: 31 }, 'shamsi')).toEqual({
      year: 2026,
      month: 3,
      day: 20,
    })
  })

  it('resolves the auto preference by language', () => {
    expect(resolveCalendar('auto', 'en')).toBe('gregorian')
    expect(resolveCalendar('auto', 'fa')).toBe('shamsi')
    expect(resolveCalendar('auto', 'ps')).toBe('shamsi')
    expect(resolveCalendar('qamari', 'en')).toBe('qamari')
    expect(resolveCalendar('bogus', 'fa')).toBe('shamsi')
  })

  it('computes month lengths for the picker', () => {
    expect(calendarMonthLength('gregorian', 2024, 2)).toBe(29)
    expect(calendarMonthLength('shamsi', 1403, 12)).toBe(30)
    expect(calendarMonthLength('qamari', 1445, 12)).toBe(30)
  })
})

describe('year conversion (year-only picker)', () => {
  it('converts Gregorian years into each calendar', () => {
    expect(gregorianYearToCalendar(2026, 'gregorian')).toBe(2026)
    expect(gregorianYearToCalendar(2026, 'shamsi')).toBe(1405)
    expect(gregorianYearToCalendar(2026, 'qamari')).toBe(1448)
    expect(gregorianYearToCalendar(2000, 'shamsi')).toBe(1379)
  })

  it('round-trips every year in the supported range', () => {
    for (let gy = 1990; gy <= 2100; gy += 1) {
      for (const cal of ['gregorian', 'shamsi', 'qamari']) {
        expect(calendarYearToGregorian(gregorianYearToCalendar(gy, cal), cal)).toBe(gy)
      }
    }
  })

  it('maps known calendar years back to Gregorian', () => {
    expect(calendarYearToGregorian(1405, 'shamsi')).toBe(2026)
    expect(calendarYearToGregorian(1448, 'qamari')).toBe(2026)
    expect(calendarYearToGregorian(2026, 'gregorian')).toBe(2026)
  })
})

describe('formatCalendarDate', () => {
  it('formats English Gregorian as "Aug 12, 2026"', () => {
    expect(formatCalendarDate('2026-08-12', 'gregorian', 'en')).toBe('Aug 12, 2026')
  })

  it('formats Solar Hijri with Dari month names and Eastern digits', () => {
    expect(formatCalendarDate('2026-08-12', 'shamsi', 'fa')).toBe('۲۱ اسد ۱۴۰۵')
  })

  it('formats Solar Hijri in Pashto month names', () => {
    expect(formatCalendarDate('2026-08-12', 'shamsi', 'ps')).toBe('۲۱ زمری ۱۴۰۵')
  })

  it('formats Solar Hijri in English transliteration', () => {
    expect(formatCalendarDate('1986-02-25', 'shamsi', 'en')).toBe('6 Hut 1364')
  })

  it('formats Lunar Hijri in all languages', () => {
    expect(formatCalendarDate('2026-08-12', 'qamari', 'en')).toBe('27 Safar 1448')
    expect(formatCalendarDate('2026-08-12', 'qamari', 'fa')).toBe('۲۷ صفر ۱۴۴۸')
  })

  it('formats Gregorian for Dari with Eastern digits', () => {
    expect(formatCalendarDate('2026-08-12', 'gregorian', 'fa')).toBe('۱۲ اگست ۲۰۲۶')
  })

  it('falls back to a dash for missing values', () => {
    expect(formatCalendarDate(null, 'shamsi', 'fa')).toBe('—')
  })
})
