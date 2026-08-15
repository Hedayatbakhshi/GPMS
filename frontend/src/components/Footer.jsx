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
    <footer className="island-entrance-up glass-edge aurora-hover relative z-0 mx-3 mb-3 rounded-3xl border border-slate-200 bg-white/30 px-6 py-4 shadow-md shadow-slate-900/5 backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/30 lg:mx-0 lg:mb-0 print:hidden">
      {/* Orbiting light ring around the island (see .orbit-ring in index.css) */}
      <span className="orbit-ring" aria-hidden="true" />
      <div className="flex flex-col items-center justify-center gap-1.5 text-center">
        <div className="flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-neutral-400">
          <GraduationCap className="h-4 w-4 text-brand-500" />
          <span>
            © {new Date().getFullYear()} shuTech. {t('footer.rights')}
          </span>
        </div>
        <p className="text-xs text-slate-400 dark:text-neutral-500">{t('app.short')} · v1.0</p>
      </div>
    </footer>
  )
}
