import { GraduationCap } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

/**
 * FR-217: a consistent footer across the application.
 * © {current year} [shuTech]. Graduate Program Management System (GPMS). All rights reserved.
 */
export default function Footer() {
  const { t } = useLanguage()

  // Floating rounded island footer (Dynamic-Island style)
  return (
    <footer className="island-entrance-up relative glass-edge mx-3 mb-3 rounded-2xl border border-slate-200 bg-white/40 px-6 py-4 shadow-md shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/40 lg:mx-0 lg:mb-0">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-start">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <GraduationCap className="h-4 w-4 text-brand-500" />
          <span>
            © {new Date().getFullYear()} shuTech. {t('footer.rights')}
          </span>
        </div>
        <p className="text-xs text-slate-400 dark:text-slate-500">{t('app.short')} · v1.0</p>
      </div>
    </footer>
  )
}
