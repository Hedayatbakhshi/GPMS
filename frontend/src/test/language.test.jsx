import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LanguageProvider, useLanguage } from '../context/LanguageContext'

function Probe() {
  const { lang, setLang, t, dir } = useLanguage()
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="dir">{dir}</span>
      <span data-testid="short">{t('app.short')}</span>
      <span data-testid="students">{t('nav.students')}</span>
      <span data-testid="missing">{t('no.such.key')}</span>
      <button onClick={() => setLang('en')}>EN</button>
      <button onClick={() => setLang('ps')}>PS</button>
    </div>
  )
}

function renderProbe() {
  return render(
    <LanguageProvider>
      <Probe />
    </LanguageProvider>,
  )
}

describe('LanguageContext', () => {
  it('defaults to Dari (fa) with an RTL document', () => {
    renderProbe()
    expect(screen.getByTestId('lang')).toHaveTextContent('fa')
    expect(screen.getByTestId('dir')).toHaveTextContent('rtl')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('fa')
    expect(localStorage.getItem('gpms_lang')).toBe('fa')
  })

  it('translates known keys and falls back to the key itself for unknown ones', () => {
    renderProbe()
    expect(screen.getByTestId('short')).toHaveTextContent('GPMS')
    expect(screen.getByTestId('missing')).toHaveTextContent('no.such.key')
  })

  it('switches to English (ltr) and translates UI strings', async () => {
    const user = userEvent.setup()
    renderProbe()

    await user.click(screen.getByRole('button', { name: 'EN' }))

    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByTestId('dir')).toHaveTextContent('ltr')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByTestId('students')).toHaveTextContent('Students')
    expect(localStorage.getItem('gpms_lang')).toBe('en')
  })

  it('switches to Pashto (ps) back to RTL', async () => {
    const user = userEvent.setup()
    renderProbe()

    await user.click(screen.getByRole('button', { name: 'PS' }))

    expect(screen.getByTestId('lang')).toHaveTextContent('ps')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ps')
    expect(localStorage.getItem('gpms_lang')).toBe('ps')
  })

  it('respects a saved language preference', () => {
    localStorage.setItem('gpms_lang', 'en')
    renderProbe()
    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByTestId('dir')).toHaveTextContent('ltr')
  })
})
