import { renderHook, act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import useInactivityLogout from '../hooks/useInactivityLogout'

// The inactivity logout is driven by a shared localStorage heartbeat
// ('gpms:last-activity') and a 15s polling interval. These tests use fake
// timers (which also fake Date.now()) to assert the threshold behavior
// without waiting real minutes.
const ACTIVITY_KEY = 'gpms:last-activity'

function seedActivity() {
  localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
}

describe('useInactivityLogout', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('logs out after 10 minutes of inactivity by default', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    // 9 minutes idle — still inside the window.
    act(() => {
      vi.advanceTimersByTime(9 * 60 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()

    // Past the 10-minute mark — the session must end.
    act(() => {
      vi.advanceTimersByTime(2 * 60 * 1000)
    })
    expect(onLogout).toHaveBeenCalled()
  })

  it('does not log out while activity keeps the heartbeat fresh', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    // Three minutes of steady interaction, in 10s steps.
    for (let i = 0; i < 18; i += 1) {
      act(() => {
        window.dispatchEvent(new Event('pointermove'))
        vi.advanceTimersByTime(10 * 1000)
      })
    }

    expect(onLogout).not.toHaveBeenCalled()
  })

  it('stays idle when disabled (signed out)', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(false, onLogout))

    act(() => {
      vi.advanceTimersByTime(15 * 60 * 1000)
    })

    expect(onLogout).not.toHaveBeenCalled()
  })
})
