import { renderHook, act } from '@testing-library/react'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import useInactivityLogout from '../hooks/useInactivityLogout'
import { ACTIVITY_KEY } from '../utils/activityHeartbeat'

// The idle logout is decided against the shared localStorage heartbeat
// ('gpms:last-activity'), polled every 15s. These tests fake timers (which
// also fake Date.now()) to assert the threshold behavior without waiting
// real minutes.

function seedActivity() {
  localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
}

const makeVisible = () => {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  makeVisible()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useInactivityLogout', () => {
  it('logs out after 10 minutes of genuine inactivity', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    // 9 minutes idle — still inside the window.
    act(() => {
      vi.advanceTimersByTime(9 * 60 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()

    // Past the 10-minute mark — the session must end, with the reason.
    act(() => {
      vi.advanceTimersByTime(2 * 60 * 1000)
    })
    expect(onLogout).toHaveBeenCalledTimes(1)
    expect(onLogout).toHaveBeenCalledWith('inactivity')
  })

  it('stays logged in while activity keeps the heartbeat fresh (15+ minutes)', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    // 15 minutes of steady interaction — never idles out.
    for (let i = 0; i < 90; i += 1) {
      act(() => {
        window.dispatchEvent(new Event('pointermove'))
        vi.advanceTimersByTime(10 * 1000)
      })
    }
    expect(onLogout).not.toHaveBeenCalled()
  })

  it('treats meaningful activity kinds: click, keydown, scroll, wheel, touch, pointerdown', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    const kinds = ['click', 'keydown', 'scroll', 'wheel', 'touchstart', 'pointerdown']
    // One interaction of each kind, spaced 4 minutes apart — always fresh.
    kinds.forEach((kind) => {
      act(() => {
        vi.advanceTimersByTime(4 * 60 * 1000)
        window.dispatchEvent(new Event(kind))
      })
    })
    act(() => {
      vi.advanceTimersByTime(60 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()
  })

  it('never logs out from a timer started at login — a stale pre-login heartbeat is overridden', () => {
    // Heartbeat left over from BEFORE the session (signed out, waited, the
    // key was never cleaned). The manager must not measure idleness from
    // that old timestamp: the session-start write refreshes it, so the
    // clock starts at login — and only genuine activity extends it.
    localStorage.setItem(ACTIVITY_KEY, String(Date.now() - 30 * 60 * 1000))
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    act(() => {
      vi.advanceTimersByTime(9 * 60 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()

    // But it still logs out after the full 10 idle minutes from mount.
    act(() => {
      vi.advanceTimersByTime(2 * 60 * 1000)
    })
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('bootstraps a missing heartbeat instead of logging out instantly', () => {
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    act(() => {
      vi.advanceTimersByTime(30 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()
    // The bootstrap write created the heartbeat.
    expect(Number(localStorage.getItem(ACTIVITY_KEY))).toBeGreaterThan(0)
  })

  it('activity in another tab (shared heartbeat) keeps this tab logged in', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    // Simulate another tab refreshing the shared heartbeat every 5 minutes.
    for (let i = 0; i < 4; i += 1) {
      act(() => {
        vi.advanceTimersByTime(5 * 60 * 1000)
        // Another tab's write — this tab's poll must honor it.
        localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
      })
    }
    act(() => {
      vi.advanceTimersByTime(60 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()
  })

  it('counts activity inside a same-origin iframe (PDF preview blind spot)', async () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    // The app renders an iframe (e.g. the Proposals PDF preview). Events
    // inside it never reach the parent window — the manager must wire the
    // iframe's own document so its interactions still count.
    const iframe = document.createElement('iframe')
    document.body.appendChild(iframe)
    // MutationObserver callbacks are delivered asynchronously.
    await act(async () => {})

    for (let i = 0; i < 12; i += 1) {
      act(() => {
        vi.advanceTimersByTime(60 * 1000)
        iframe.contentDocument.dispatchEvent(new Event('scroll'))
      })
    }
    expect(onLogout).not.toHaveBeenCalled()

    // And when the iframe goes idle, the session still ends.
    act(() => {
      vi.advanceTimersByTime(11 * 60 * 1000)
    })
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('wires iframes that mount after the manager (preview modal opening later)', async () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    act(() => {
      vi.advanceTimersByTime(5 * 60 * 1000)
    })
    // The preview modal opens now — the iframe appears via MutationObserver.
    const iframe = document.createElement('iframe')
    act(() => {
      document.body.appendChild(iframe)
    })
    // MutationObserver callbacks are delivered asynchronously.
    await act(async () => {})
    for (let i = 0; i < 10; i += 1) {
      act(() => {
        vi.advanceTimersByTime(60 * 1000)
        iframe.contentDocument.dispatchEvent(new Event('pointermove'))
      })
    }
    expect(onLogout).not.toHaveBeenCalled()
  })

  it('keepAlive pings only while the user is active, and never when idle', () => {
    seedActivity()
    const keepAlive = vi.fn()
    renderHook(() => useInactivityLogout(true, vi.fn(), { keepAlive, keepAliveMs: 5 * 60 * 1000 }))

    act(() => {
      vi.advanceTimersByTime(5 * 60 * 1000) // still fresh at the 5-min mark
    })
    expect(keepAlive).toHaveBeenCalledTimes(1)

    // Now idle long past the keep-alive window — no more pings.
    act(() => {
      vi.advanceTimersByTime(12 * 60 * 1000)
    })
    expect(keepAlive).toHaveBeenCalledTimes(1)
  })

  it('does not double-log-out when poll and visibilitychange race', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    act(() => {
      vi.advanceTimersByTime(11 * 60 * 1000)
    })
    // The user returns to the tab — visibilitychange fires while the poll
    // already logged out. Exactly one logout per idle period.
    makeVisible()
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('remounting (StrictMode / provider re-runs) never stacks duplicate timers', () => {
    seedActivity()
    const onLogout = vi.fn()

    // StrictMode mounts → unmounts → mounts the same effect.
    const first = renderHook(() => useInactivityLogout(true, onLogout))
    first.unmount()
    const second = renderHook(() => useInactivityLogout(true, onLogout))

    act(() => {
      vi.advanceTimersByTime(11 * 60 * 1000)
    })
    expect(onLogout).toHaveBeenCalledTimes(1)

    second.unmount()
    // All timers are cleaned up — nothing fires after unmount.
    const calls = onLogout.mock.calls.length
    act(() => {
      vi.advanceTimersByTime(11 * 60 * 1000)
    })
    expect(onLogout.mock.calls.length).toBe(calls)
  })

  it('registers exactly one 15s poll per mount and removes all listeners on unmount', () => {
    seedActivity()
    const onLogout = vi.fn()

    const addSpy = vi.spyOn(globalThis, 'setInterval')
    const removeListenerSpy = vi.spyOn(window, 'removeEventListener')
    const { unmount } = renderHook(() => useInactivityLogout(true, onLogout))

    const polls = addSpy.mock.calls.filter(([, ms]) => ms === 15000).length
    expect(polls).toBe(1)

    // Re-renders must not add another interval (deps are stable).
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(addSpy.mock.calls.filter(([, ms]) => ms === 15000).length).toBe(1)

    unmount()
    // Every window-level listener family registered is removed on unmount.
    const removedTypes = new Set(removeListenerSpy.mock.calls.map(([type]) => type))
    for (const type of ['pointermove', 'keydown', 'click', 'scroll', 'wheel', 'touchstart', 'focus']) {
      expect(removedTypes).toContain(type)
    }
    addSpy.mockRestore()
    removeListenerSpy.mockRestore()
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

  it('no logout decision runs while the tab is hidden (print-popup review)', () => {
    seedActivity()
    const onLogout = vi.fn()
    renderHook(() => useInactivityLogout(true, onLogout))

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000)
    })
    expect(onLogout).not.toHaveBeenCalled()

    // Returning to the tab past the threshold ends the session exactly once.
    makeVisible()
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(onLogout).toHaveBeenCalledTimes(1)
  })
})
