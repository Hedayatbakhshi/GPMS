import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const ThemeContext = createContext(null)

const STORAGE_KEY = 'gpms_theme'

function detectInitial() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// Apply the theme class. Called synchronously so the view transition snapshot
// captures the final colors (the React effect also runs, but only after paint).
function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(detectInitial)

  // Keep the class in sync with the state. NOTE: the initial/system-derived
  // theme is applied but NOT persisted — only an explicit user toggle saves a
  // preference, so the OS listener below can keep following the system.
  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // Persist a manual preference.
  const savePreference = (theme) => {
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      /* storage unavailable */
    }
  }

  // Follow the OS theme while the user hasn't chosen a manual preference.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => {
      try {
        if (!localStorage.getItem(STORAGE_KEY)) {
          const next = e.matches ? 'dark' : 'light'
          applyTheme(next)
          setTheme(next)
        }
      } catch {
        /* storage unavailable */
      }
    }
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  // Plain theme switch — no disc animation, instant toggle.
  const toggle = useCallback(() => {
    const root = document.documentElement
    const next = root.classList.contains('dark') ? 'light' : 'dark'
    applyTheme(next)
    setTheme(next)
    savePreference(next)
  }, [])

  // Keyboard shortcut: Shift+T toggles the theme (no browser or OS binds it,
  // so it can never conflict — unlike a bare key or Ctrl/Alt combos).
  // Ignored while typing in editable fields. The disc expands from the
  // header's toggle button when present.
  useEffect(() => {
    function onKey(e) {
      if (e.key.toLowerCase() !== 't' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target
      const tag = el?.tagName
      const editable = el?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (editable) return
      const btn = document.querySelector('.theme-toggle-btn')
      toggle(btn ?? document.body)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])

  const value = useMemo(() => ({ theme, setTheme, toggle }), [theme, toggle])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}
