import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LanguageProvider } from '../context/LanguageContext'
import WheelDatePicker from '../components/WheelDatePicker'

function renderPicker({ value = '2026-08-12', onClose, onChange } = {}) {
  const close = onClose ?? vi.fn()
  const change = onChange ?? vi.fn()
  localStorage.setItem('gpms_lang', 'en')
  render(
    <LanguageProvider>
      <WheelDatePicker open value={value} onClose={close} onChange={change} />
    </LanguageProvider>,
  )
  return { onClose: close, onChange: change }
}

describe('WheelDatePicker Enter key', () => {
  it('closes the panel on Enter', async () => {
    const user = userEvent.setup()
    const { onChange, onClose } = renderPicker()

    await user.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith('2026-08-12')
    expect(onClose).toHaveBeenCalled()
  })

  it('commits the scrolled-to date on Enter', async () => {
    const user = userEvent.setup()
    const { onChange, onClose } = renderPicker()

    const dayWheel = screen.getByRole('listbox', { name: 'day' })
    dayWheel.focus()
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith('2026-08-13')
    expect(onClose).toHaveBeenCalled()
  })
})