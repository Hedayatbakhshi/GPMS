import { GraduationCap } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

/**
 * Standalone brand island — fused to the top of the sidebar on desktop
 * (shared glass column, no gap). When the sidebar collapses to the icon
 * rail, the brand collapses with it to just the logo. Desktop only; the
 * mobile drawer keeps its own compact brand bar.
 */
export default function Brand({ collapsed = false, entrance = false }) {
  const { t } = useLanguage()

  // lg:sticky keeps the brand pinned at the top while the page scrolls (like
  // the sidebar below it — whose top-24 offset already accounts for the
  // brand's 64px + gap sitting above it).
  return (
    <div
      className={`${entrance ? 'brand-entrance' : ''} glass-edge glass-edge-glow aurora-hover relative z-0 flex h-16 w-full shrink-0 items-center gap-3 rounded-3xl border border-slate-200 bg-white/40 px-5 shadow-md shadow-slate-900/5 backdrop-blur-xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-white/10 lg:sticky lg:top-4 print:hidden ${
        collapsed ? 'justify-center px-0' : ''
      }`}
    >
      {/* Orbiting light ring around the island (see .orbit-ring in index.css) */}
      <span className="orbit-ring" aria-hidden="true" />
      <span className={`${entrance ? 'shell-element-enter' : ''} flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm shadow-brand-600/30`}>
        <GraduationCap className="h-5 w-5" />
      </span>
      <div className={`min-w-0 flex-1 ${collapsed ? 'hidden' : ''}`}>
        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{t('app.short')}</p>
        <p className="truncate text-[11px] text-slate-500 dark:text-neutral-400">{t('app.tagline')}</p>
      </div>
    </div>
  )
}
