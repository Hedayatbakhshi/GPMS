import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LanguageProvider, useLanguage } from '../context/LanguageContext'

function Probe() {
  const { formatNumber, formatDate } = useLanguage()
  return (
    <>
      <span data-testid="num">{formatNumber(1234)}</span>
      <span data-testid="date">{formatDate('2026-08-12')}</span>
      <span data-testid="no-date">{formatDate(null)}</span>
      <span data-testid="no-num">{formatNumber(undefined) ?? 'EMPTY'}</span>
    </>
  )
}

function renderFor(lang) {
  localStorage.setItem('gpms_lang', lang)
  return render(
    <LanguageProvider>
      <Probe />
    </LanguageProvider>,
  )
}

describe('locale-aware numbers & dates', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('formats numbers with Western digits and separators in English', () => {
    renderFor('en')
    expect(screen.getByTestId('num').textContent).toBe('1,234')
  })

  it('formats numbers with Eastern-Arabic numerals in Dari', () => {
    renderFor('fa')
    const out = screen.getByTestId('num').textContent
    expect(out).not.toBe('1,234')
    expect(out).toMatch(/[۰-۹]/)
  })

  it('formats numbers with Eastern-Arabic numerals in Pashto', () => {
    renderFor('ps')
    const out = screen.getByTestId('num').textContent
    expect(out).not.toBe('1,234')
    expect(out).toMatch(/[۰-۹]/)
  })

  it('formats dates with the English short format (Gregorian auto)', () => {
    renderFor('en')
    expect(screen.getByTestId('date').textContent).toContain('Aug')
  })

  it('formats dates in Solar Hijri with Persian numerals in Dari (auto)', () => {
    renderFor('fa')
    const out = screen.getByTestId('date').textContent
    expect(out).toContain('اسد') // 21 Asad 1405
    expect(out).toContain('۱۴۰۵')
  })

  it('formats dates in Solar Hijri with Pashto month names (auto)', () => {
    renderFor('ps')
    const out = screen.getByTestId('date').textContent
    expect(out).toContain('زمری') // 21 Zmaray 1405
  })

  it('honours a forced Gregorian calendar preference', () => {
    localStorage.setItem('gpms_calendar', 'gregorian')
    renderFor('fa')
    const out = screen.getByTestId('date').textContent
    expect(out).toContain('اگست') // Gregorian month name, Dari spelling
    expect(out).toContain('۲۰۲۶')
  })

  it('honours a forced Lunar Hijri (Qamari) calendar preference', () => {
    localStorage.setItem('gpms_calendar', 'qamari')
    renderFor('en')
    expect(screen.getByTestId('date').textContent).toContain('Safar')
  })

  it('falls back gracefully for missing values', () => {
    renderFor('en')
    expect(screen.getByTestId('no-date').textContent).toBe('—')
    expect(screen.getByTestId('no-num').textContent).toBe('EMPTY')
  })
})
