import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'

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

  // Disc-reveal view transition between themes (ported from the design mock):
  // light → dark grows a circle from the toggle button; dark → light shrinks
  // the old theme back into it. Falls back to a plain switch when the View
  // Transitions API is unavailable or the user prefers reduced motion.
  // Stable identity: reads the current theme from the DOM and setTheme is
  // stable, so the callback never needs to change (keeps the shortcut effect
  // and the header's toggle prop from re-subscribing every render).
  const toggle = useCallback((originEl) => {
    const root = document.documentElement
    const next = root.classList.contains('dark') ? 'light' : 'dark'
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!document.startViewTransition || prefersReducedMotion) {
      applyTheme(next)
      setTheme(next)
      savePreference(next)
      return
    }

    const el = originEl || document.body
    const rect = el.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    // Radius large enough to cover the whole viewport.
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    const goingDark = next === 'dark'
    root.classList.toggle('view-transition-reverse', !goingDark)
    root.style.setProperty(
      '--vt-disc-start',
      goingDark ? `circle(0px at ${x}px ${y}px)` : `circle(${endRadius}px at ${x}px ${y}px)`,
    )
    root.style.setProperty(
      '--vt-disc-end',
      goingDark ? `circle(${endRadius}px at ${x}px ${y}px)` : `circle(0px at ${x}px ${y}px)`,
    )
    // Freeze element transitions while capturing so the new theme is captured
    // at its final colors.
    root.classList.add('view-transitioning')

    const transition = document.startViewTransition(() => {
      applyTheme(next)
      savePreference(next)
      flushSync(() => setTheme(next))
    })

    transition.finished
      .catch(() => {})
      .finally(() => {
        root.classList.remove('view-transitioning')
        root.classList.remove('view-transition-reverse')
        root.style.removeProperty('--vt-disc-start')
        root.style.removeProperty('--vt-disc-end')
      })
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
