import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom does not implement matchMedia — required by ThemeContext (system
// theme + reduced-motion) and by the view-transition fallback path.
const matchMediaDefault = vi.fn().mockImplementation((query) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
}))
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: matchMediaDefault,
})

// jsdom has no ResizeObserver, but Radix UI primitives (Tooltip and friends)
// instantiate one. Radix feature-detects nothing here, so a no-op class keeps
// those components mountable in tests; layout measurement is not asserted.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// The vitest jsdom environment runs with an opaque origin, where jsdom's own
// localStorage is unavailable (SecurityError), and Node 22+ also shadows the
// global with a disabled experimental `localStorage`. Provide a minimal
// in-memory Storage on BOTH window and globalThis so components (AuthContext,
// ThemeContext, LanguageContext, Sidebar) see a working store.
function createMemoryStorage() {
  const data = new Map()
  return {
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
      data.set(String(key), String(value))
    },
    removeItem(key) {
      data.delete(String(key))
    },
    clear() {
      data.clear()
    },
  }
}

const memoryStorage = createMemoryStorage()
Object.defineProperty(window, 'localStorage', { configurable: true, value: memoryStorage })
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: memoryStorage })

// jsdom has no View Transitions API — ThemeContext falls back to a plain
// class toggle, which is exactly what the tests assert.

// Reset DOM + storage between tests so providers start from a clean slate.
// matchMedia is also reset because tests may override its implementation.
afterEach(() => {
  cleanup()
  localStorage.clear()
  matchMediaDefault.mockReset()
  matchMediaDefault.mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
  document.documentElement.classList.remove('dark')
  document.documentElement.removeAttribute('dir')
  document.documentElement.removeAttribute('lang')
  document.documentElement.style.cssText = ''
})
