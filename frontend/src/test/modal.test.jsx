import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Modal from '../components/Modal'

/**
 * Mirrors the page pattern: the parent re-renders on every keystroke (form
 * state changes) and passes an inline onClose — a fresh function identity
 * each render. Regression: the Modal effect must not re-run on those
 * re-renders, or it would re-focus the panel and steal focus from the field
 * being typed in (jumping to the header close button).
 */
function FormModalHarness() {
  const [open, setOpen] = useState(true)
  const [name, setName] = useState('')

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Edit record" footer={<button>Save</button>}>
      <form onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="name">Name</label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} />
      </form>
    </Modal>
  )
}

describe('Modal focus behavior', () => {
  it('focuses the first form control on open, not the close button', () => {
    render(<FormModalHarness />)

    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveFocus()
  })

  it('keeps focus in the field while typing (does not steal focus on re-render)', async () => {
    const user = userEvent.setup()
    render(<FormModalHarness />)

    const input = screen.getByLabelText('Name')
    await user.type(input, 'hello')

    expect(input).toHaveValue('hello')
    expect(input).toHaveFocus()
  })
})
