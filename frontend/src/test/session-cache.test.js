import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSessionCache, SESSION_CLEAR_EVENT } from '../utils/sessionCache'

// A minimal in-memory Storage implementation, mirroring what test/setup.js
// provides for localStorage (jsdom's own storage is unusable on opaque
// origins). sessionStorage is only defined in this file so the other test
// files exercise the memory-only fallback path.
function makeMemoryStorage() {
  const data = new Map()
  const store = {
    get length() {
      return data.size
    },
    key(index) {
      return [...data.keys()][index] ?? null
    },
    getItem(key) {
      return data.has(String(key)) ? data.get(String(key)) : null
    },
    setItem(key, value) {
      if (store.failWrites) throw new Error('QuotaExceededError')
      data.set(String(key), String(value))
    },
    removeItem(key) {
      data.delete(String(key))
    },
    clear() {
      data.clear()
    },
    failWrites: false,
  }
  return store
}

let storage

beforeAll(() => {
  storage = makeMemoryStorage()
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: storage })
})

afterAll(() => {
  delete window.sessionStorage
})

beforeEach(() => {
  storage.clear()
  storage.failWrites = false
  localStorage.clear()
})

describe('createSessionCache with sessionStorage', () => {
  it('round-trips a value through memory', () => {
    const cache = createSessionCache({ namespace: 'roundtrip' })
    cache.set('k', { a: 1 })
    expect(cache.get('k')).toEqual({ a: 1 })
    expect(cache.has('k')).toBe(true)
    expect(cache.size).toBe(1)
    expect(cache.keys()).toEqual(['k'])
  })

  it('restores entries after a page reload (fresh memory, same storage)', () => {
    // Simulates F5: a brand-new cache instance for the same namespace starts
    // with an empty memory Map and must hydrate from sessionStorage.
    const before = createSessionCache({ namespace: 'reload' })
    before.set('/students?page=2', { data: [{ id: 1 }], current_page: 2, last_page: 5, total: 70, from: 16, to: 30 })

    const after = createSessionCache({ namespace: 'reload' })
    expect(after.get('/students?page=2')).toEqual({ data: [{ id: 1 }], current_page: 2, last_page: 5, total: 70, from: 16, to: 30 })

    // Hydrated entry is promoted to memory: subsequent reads hit memory only.
    expect(after.size).toBe(1)
  })

  it('evicts the oldest entry once maxEntries is exceeded (memory + storage)', () => {
    const cache = createSessionCache({ namespace: 'evict', maxEntries: 2 })
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)
    expect(cache.size).toBe(2)
    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBe(2)
    expect(cache.get('c')).toBe(3)

    // The evicted key is gone from storage too — a reload must not resurrect it.
    const fresh = createSessionCache({ namespace: 'evict', maxEntries: 2 })
    expect(fresh.get('a')).toBeUndefined()
    expect(fresh.get('b')).toBe(2)
  })

  it('evicts stale entries first when evictTtlMs is set (priority only)', () => {
    vi.useFakeTimers()
    try {
      const cache = createSessionCache({ namespace: 'evictStale', maxEntries: 2, evictTtlMs: 1_000 })
      cache.set('old', 1) // t=0
      vi.setSystemTime(2_000)
      cache.set('new1', 2)
      cache.set('new2', 3) // overflow — 'old' is stale, so it goes first
      expect(cache.size).toBe(2)
      expect(cache.get('old')).toBeUndefined()
      expect(cache.get('new1')).toBe(2)
      expect(cache.get('new2')).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('recovers from a corrupted storage entry instead of crashing', () => {
    const cache = createSessionCache({ namespace: 'corrupt' })
    // Hand-write a broken entry under the exact storage key for scope 'anon'
    // (versioned namespace, see sessionCache.js).
    storage.setItem('gpms:cache:v1:corrupt:anon:foo', '{not-json')
    expect(cache.get('foo')).toBeUndefined()
    // The broken entry is dropped so it never resurfaces.
    expect(storage.getItem('gpms:cache:v1:corrupt:anon:foo')).toBeNull()
    // The cache still works normally.
    cache.set('foo', { ok: true })
    expect(cache.get('foo')).toEqual({ ok: true })
  })

  it('falls back to memory-only when the storage quota is exceeded', () => {
    const cache = createSessionCache({ namespace: 'quota' })
    storage.failWrites = true
    cache.set('k', { value: 'in-memory' })
    expect(cache.get('k')).toEqual({ value: 'in-memory' })
    // Nothing was persisted — a reload loses the entry, but nothing crashes.
    const fresh = createSessionCache({ namespace: 'quota' })
    expect(fresh.get('k')).toBeUndefined()
  })

  it('isolates entries between different users via the scope in the storage key', () => {
    localStorage.setItem('gpms_user', JSON.stringify({ id: 7, username: 'alice' }))
    const alice = createSessionCache({ namespace: 'scoped' })
    alice.set('k', 'alice-data')

    // User B (fresh memory, same namespace) must not see Alice's entry.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 9, username: 'bob' }))
    const bob = createSessionCache({ namespace: 'scoped' })
    expect(bob.get('k')).toBeUndefined()

    // Switching back to Alice restores her data (still in storage).
    localStorage.setItem('gpms_user', JSON.stringify({ id: 7, username: 'alice' }))
    const aliceAgain = createSessionCache({ namespace: 'scoped' })
    expect(aliceAgain.get('k')).toBe('alice-data')
  })

  it('remove() drops the entry from memory and storage', () => {
    const cache = createSessionCache({ namespace: 'remove' })
    cache.set('k', 1)
    cache.remove('k')
    expect(cache.get('k')).toBeUndefined()
    const fresh = createSessionCache({ namespace: 'remove' })
    expect(fresh.get('k')).toBeUndefined()
  })

  it('clear() wipes memory and every persisted entry under the namespace', () => {
    // One cache instance serves all scopes (the app's caches are module-level
    // singletons); entries are scope-isolated only via their storage keys.
    localStorage.setItem('gpms_user', JSON.stringify({ id: 7 }))
    const cache = createSessionCache({ namespace: 'wipe' })
    cache.set('a', 1)
    localStorage.setItem('gpms_user', JSON.stringify({ id: 9 }))
    cache.set('b', 2)

    // Clearing removes every key in the namespace (any scope) from memory and
    // storage, so a leftover entry can never leak to another account.
    cache.clear()
    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBeUndefined()
    expect(storage.length).toBe(0)

    const fresh = createSessionCache({ namespace: 'wipe' })
    expect(fresh.get('a')).toBeUndefined()
    expect(fresh.get('b')).toBeUndefined()
  })

  it('does not mix namespaces in storage', () => {
    const one = createSessionCache({ namespace: 'ns-one' })
    const two = createSessionCache({ namespace: 'ns-two' })
    one.set('k', 1)
    two.set('k', 2)
    one.clear()
    // Clearing ns-one must not touch ns-two.
    expect(two.get('k')).toBe(2)
  })

  it('session end wipes persisted entries even for namespaces with no live instance', () => {
    const cache = createSessionCache({ namespace: 'live' })
    cache.set('k', 1)
    // Simulate a persisted entry written by a code-split page module that is
    // NOT loaded in the current document (so no instance/listener for it).
    storage.setItem('gpms:cache:v1:unloaded:u1:some-key', JSON.stringify({ rows: [1] }))

    window.dispatchEvent(new CustomEvent(SESSION_CLEAR_EVENT))

    // Everything under the versioned prefix is gone — including the entry
    // whose namespace has no live cache instance to clear it.
    expect(storage.length).toBe(0)
    expect(cache.get('k')).toBeUndefined()
  })
})