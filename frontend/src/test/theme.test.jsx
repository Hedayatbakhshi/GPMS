import { describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider, useTheme } from '../context/ThemeContext'

/** Probe that hands the toggle a short watchdog (50ms) so the hang-recovery
 *  test stays fast with real timers. Production always uses 3000ms. */
function WatchdogProbe() {
  const { theme, toggle } = useTheme()
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <button onClick={(e) => toggle(e.currentTarget, 50)}>toggle</button>
    </div>
  )
}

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

  it('recovers when the view transition hangs instead of leaving the knob stuck', async () => {
    // Simulate Chromium choking on the login page: startViewTransition returns
    // a transition whose `finished` promise NEVER settles. Without the
    // watchdog, `.view-transitioning` would stay on <html> forever and the
    // `.view-transitioning *` freeze rule would leave the theme knob/icon
    // stuck. The watchdog must skip the transition and clean up.
    const realStartVT = document.startViewTransition
    const hanging = {
      finished: new Promise(() => {}),
      skipTransition: vi.fn(),
    }
    document.startViewTransition = vi.fn((cb) => {
      cb() // real browsers invoke the callback synchronously
      return hanging
    })

    try {
      const user = userEvent.setup()
      render(
        <ThemeProvider>
          <WatchdogProbe />
        </ThemeProvider>,
      )
      await user.click(screen.getByRole('button', { name: 'toggle' }))

      // The theme itself applied synchronously inside the transition callback.
      expect(document.documentElement.classList.contains('dark')).toBe(true)
      expect(screen.getByTestId('theme')).toHaveTextContent('dark')
      // The hang leaves the freeze class stuck on <html>…
      expect(document.documentElement.classList.contains('view-transitioning')).toBe(true)

      // …until the watchdog force-skips and cleans up.
      await waitFor(
        () => {
          expect(document.documentElement.classList.contains('view-transitioning')).toBe(false)
        },
        { timeout: 1000 },
      )
      expect(hanging.skipTransition).toHaveBeenCalled()
      expect(document.documentElement.classList.contains('view-transition-reverse')).toBe(false)
    } finally {
      document.startViewTransition = realStartVT
    }
  })
})
