import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Languages } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

// Sliding language switcher pill (moved up from the login page): the active
// language's button is underlined by a thumb that glides between the options.
// dir="ltr" keeps the button order stable across languages; the thumb
// position is measured from the pill, so it flips with the physical layout.
//
// - alwaysExpanded (login page): the pill is always shown as a bare floating
//   pill — children (e.g. a divider + theme switch) render inside it.
// - default (header): the full pill shows on md+; on small screens a compact
//   button opens the same pill as a popover so the header stays uncluttered.
export default function LanguageSwitcher({ className = '', pillClassName = '', alwaysExpanded = false, children }) {
  const { lang, setLang, languages } = useLanguage()
  const rootRef = useRef(null)
  const pillRef = useRef(null)
  const [indicator, setIndicator] = useState(null)
  const [open, setOpen] = useState(false)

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

  // Close the mobile popover on outside click or Escape.
  useEffect(() => {
    if (!open) return
    function onPointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = languages.find((l) => l.code === lang) ?? languages[0]

  const buttonClass = (active) =>
    // All labels are bold (font-bold) so the pill reads evenly; only the
    // color marks the active language.
    `relative cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-bold transition-colors duration-300 ${
      active
        ? 'text-brand-700 dark:text-white'
        : 'text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
    }`

  // alwaysExpanded callers (login) position the wrapper themselves; the
  // default mode needs `relative` to anchor the popover. Combining both
  // would leave `relative` winning over `absolute` in Tailwind's CSS order.
  return (
    <div ref={rootRef} className={alwaysExpanded ? className : `relative ${className}`}>
      {/* Compact toggle (mobile, header only) — opens the pill as a popover */}
      {!alwaysExpanded && (
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-neutral-300 dark:hover:bg-neutral-800 md:hidden"
          aria-label="Change language"
          aria-expanded={open}
        >
          <Languages className="h-4 w-4" />
          <span className="hidden sm:inline">{current.native}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Sliding pill — always shown on the login page, md+ in the header */}
      <div
        ref={pillRef}
        dir="ltr"
        className={`${alwaysExpanded ? 'flex' : 'hidden md:flex'} items-center gap-1 rounded-full p-1 ${alwaysExpanded ? 'bg-slate-100/60 dark:bg-neutral-800/60' : 'border border-slate-200/80 bg-white/70 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:shadow-none'} ${pillClassName}`}
      >
        {/* Language icon — a quiet prefix that identifies the pill's purpose */}
        <Languages className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
        <span
          className="switcher-indicator !rounded-full"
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

      {/* Mobile popover — same pill, anchored under the toggle */}
      {!alwaysExpanded && open && (
        <div
          dir="ltr"
          className="lang-popover absolute end-0 top-full z-30 mt-1 flex flex-col gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
        >
          {languages.map((l) => (
            <button
              key={l.code}
              onClick={() => {
                setLang(l.code)
                setOpen(false)
              }}
              className={`flex w-32 items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors hover:bg-slate-100 dark:hover:bg-neutral-700 ${
                l.code === lang ? 'font-bold text-brand-600 dark:text-brand-400' : 'text-slate-600 dark:text-neutral-300'
              }`}
              aria-label={l.label}
              aria-pressed={l.code === lang}
            >
              <span>{l.native}</span>
              <span className="text-xs text-slate-400">{l.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
