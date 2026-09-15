import { AlertCircle } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

const ACTIVE_KEY = { active: 'fields.active', inactive: 'fields.inactive' }

export function StatusBadge({ status }) {
  const { t } = useLanguage()
  const active = status === 'active' || status === true || status === 'yes'
  return (
    <span
      className={`badge ${
        active
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
          : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {t(ACTIVE_KEY[status] ?? status)}
    </span>
  )
}

export function Field({ label, children, hint, required, error, compact = false }) {
  return (
    <div>
      <label className={compact ? 'mb-1 block text-xs font-medium text-slate-700 dark:text-neutral-300' : 'label'}>
        {label}
        {required && <span className="ms-0.5 text-rose-500">*</span>}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-slate-500 dark:text-neutral-500">{hint}</p>
      )}
    </div>
  )
}

const STATUS_META = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300',
  submitted: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400',
  under_review: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
  pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
  approved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
  rejected: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400',
  confirmed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
  not_confirmed: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400',
  completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
}

const STATUS_KEY = {
  draft: 'fields.statusDraft',
  submitted: 'fields.statusSubmitted',
  under_review: 'fields.statusUnderReview',
  pending: 'fields.statusPending',
  approved: 'fields.statusApproved',
  verified: 'fields.statusVerified',
  rejected: 'fields.statusRejected',
  confirmed: 'fields.statusConfirmed',
  not_confirmed: 'fields.statusNotConfirmed',
  completed: 'fields.statusCompleted',
}

/** Workflow status options (value → translation key) for filter dropdowns. */
export const WORKFLOW_STATUS_OPTIONS = [
  ['draft', 'fields.statusDraft'],
  ['submitted', 'fields.statusSubmitted'],
  ['under_review', 'fields.statusUnderReview'],
  ['pending', 'fields.statusPending'],
  ['approved', 'fields.statusApproved'],
  ['rejected', 'fields.statusRejected'],
]

/** Color-coded badge for workflow statuses (suggestion / approval). */
export function WorkflowStatusBadge({ status }) {
  const { t } = useLanguage()
  return (
    <span className={`badge ${STATUS_META[status] ?? 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {t(STATUS_KEY[status] ?? status)}
    </span>
  )
}

export function FormError({ message }) {
  if (!message) return null
  return (
    <p className="sticky top-0 z-10 rounded-[11px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
      {message}
    </p>
  )
}
