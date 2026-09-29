import { useState } from 'react'
import { FlaskConical, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { APP_VERSION, BETA_BANNER_KEY } from '../lib/appMeta'

// Temporary Beta banner (remove when the Beta period ends):
// localized pill (Beta / خدمات آزمایشی / آزمېښتي خپرونې) + one-line notice
// + version tag. Dismissal is persisted in localStorage so it stays gone.
export default function BetaBanner({ compact = false }) {
  const { t } = useLanguage()
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(BETA_BANNER_KEY) === '1'
    } catch {
      return false
    }
  })

  if (dismissed) return null

  function dismiss() {
    try {
      localStorage.setItem(BETA_BANNER_KEY, '1')
    } catch {
      /* storage unavailable — hide for this session only */
    }
    setDismissed(true)
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/90 px-3.5 text-amber-900 shadow-sm backdrop-blur-sm dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200 ${
        compact ? 'py-2 text-xs' : 'py-2.5 text-[13px]'
      }`}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <FlaskConical className="h-3.5 w-3.5" />
      </span>
      <span className="inline-flex shrink-0 items-center rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold leading-none text-white">
        {t('app.beta')} · v{APP_VERSION}
      </span>
      <span className="min-w-0 flex-1 leading-relaxed">{t('app.betaBanner')}</span>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-amber-600 transition hover:bg-amber-500/15 dark:text-amber-400"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
