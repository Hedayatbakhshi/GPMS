import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LanguageProvider } from '../context/LanguageContext'
import WheelDatePicker from '../components/WheelDatePicker'

function renderPicker({ value = '2026-08-12', lang = 'en', onClose, onChange } = {}) {
  const close = onClose ?? vi.fn()
  const change = onChange ?? vi.fn()
  localStorage.setItem('gpms_lang', lang)
  render(
    <LanguageProvider>
      <WheelDatePicker open value={value} onClose={close} onChange={change} />
    </LanguageProvider>,
  )
  return { onClose: close, onChange: change }
}

describe('WheelDatePicker calendar toggle', () => {
  it('offers the four calendar choices', () => {
    renderPicker()
    for (const name of ['Auto', 'Gregorian', 'Solar Hijri', 'Lunar Hijri']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
  })

  it('defaults to Gregorian for English (auto by language)', () => {
    renderPicker()
    expect(screen.getByText('Aug 12, 2026')).toBeInTheDocument()
  })

  it('defaults to Solar Hijri for Dari (auto by language)', () => {
    renderPicker({ lang: 'fa' })
    expect(screen.getByText('۲۱ اسد ۱۴۰۵')).toBeInTheDocument()
  })

  it('switches to Solar Hijri, updates the wheels and persists the preference', async () => {
    const user = userEvent.setup()
    renderPicker()

    await user.click(screen.getByRole('button', { name: 'Solar Hijri' }))

    expect(localStorage.getItem('gpms_calendar')).toBe('shamsi')
    expect(screen.getByText('21 Asad 1405')).toBeInTheDocument()
    // The month wheel now lists Solar Hijri month names.
    expect(screen.getByRole('listbox', { name: 'month' }).textContent).toContain('Asad')
    expect(screen.getByRole('listbox', { name: 'month' }).textContent).not.toContain('Aug')
  })

  it('switches to Lunar Hijri (Qamari)', async () => {
    const user = userEvent.setup()
    renderPicker()

    await user.click(screen.getByRole('button', { name: 'Lunar Hijri' }))

    expect(localStorage.getItem('gpms_calendar')).toBe('qamari')
    expect(screen.getByText('27 Safar 1448')).toBeInTheDocument()
    expect(screen.getByRole('listbox', { name: 'month' }).textContent).toContain('Safar')
  })

  it('switching calendars preserves the same instant', async () => {
    const user = userEvent.setup()
    renderPicker()

    // 12 Aug 2026 is both 21 Asad 1405 and 27 Safar 1448 — flipping the
    // calendar must never change the underlying date.
    await user.click(screen.getByRole('button', { name: 'Solar Hijri' }))
    expect(screen.getByText('21 Asad 1405')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lunar Hijri' }))
    expect(screen.getByText('27 Safar 1448')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Gregorian' }))
    expect(screen.getByText('Aug 12, 2026')).toBeInTheDocument()
  })

  it('commits the Gregorian date and closes on Done', async () => {
    const user = userEvent.setup()
    const { onChange, onClose } = renderPicker()

    await user.click(screen.getByRole('button', { name: 'Solar Hijri' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))

    // The stored value stays Gregorian regardless of the display calendar.
    expect(onChange).toHaveBeenCalledWith('2026-08-12')
    expect(onClose).toHaveBeenCalled()
  })

  it('closes without committing on Cancel', async () => {
    const user = userEvent.setup()
    const { onChange, onClose } = renderPicker()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })
})
