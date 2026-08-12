import { Link } from 'react-router-dom'
import { ArrowRight, Compass } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

export default function NotFound() {
  const { t } = useLanguage()

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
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
