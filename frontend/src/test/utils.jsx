import { vi } from 'vitest'

/**
 * Stub global fetch with a handler that receives (url, opts) and returns
 * { status, body } — the GPMS API envelope is passed through as `body`.
 * Handlers not returning a `status` default to 200.
 */
export function mockApi(handler) {
  const fn = vi.fn(async (url, opts) => {
    const { status = 200, body } = await handler(String(url), opts)
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

/** Seed an authenticated session exactly like AuthContext.login does. */
export function seedSession({ token = 'tok', user = { id: 1, username: 'admin' } } = {}) {
  localStorage.setItem('gpms_token', token)
  localStorage.setItem('gpms_user', JSON.stringify(user))
}
