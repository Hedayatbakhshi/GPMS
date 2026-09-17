import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '../context/ThemeContext'
import ThemeSwitch from '../components/ThemeSwitch'

const isDark = () => document.documentElement.classList.contains('dark')

// jsdom reports 0-sized rects, so stub the geometry: 56px pill holding a 24px
// light button at inline-start 4px and a 24px dark button at 30px (mirrors the
// CSS: two h-6 w-6 buttons plus padding/gap). The indicator is positioned from
// these rects, so the stubs make its placement assertable.
const PILL = { left: 0, right: 56, width: 56, top: 0, bottom: 34, height: 34, x: 0, y: 0 }
const LIGHT_BTN = { left: 4, right: 28, width: 24, top: 4, bottom: 28, height: 24, x: 4, y: 4 }
const DARK_BTN = { left: 30, right: 54, width: 24, top: 4, bottom: 28, height: 24, x: 30, y: 4 }

function renderSwitch() {
  render(
    <ThemeProvider>
      <ThemeSwitch />
    </ThemeProvider>,
  )
  return {
    light: screen.getByRole('button', { name: 'Light mode' }),
    dark: screen.getByRole('button', { name: 'Dark mode' }),
  }
}

describe('ThemeSwitch', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      if (this.dataset?.theme === 'light') return LIGHT_BTN
      if (this.dataset?.theme === 'dark') return DARK_BTN
      return PILL
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.classList.remove('dark')
    document.documentElement.removeAttribute('dir')
    localStorage.clear()
  })

  it('renders a light and a dark button in a fixed LTR order', () => {
    const { light, dark } = renderSwitch()

    // The pill is pinned to dir="ltr" so the two buttons never mirror in a
    // RTL layout (Dari/Pashto) — light always sits first.
    expect(light.closest('[dir]')).toHaveAttribute('dir', 'ltr')
    expect(light.compareDocumentPosition(dark)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('switches to dark when the dark button is clicked and persists the choice', async () => {
    const user = userEvent.setup()
    const { light, dark } = renderSwitch()

    expect(isDark()).toBe(false)
    expect(light).toHaveAttribute('aria-pressed', 'true')
    expect(dark).toHaveAttribute('aria-pressed', 'false')

    await user.click(dark)

    expect(isDark()).toBe(true)
    expect(localStorage.getItem('gpms_theme')).toBe('dark')
    expect(dark).toHaveAttribute('aria-pressed', 'true')
    expect(light).toHaveAttribute('aria-pressed', 'false')
  })

  it('switches back to light from dark', async () => {
    const user = userEvent.setup()
    localStorage.setItem('gpms_theme', 'dark')
    const { light, dark } = renderSwitch()

    // A saved preference is restored on mount.
    expect(isDark()).toBe(true)
    expect(dark).toHaveAttribute('aria-pressed', 'true')

    await user.click(light)

    expect(isDark()).toBe(false)
    expect(localStorage.getItem('gpms_theme')).toBe('light')
  })

  it('slides the indicator behind the active button', async () => {
    const user = userEvent.setup()
    const { dark } = renderSwitch()
    const knob = document.querySelector('.theme-switch-knob')

    // Resting over the light button.
    expect(knob.style.left).toBe('4px')
    expect(knob.style.width).toBe('24px')
    expect(knob.style.opacity).toBe('1')

    await user.click(dark)

    // Follows the active theme to the dark button.
    expect(knob.style.left).toBe('30px')
    expect(knob.style.width).toBe('24px')
  })
})
