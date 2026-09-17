import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider, useTheme } from '../context/ThemeContext'

function Probe() {
  const { theme, toggle } = useTheme()
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <button onClick={(e) => toggle(e.currentTarget)}>toggle</button>
    </div>
  )
}

function renderProbe() {
  return render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  )
}

/** Grab the OS-theme change listener registered by ThemeProvider. */
function systemListener() {
  const result = window.matchMedia.mock.results.find((r) =>
    r.value.addEventListener.mock.calls.some((c) => c[0] === 'change'),
  )
  return result.value.addEventListener.mock.calls.find((c) => c[0] === 'change')[1]
}

describe('ThemeContext', () => {
  it('starts light when the OS prefers light and no preference is saved', () => {
    renderProbe()
    expect(screen.getByTestId('theme')).toHaveTextContent('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('toggles dark mode and persists the manual preference', async () => {
    const user = userEvent.setup()
    renderProbe()

    await user.click(screen.getByRole('button', { name: 'toggle' }))

    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('gpms_theme')).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'toggle' }))

    expect(screen.getByTestId('theme')).toHaveTextContent('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('gpms_theme')).toBe('light')
  })

  it('follows the OS theme while the user has not chosen a preference', () => {
    renderProbe()
    expect(screen.getByTestId('theme')).toHaveTextContent('light')
    expect(localStorage.getItem('gpms_theme')).toBeNull()

    act(() => systemListener()({ matches: true }))

    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    // System-driven changes are not persisted — a manual choice still wins.
    expect(localStorage.getItem('gpms_theme')).toBeNull()
  })

  it('a saved preference wins over the OS theme', () => {
    window.matchMedia.mockImplementation((query) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    localStorage.setItem('gpms_theme', 'light')

    renderProbe()

    expect(screen.getByTestId('theme')).toHaveTextContent('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('toggles without the View Transitions API and leaves no freeze class behind', async () => {
    // The switch is a plain class toggle now. It must therefore work where the
    // View Transitions API is missing (jsdom, older browsers), and must never
    // leave `.view-transitioning` on <html> — that rule freezes the whole UI.
    const realStartVT = document.startViewTransition
    document.startViewTransition = undefined

    try {
      const user = userEvent.setup()
      renderProbe()

      await user.click(screen.getByRole('button', { name: 'toggle' }))

      expect(document.documentElement.classList.contains('dark')).toBe(true)
      expect(screen.getByTestId('theme')).toHaveTextContent('dark')
      expect(localStorage.getItem('gpms_theme')).toBe('dark')

      expect(document.documentElement.classList.contains('view-transitioning')).toBe(false)
      expect(document.documentElement.classList.contains('view-transition-reverse')).toBe(false)
    } finally {
      document.startViewTransition = realStartVT
    }
  })
})
