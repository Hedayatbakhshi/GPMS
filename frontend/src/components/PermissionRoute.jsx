import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

/**
 * Page-level permission gate (SEC-012, FR-045): even with a valid session,
 * a page is only rendered when the user holds the required permission.
 */
export default function PermissionRoute({ perm, children }) {
  const { hasPermission } = useAuth()
  const { t } = useLanguage()

  if (!hasPermission(perm)) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <ShieldAlert className="h-7 w-7" />
        </span>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">403 — {t('common.accessDenied')}</h1>
        <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-neutral-400">
          {t('common.accessDeniedHint')}
        </p>
      </div>
    )
  }

  return children
}
