import { describe, expect, it } from 'vitest'
import { trendAxisLabels } from '../utils/trendLabels'

const t = (k) => k

describe('trendAxisLabels', () => {
  it('labels daily buckets with translated weekday names', () => {
    // 2026-09-13 is a Sunday, 2026-09-19 a Saturday.
    const dates = ['2026-09-13', '2026-09-14', '2026-09-19']
    expect(trendAxisLabels({ dates, granularity: 'day' }, { calendar: 'gregorian', lang: 'en', t }))
      .toEqual(['dash.weekdaySun', 'dash.weekdayMon', 'dash.weekdaySat'])
  })

  it('labels weekly buckets as day + month in the active calendar', () => {
    const dates = ['2026-09-19']
    expect(trendAxisLabels({ dates, granularity: 'week' }, { calendar: 'gregorian', lang: 'en', t })).toEqual(['19 Sep'])
    // 2026-09-19 = 28 Sunbula 1405 (Shamsi), Eastern digits for Dari.
    expect(trendAxisLabels({ dates, granularity: 'week' }, { calendar: 'shamsi', lang: 'fa', t })).toEqual(['۲۸ سنبله'])
  })

  it('labels monthly buckets with the month name, adding the year only when the range spans years', () => {
    const oneYear = ['2026-07-31', '2026-08-31', '2026-09-19']
    expect(trendAxisLabels({ dates: oneYear, granularity: 'month' }, { calendar: 'gregorian', lang: 'en', t }))
      .toEqual(['Jul', 'Aug', 'Sep'])

    const twoYears = ['2025-12-31', '2026-01-31']
    expect(trendAxisLabels({ dates: twoYears, granularity: 'month' }, { calendar: 'gregorian', lang: 'en', t }))
      .toEqual(['Dec 25', 'Jan 26'])
  })

  it('labels yearly buckets with the calendar year', () => {
    const dates = ['2024-12-31', '2025-12-31']
    expect(trendAxisLabels({ dates, granularity: 'year' }, { calendar: 'gregorian', lang: 'en', t })).toEqual(['2024', '2025'])
    // Dec 31 falls in Shamsi 1403 / 1404 respectively.
    expect(trendAxisLabels({ dates, granularity: 'year' }, { calendar: 'shamsi', lang: 'fa', t })).toEqual(['۱۴۰۳', '۱۴۰۴'])
  })

  it('falls back to the API labels when no dates are present (legacy cache)', () => {
    expect(trendAxisLabels({ labels: ['W1', 'W2'] }, { calendar: 'gregorian', lang: 'en', t })).toEqual(['W1', 'W2'])
    expect(trendAxisLabels({}, { calendar: 'gregorian', lang: 'en', t })).toEqual([])
  })
})
