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
  },
})
