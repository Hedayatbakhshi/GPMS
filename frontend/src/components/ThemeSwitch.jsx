import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../context/ThemeContext'
import Tooltip from './Tooltip'

/**
 * Sliding dark/light toggle pill — mirrors the LanguageSwitcher pattern.
 * Two icon buttons with a gliding indicator behind the active one.
 */
export default function ThemeSwitch({ title, ariaLabel = 'Toggle theme' }) {
  const { theme, toggle } = useTheme()
  const pillRef = useRef(null)
  const [indicator, setIndicator] = useState(null)

  useEffect(() => {
    const pill = pillRef.current
    const btn = pill?.querySelector(`[data-theme="${theme}"]`)
    if (!pill || !btn) return
    const measure = () => {
      const pr = pill.getBoundingClientRect()
      const br = btn.getBoundingClientRect()
      setIndicator({ left: br.left - pr.left, width: br.width })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [theme])

  return (
    <Tooltip content={title || undefined}>
      <div
        ref={pillRef}
        dir="ltr"
        className="relative flex items-center gap-0.5 rounded-full p-1 border border-slate-200/70 bg-[rgba(255,255,255,0.85)] backdrop-blur-md shadow-sm dark:border-white/10 dark:bg-[rgba(23,23,23,0.88)]"
      >
        <span
          className="theme-switch-knob"
          style={{
            left: indicator?.left ?? 0,
            width: indicator?.width ?? 0,
            opacity: indicator ? 1 : 0,
          }}
        />
        <button
          data-theme="light"
          onClick={() => toggle()}
          className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-300 ${
            theme === 'light' ? 'text-amber-500' : 'text-slate-400 hover:text-slate-600 dark:text-neutral-500 dark:hover:text-white'
          }`}
          aria-label="Light mode"
          aria-pressed={theme === 'light'}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
        </button>
        <button
          data-theme="dark"
          onClick={() => toggle()}
          className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-300 ${
            theme === 'dark' ? 'text-blue-400' : 'text-slate-400 hover:text-slate-600 dark:text-neutral-500 dark:hover:text-white'
          }`}
          aria-label="Dark mode"
          aria-pressed={theme === 'dark'}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
        </button>
      </div>
    </Tooltip>
  )
}
