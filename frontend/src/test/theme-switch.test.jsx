import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '../context/ThemeContext'
import ThemeSwitch from '../components/ThemeSwitch'

const isDark = () => document.documentElement.classList.contains('dark')

// jsdom reports 0-sized rects, so stub the geometry: 56px track, 30px knob
// resting at inline-start 2px (mirrors the CSS: 3.5rem × 2.125rem track).
const TRACK = { left: 0, right: 56, width: 56, top: 0, bottom: 34, height: 34, x: 0, y: 0 }
const KNOB = { left: 2, right: 32, width: 30, top: 2, bottom: 32, height: 30, x: 2, y: 2 }

function renderSwitch() {
  render(
    <ThemeProvider>
      <ThemeSwitch />
    </ThemeProvider>,
  )
  return screen.getByRole('switch')
}

describe('ThemeSwitch', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      return this.classList?.contains('theme-switch-knob') ? KNOB : TRACK
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.classList.remove('dark')
    document.documentElement.removeAttribute('dir')
    localStorage.clear()
  })

  it('toggles the theme on a plain click', async () => {
    const user = userEvent.setup()
    renderSwitch()
    expect(isDark()).toBe(false)

    await user.click(screen.getByRole('switch'))
    expect(isDark()).toBe(true)

    await user.click(screen.getByRole('switch'))
    expect(isDark()).toBe(false)
  })

  it('toggles the theme when the knob is dragged across the midpoint', () => {
    const sw = renderSwitch()
    expect(isDark()).toBe(false)

    fireEvent.pointerDown(sw, { pointerId: 1, clientX: 10, button: 0 })
    fireEvent.pointerMove(sw, { pointerId: 1, clientX: 70 }) // past mid → dark
    fireEvent.pointerUp(sw, { pointerId: 1 })

    expect(isDark()).toBe(true)
  })

  it('keeps the theme when a drag returns before the midpoint (no double-toggle)', () => {
    const sw = renderSwitch()
    expect(isDark()).toBe(false)

    fireEvent.pointerDown(sw, { pointerId: 2, clientX: 30, button: 0 })
    fireEvent.pointerMove(sw, { pointerId: 2, clientX: 35 }) // small nudge, stays light
    fireEvent.pointerUp(sw, { pointerId: 2 })

    // The subsequent click must be suppressed — the theme stays light.
    fireEvent.click(sw)
    expect(isDark()).toBe(false)
  })

  it('reflects dark mode through aria-checked', async () => {
    const user = userEvent.setup()
    const sw = renderSwitch()
    expect(sw).toHaveAttribute('aria-checked', 'false')

    await user.click(sw)
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  })

  it('swaps the knob icon live while dragging across the midpoint', () => {
    const sw = renderSwitch()
    expect(isDark()).toBe(false)

    fireEvent.pointerDown(sw, { pointerId: 7, clientX: 10, button: 0 })
    fireEvent.pointerMove(sw, { pointerId: 7, clientX: 40 }) // past mid → previews dark

    const btn = screen.getByRole('switch')
    expect(btn.classList.contains('theme-preview-dark')).toBe(true)
    expect(btn.classList.contains('theme-preview-light')).toBe(false)

    fireEvent.pointerMove(sw, { pointerId: 7, clientX: 12 }) // back before mid → previews light
    expect(btn.classList.contains('theme-preview-light')).toBe(true)
    expect(btn.classList.contains('theme-preview-dark')).toBe(false)

    fireEvent.pointerUp(sw, { pointerId: 7 })
    // Preview cleared on release; theme unchanged (never committed).
    expect(btn.classList.contains('theme-preview-dark')).toBe(false)
    expect(btn.classList.contains('theme-preview-light')).toBe(false)
    expect(isDark()).toBe(false)
  })

  it('mirrors the drag in RTL: dragging toward the inline-end flips the theme', () => {
    document.documentElement.setAttribute('dir', 'rtl')
    // In RTL the knob rests at inline-start 2px = 2px from the physical
    // RIGHT edge, so its rect sits on the right side of the 56px track.
    const KNOB_RTL = { left: 24, right: 54, width: 30, top: 2, bottom: 32, height: 30, x: 24, y: 2 }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      return this.classList?.contains('theme-switch-knob') ? KNOB_RTL : TRACK
    })

    const sw = renderSwitch()
    expect(isDark()).toBe(false)

    // Drag the knob toward the inline-end (physical left) past the midpoint.
    fireEvent.pointerDown(sw, { pointerId: 3, clientX: 70, button: 0 })
    fireEvent.pointerMove(sw, { pointerId: 3, clientX: 10 })
    fireEvent.pointerUp(sw, { pointerId: 3 })

    expect(isDark()).toBe(true)
  })

  it('treats a switch inside a dir="ltr" container as LTR even on an RTL page (login pill)', () => {
    document.documentElement.setAttribute('dir', 'rtl')
    render(
      <ThemeProvider>
        {/* The login language pill is always dir="ltr" to keep buttons in a
            fixed order — the switch inside it must behave as an LTR control. */}
        <div dir="ltr">
          <ThemeSwitch />
        </div>
      </ThemeProvider>,
    )
    const sw = screen.getByRole('switch')
    expect(isDark()).toBe(false)

    // LTR behavior inside the pill: dragging RIGHT flips to dark.
    fireEvent.pointerDown(sw, { pointerId: 9, clientX: 10, button: 0 })
    fireEvent.pointerMove(sw, { pointerId: 9, clientX: 70 })
    fireEvent.pointerUp(sw, { pointerId: 9 })

    expect(isDark()).toBe(true)
  })
})
