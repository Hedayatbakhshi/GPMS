import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, MAX_RETRY_AFTER_SECONDS } from '../api/client'

// Regression guard for the "pages take a minute after logout→login" bug: the
// backend's api limiter uses a fixed window, so its 429 can ask the client to
// wait the rest of the minute. The client used to sleep that verbatim (twice),
// which looked like a frozen app with no error at all.

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name] ?? headers[name.toLowerCase()] ?? null },
    json: async () => body,
  }
}

function throttled(retryAfter) {
  return jsonResponse({ message: 'Too Many Attempts.' }, { status: 429, headers: { 'Retry-After': String(retryAfter) } })
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('429 retry handling', () => {
  it('surfaces the 429 instead of sleeping when Retry-After exceeds the cap', async () => {
    const fetchMock = vi.fn().mockResolvedValue(throttled(56))
    vi.stubGlobal('fetch', fetchMock)

    await expect(api('/dashboard')).rejects.toMatchObject({ status: 429 })

    // One attempt only: no silent minute-long wait, no retry storm.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('still retries a short Retry-After so brief bursts recover silently', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(throttled(1))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { ok: true } }))
    vi.stubGlobal('fetch', fetchMock)

    const pending = api('/dashboard')
    await vi.advanceTimersByTimeAsync(1000)

    await expect(pending).resolves.toMatchObject({ success: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('waits at most the cap before giving up across retries', async () => {
    const fetchMock = vi.fn().mockResolvedValue(throttled(MAX_RETRY_AFTER_SECONDS))
    vi.stubGlobal('fetch', fetchMock)

    const pending = api('/dashboard')
    const settled = expect(pending).rejects.toMatchObject({ status: 429 })
    // Two retries at the cap, then the 429 is thrown rather than retried forever.
    await vi.advanceTimersByTimeAsync(MAX_RETRY_AFTER_SECONDS * 2 * 1000)

    await settled
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})
