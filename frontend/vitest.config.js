import { defineConfig } from 'vitest/config'
import path from 'node:path'
import react from '@vitejs/plugin-react'

// Unit-test config — separate from vite.config.js so the dev/build pipeline
// (Tailwind plugin, /api proxy) stays untouched. The React plugin provides
// the JSX transform; CSS is not processed in tests (components are exercised
// for logic/behavior, not visual styles).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
    restoreMocks: true,
    clearMocks: true,
    unstubGlobals: true,
    // Several suites drive multi-step user-event flows (type, pick, submit,
    // reopen). Under full-suite parallelism the slowest of these peaks around
    // 5.2s (student-programs-registration), which trips vitest's 5s default
    // and surfaces as a bogus "unable to find element". 15s is 3x that
    // observed worst case: passing tests are unaffected (the whole suite runs
    // in ~31s), it only caps how long a genuinely hung test waits to fail.
    testTimeout: 15000,
  },
})
