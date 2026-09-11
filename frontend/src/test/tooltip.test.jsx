import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Tooltip from '../components/Tooltip'

// Radix Tooltip renders its content in a portal on document.body, so the
// queries below are global. Hover shows the label after delayDuration
// (350ms by default, inside findBy's 1000ms window); keyboard focus shows it
// immediately.
describe('Tooltip (Radix)', () => {
  it('shows the label on hover, styled with the dark theme', async () => {
    const user = userEvent.setup()
    render(
      <Tooltip content="Edit student">
        <button type="button">edit</button>
      </Tooltip>,
    )

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    await user.hover(screen.getByRole('button', { name: 'edit' }))

    const tip = await screen.findByRole('tooltip')
    expect(tip).toHaveTextContent('Edit student')
    expect(tip).toHaveClass('bg-gray-900', 'text-white')
  })

  it('shows the label when the trigger receives keyboard focus', async () => {
    const user = userEvent.setup()
    render(
      <Tooltip content="Delete student">
        <button type="button">del</button>
      </Tooltip>,
    )

    await user.tab()

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Delete student')
  })

  it('renders the trigger untouched when content is empty', async () => {
    const user = userEvent.setup()
    render(
      <Tooltip content={null}>
        <button type="button">plain</button>
      </Tooltip>,
    )

    await user.hover(screen.getByRole('button', { name: 'plain' }))

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})
