import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BadgeCheck, Bell, Inbox, Stamp } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

/**
 * Header approval bell: surfaces pending library approvals and verification
 * forms. Each source is permission-gated; the badge shows the combined
 * pending count, and the dropdown links straight to the filtered pages.
 */
export default function ApprovalBell({ open, onToggle, onClose }) {
  const { hasPermission } = useAuth()
  const { t, dir } = useLanguage()
  const navigate = useNavigate()
  const [approvals, setApprovals] = useState([])
  const [verifications, setVerifications] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const rootRef = useRef(null)

  const canApprove = hasPermission('document.approve')
  const canVerify = hasPermission('verification.view')

  const load = useCallback(async () => {
    setLoading(true)
    let count = 0
    if (canApprove) {
      try {
        const res = await api('/document-approvals?status=pending&per_page=5')
        setApprovals(res.data?.data ?? [])
        count += res.data?.total ?? 0
      } catch {
        setApprovals([])
      }
    } else {
      setApprovals([])
    }
    if (canVerify) {
      try {
        const res = await api('/verification-forms?status=pending&per_page=5')
        setVerifications(res.data?.data ?? [])
        count += res.data?.total ?? 0
      } catch {
        setVerifications([])
      }
    } else {
      setVerifications([])
    }
    setTotal(count)
    setLoading(false)
  }, [canApprove, canVerify])

  // Refresh on mount and whenever the dropdown is reopened.
  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (open) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Close on outside click or Escape.
  useEffect(() => {
    function onPointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) onClose()
    }
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  function go(path) {
    onClose()
    navigate(path)
  }

  const empty = total === 0 && !loading

  // No approval surfaces visible to this user — hide the bell entirely.
  if (!canApprove && !canVerify) return null

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={onToggle}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        aria-label={t('header.notifications')}
        title={t('header.notifications')}
      >
        <Bell className="h-4 w-4" />
        {total > 0 && (
          <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-900">
            {total > 99 ? '99+' : total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-full z-30 mt-1 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-700">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('header.notifications')}</p>
            {total > 0 && (
              <span className="badge bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">{total}</span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {empty && (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <Inbox className="h-6 w-6 text-slate-300 dark:text-slate-600" />
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('header.noNotifications')}</p>
              </div>
            )}

            {canApprove && approvals.length > 0 && (
              <div className="border-b border-slate-100 py-1 dark:border-slate-700">
                <p className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  <Stamp className="h-3.5 w-3.5" />
                  {t('header.pendingApprovals')}
                </p>
                {approvals.map((row) => (
                  <button
                    key={row.document_approval_id}
                    onClick={() => go('/document-approvals?status=pending')}
                    className="flex w-full items-start gap-2 px-4 py-2 text-start transition hover:bg-slate-50 dark:hover:bg-slate-700/50"
                  >
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                        {row.receiving_document?.student_program?.student?.name ?? t('fields.student')}
                      </span>
                      <span className="block truncate text-xs text-slate-400 dark:text-slate-500">
                        {row.receiving_document?.student_program?.student?.registration_number}
                      </span>
                    </span>
                  </button>
                ))}
                <button
                  onClick={() => go('/document-approvals?status=pending')}
                  className="flex w-full items-center gap-1 px-4 py-1.5 text-start text-xs font-medium text-brand-600 transition hover:bg-slate-50 dark:text-brand-400 dark:hover:bg-slate-700/50"
                >
                  {t('header.viewAll')}
                  {dir === 'rtl' ? <ArrowLeft className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                </button>
              </div>
            )}

            {canVerify && verifications.length > 0 && (
              <div className="py-1">
                <p className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {t('header.pendingVerifications')}
                </p>
                {verifications.map((row) => (
                  <button
                    key={row.verification_form_id}
                    onClick={() => go('/verification-forms?status=pending')}
                    className="flex w-full items-start gap-2 px-4 py-2 text-start transition hover:bg-slate-50 dark:hover:bg-slate-700/50"
                  >
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                        {row.student_program?.student?.name ?? t('fields.student')}
                      </span>
                      <span className="block truncate text-xs text-slate-400 dark:text-slate-500">
                        {row.student_program?.student?.registration_number}
                      </span>
                    </span>
                  </button>
                ))}
                <button
                  onClick={() => go('/verification-forms?status=pending')}
                  className="flex w-full items-center gap-1 px-4 py-1.5 text-start text-xs font-medium text-brand-600 transition hover:bg-slate-50 dark:text-brand-400 dark:hover:bg-slate-700/50"
                >
                  {t('header.viewAll')}
                  {dir === 'rtl' ? <ArrowLeft className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
