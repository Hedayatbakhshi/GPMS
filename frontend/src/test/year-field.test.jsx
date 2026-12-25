import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LanguageProvider } from '../context/LanguageContext'
import YearField from '../components/YearField'
import { gregorianYearToCalendar } from '../utils/calendars'

function renderField({ value = '', onChange, ...rest } = {}) {
  const change = onChange ?? vi.fn()
  localStorage.setItem('gpms_lang', 'en')
  render(
    <LanguageProvider>
      <YearField value={value} onChange={change} {...rest} />
    </LanguageProvider>,
  )
  return change
}

describe('YearField', () => {
  it('shows the stored year as-is in the default (Gregorian) calendar', () => {
    renderField({ value: '2026' })
    expect(screen.getByText('2026')).toBeInTheDocument()
  })

  it('shows the placeholder when empty', () => {
    renderField({ value: '', placeholder: 'Graduation year' })
    expect(screen.getByText('Graduation year')).toBeInTheDocument()
  })

  it('opens on the current year when no value is set', async () => {
    const user = userEvent.setup()
    renderField({ value: '' })

    await user.click(screen.getByText('Graduation Year'))

    const currentGregorianYear = new Date().getFullYear()
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(String(currentGregorianYear))

    // Switching calendars keeps the highlight on the current year there too.
    await user.click(screen.getByRole('button', { name: 'Solar Hijri' }))
    const currentShamsiYear = gregorianYearToCalendar(currentGregorianYear, 'shamsi')
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(String(currentShamsiYear))
  })

  it('converts the stored year to the active calendar inside the picker', async () => {
    const user = userEvent.setup()
    renderField({ value: '2026' })

    await user.click(screen.getByText('2026'))
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getAllByText('2026').length).toBeGreaterThan(0)

    // Solar Hijri: 2026 -> 1405.
    await user.click(screen.getByRole('button', { name: 'Solar Hijri' }))
    expect(screen.getAllByText('1405').length).toBeGreaterThan(0)
  })

  it('commits the picked year back to Gregorian on Done', async () => {
    const user = userEvent.setup()
    const onChange = renderField({ value: '2026' })

    await user.click(screen.getByText('2026'))
    await user.click(screen.getByRole('button', { name: 'Solar Hijri' }))

    // Focus the wheel, pick the next year (1406), then commit.
    await user.click(screen.getByRole('listbox', { name: 'Year' }))
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')

    // 1406 Solar Hijri -> 2027 Gregorian.
    expect(onChange).toHaveBeenLastCalledWith('2027')
  })

  it('closes the picker on Cancel without committing', async () => {
    const user = userEvent.setup()
    const onChange = renderField({ value: '2026' })

    await user.click(screen.getByText('2026'))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()
  })

  it('keeps the stored value stable when the app calendar preference changes', async () => {
    const user = userEvent.setup()
    const onChange = renderField({ value: '2026' })

    await user.click(screen.getByText('2026'))
    await user.click(screen.getByRole('button', { name: 'Lunar Hijri' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))

    // 1448 Lunar Hijri corresponds to 2026 Gregorian — unchanged.
    expect(onChange).toHaveBeenLastCalledWith('2026')
  })
})