import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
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

// Whether the switch can be animated as one coordinated cross-fade by the
// browser (see the ::view-transition rules in index.css). Skipped when the API
// is missing and when the user asked for reduced motion.
function canAnimateTheme() {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') return false
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return true
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(detectInitial)
  // A view transition whose update callback gets skipped (because a previous
  // one is still running) would swallow the toggle entirely, so a click during
  // an in-flight cross-fade commits instantly instead of doing nothing.
  const animatingRef = useRef(false)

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

  // Theme switch. The DOM update runs inside startViewTransition(), so the
  // browser snapshots the current theme and cross-fades it into the new one as
  // a single animation. This is what keeps every surface in step: the page
  // background and the card/chrome gradients are background-image, which CSS
  // cannot transition, so a plain class swap snapped them instantly while each
  // component faded its own text colours at whatever duration it had set.
  const toggle = useCallback(() => {
    const root = document.documentElement
    const next = root.classList.contains('dark') ? 'light' : 'dark'
    const commit = () => {
      applyTheme(next)
      setTheme(next)
      savePreference(next)
    }

    if (!canAnimateTheme() || animatingRef.current) {
      commit()
      return
    }

    animatingRef.current = true
    const done = () => { animatingRef.current = false }
    try {
      // flushSync keeps React's own update (switch pill, aria-pressed) inside
      // the snapshot, so nothing repaints after the cross-fade finished.
      const vt = document.startViewTransition(() => { flushSync(commit) })
      if (vt?.finished?.then) vt.finished.then(done, done)
      else setTimeout(done, 400)
    } catch {
      done()
      commit()
    }
  }, [])

  // Keyboard shortcut: Shift+T toggles the theme (no browser or OS binds it,
  // so it can never conflict — unlike a bare key or Ctrl/Alt combos).
  // Ignored while typing in editable fields. The cross-fade covers the whole
  // viewport, so it needs no origin element.
  useEffect(() => {
    function onKey(e) {
      if (e.key.toLowerCase() !== 't' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target
      const tag = el?.tagName
      const editable = el?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (editable) return
      toggle()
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
