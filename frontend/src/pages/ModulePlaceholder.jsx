import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Construction } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { NAV_SECTIONS } from '../components/nav'

export default function ModulePlaceholder() {
  const { t } = useLanguage()
  const { pathname } = useLocation()

  const item = NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.to === pathname)
  const label = item ? t(item.label) : pathname

  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
        <Construction className="h-8 w-8" />
      </span>
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{label}</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">{t('common.comingSoonHint')}</p>
      <Link
        to="/dashboard"
        className="btn-primary mt-6"
      >
        {t('common.backToDashboard')}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" />
      </Link>
    </div>
  )
}
