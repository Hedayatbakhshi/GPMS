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

  it('formats dates with the English short format', () => {
    renderFor('en')
    expect(screen.getByTestId('date').textContent).toContain('Aug')
  })

  it('formats dates with Persian numerals and month names in Dari', () => {
    renderFor('fa')
    expect(screen.getByTestId('date').textContent).toContain('۲۰۲۶')
  })

  it('falls back gracefully for missing values', () => {
    renderFor('en')
    expect(screen.getByTestId('no-date').textContent).toBe('—')
    expect(screen.getByTestId('no-num').textContent).toBe('EMPTY')
  })
})
