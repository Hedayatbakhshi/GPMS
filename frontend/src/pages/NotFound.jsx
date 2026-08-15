import { Link } from 'react-router-dom'
import { ArrowRight, Compass } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

export default function NotFound() {
  const { t } = useLanguage()

  return (
    <div className="relative flex min-h-[60vh] flex-col items-center justify-center overflow-hidden text-center">
      {/* Soft amber/brand backdrop blobs — matches the login page's treatment */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-amber-200/40 blur-3xl dark:bg-amber-900/20" />
        <div className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-brand-200/40 blur-3xl dark:bg-brand-900/20" />
      </div>
      <span className="relative z-0 mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
        {/* Animated light ring — same orbit-ring as the glass islands */}
        <span className="orbit-ring" aria-hidden="true" />
        <Compass className="h-8 w-8" />
      </span>
      <p className="text-5xl font-black tracking-tight text-slate-300 dark:text-neutral-700">404</p>
      <h1 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">{t('common.pageNotFound')}</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-neutral-400">{t('common.pageNotFoundHint')}</p>
      <Link to="/dashboard" className="btn-primary mt-6">
        {t('common.backToDashboard')}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" />
      </Link>
    </div>
  )
}
