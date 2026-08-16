import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LanguageProvider } from '../context/LanguageContext'
import DateField from '../components/DateField'

function renderField({ value = '', onChange, ...rest } = {}) {
  const change = onChange ?? vi.fn()
  localStorage.setItem('gpms_lang', 'en')
  render(
    <LanguageProvider>
      <DateField value={value} onChange={change} {...rest} />
    </LanguageProvider>,
  )
  return change
}

describe('DateField', () => {
  it('shows the formatted value in the active calendar', () => {
    renderField({ value: '2026-08-12' })
    expect(screen.getByText('Aug 12, 2026')).toBeInTheDocument()
  })

  it('shows the placeholder when empty', () => {
    renderField({ value: '', placeholder: 'Pick a date' })
    expect(screen.getByText('Pick a date')).toBeInTheDocument()
  })

  it('clears the value via the × button on optional fields', async () => {
    const user = userEvent.setup()
    // A stateful wrapper mirrors a real form: the parent updates `value` in
    // response to onChange, so the cleared state actually re-renders.
    function StatefulField() {
      const [value, setValue] = useState('2026-08-12')
      return <DateField value={value} onChange={setValue} />
    }
    localStorage.setItem('gpms_lang', 'en')
    render(
      <LanguageProvider>
        <StatefulField />
      </LanguageProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    // The value was cleared: the placeholder is back and the clear button is gone.
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
    expect(screen.getByText('Pick a date')).toBeInTheDocument()
  })

  it('does not show a clear button when there is no value', () => {
    renderField({ value: '' })
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
  })

  it('hides the clear button for required fields so the date cannot be removed', () => {
    renderField({ value: '2026-08-12', required: true })
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
  })

  it('clearing does not open the picker', async () => {
    const user = userEvent.setup()
    renderField({ value: '2026-08-12' })

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()
  })

  it('opens the wheel picker and commits the picked date on Done', async () => {
    const user = userEvent.setup()
    const onChange = renderField({ value: '2026-08-12' })

    await user.click(screen.getByText('Aug 12, 2026'))
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(onChange).toHaveBeenLastCalledWith('2026-08-12')
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()
  })

  it('closes the picker on Cancel without committing', async () => {
    const user = userEvent.setup()
    const onChange = renderField({ value: '2026-08-12' })

    await user.click(screen.getByText('Aug 12, 2026'))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()
  })
})
