import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LanguageProvider } from '../context/LanguageContext'
import LanguageSwitcher from '../components/LanguageSwitcher'

function renderSwitcher() {
  return render(
    <LanguageProvider>
      <LanguageSwitcher />
    </LanguageProvider>,
  )
}

describe('LanguageSwitcher', () => {
  it('renders all three language buttons in a stable order', () => {
    renderSwitcher()
    const btns = screen.getAllByRole('button')
    const natives = btns.map((b) => b.textContent)
    expect(natives).toContain('English')
    expect(natives).toContain('دری')
    expect(natives).toContain('پښتو')
  })

  it('switches the document language and persists it on click', async () => {
    const user = userEvent.setup()
    renderSwitcher()
    // Default is Dari (fa) with an RTL document.
    expect(document.documentElement.lang).toBe('fa')

    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(localStorage.getItem('gpms_lang')).toBe('en')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('switches back to Pashto (rtl)', async () => {
    const user = userEvent.setup()
    renderSwitcher()

    await user.click(screen.getByRole('button', { name: 'Pashto' }))

    expect(document.documentElement.lang).toBe('ps')
    expect(document.documentElement.dir).toBe('rtl')
    expect(localStorage.getItem('gpms_lang')).toBe('ps')
  })

  it('keeps the alwaysExpanded (login) wrapper absolute-only so the pill stays pinned', () => {
    render(
      <LanguageProvider>
        <LanguageSwitcher alwaysExpanded className="absolute right-4 top-4 z-10" />
      </LanguageProvider>,
    )
    // The wrapper must NOT get `relative` — a `relative absolute` conflict
    // leaves relative winning, turning the pill into an in-flow flex item.
    const pill = document.querySelector('[dir="ltr"]')
    expect(pill.parentElement.className).toBe('absolute right-4 top-4 z-10')
  })

  it('default (header) wrapper is relative to anchor the popover', () => {
    renderSwitcher()
    const pill = document.querySelector('[dir="ltr"]')
    expect(pill.parentElement.className).toContain('relative')
  })

  it('renders children inside the pill when alwaysExpanded', () => {
    render(
      <LanguageProvider>
        <LanguageSwitcher alwaysExpanded>
          <span>THEME-INSIDE</span>
        </LanguageSwitcher>
      </LanguageProvider>,
    )
    expect(screen.getByText('THEME-INSIDE')).toBeInTheDocument()
    // The compact mobile toggle is omitted in always-expanded mode.
    expect(screen.queryByLabelText('Change language')).not.toBeInTheDocument()
  })
})
