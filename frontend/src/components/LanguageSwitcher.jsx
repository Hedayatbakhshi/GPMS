import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'

/**
 * Sliding language toggle pill — used in both the header and the login page.
 * The active language is underlined by a thumb that glides between the options.
 *
 * - alwaysExpanded (login page): the pill is always shown as a bare floating
 *   pill with optional children inside.
 * - default (header): the pill is always visible inline (no dropdown panel).
 */
export default function LanguageSwitcher({ className = '', pillClassName = '', alwaysExpanded = false, children }) {
  const { lang, setLang, languages } = useLanguage()
  const pillRef = useRef(null)
  const [indicator, setIndicator] = useState(null)

  // Slide the thumb to the active language button whenever it changes.
  useEffect(() => {
    const pill = pillRef.current
    const btn = pill?.querySelector(`[data-lang="${lang}"]`)
    if (!pill || !btn) return
    const measure = () => {
      const pr = pill.getBoundingClientRect()
      const br = btn.getBoundingClientRect()
      setIndicator({ left: br.left - pr.left, width: br.width })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [lang])

  const buttonClass = (active) =>
    `relative z-10 cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-bold tracking-wide transition-all duration-300 ${
      active
        ? 'text-brand-700 dark:text-white'
        : 'text-slate-400 hover:text-slate-700 dark:text-neutral-500 dark:hover:text-white'
    }`

  return (
    // The wrapper carries the caller's positioning classes — the login page
    // pins the pill to the physical top-right with `absolute right-4 top-4`,
    // which only works if it lands on an element that is otherwise in flow.
    // `relative` is added in the default (header) mode so the wrapper can
    // anchor a popover, but NOT in alwaysExpanded mode: `relative` and
    // `absolute` sit in the same layer, so adding both would leave `relative`
    // winning and the pill stuck as an in-flow flex item.
    <div className={alwaysExpanded ? className : `relative ${className}`.trim()}>
      <div
        ref={pillRef}
        dir="ltr"
        className={`relative flex items-center gap-0.5 rounded-full p-1 border border-slate-200/70 bg-[rgba(255,255,255,0.85)] backdrop-blur-md shadow-sm dark:border-white/10 dark:bg-[rgba(23,23,23,0.88)] ${pillClassName}`}
      >
        <span
          className="switcher-indicator"
          style={{
            left: indicator?.left ?? 0,
            width: indicator?.width ?? 0,
            opacity: indicator ? 1 : 0,
          }}
        />
        {languages.map((l) => (
          <button
            key={l.code}
            data-lang={l.code}
            onClick={() => setLang(l.code)}
            className={buttonClass(l.code === lang)}
            aria-label={l.label}
            aria-pressed={l.code === lang}
          >
            {l.native}
          </button>
        ))}
        {children}
      </div>
    </div>
  )
}
