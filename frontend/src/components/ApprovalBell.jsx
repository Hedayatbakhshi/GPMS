import {useCallback, useEffect, useRef, useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft, ArrowRight, BadgeCheck, Bell, Inbox, Stamp} from 'lucide-react'
import {api} from '../api/client'
import {useAuth} from '../context/AuthContext'
import {useLanguage} from '../context/LanguageContext'
import Tooltip from './Tooltip'

const REFRESH_MS = 60000 // keep the badge fresh while the app is open (silent)
const CLOSE_MS = 300 // exit animation duration (matches the CSS)

/**
 * Header approval bell: surfaces pending library approvals and verification
 * forms. Each source is permission-gated; the badge shows the combined
 * pending count, and the dropdown links straight to the filtered pages.
 */
export default function ApprovalBell({open, onToggle, onClose, refreshMs = REFRESH_MS}) {
    const {hasPermission} = useAuth()
    const {t, dir} = useLanguage()
    const navigate = useNavigate()
    const [approvals, setApprovals] = useState([])
    const [verifications, setVerifications] = useState([])
    const [total, setTotal] = useState(0)
    const [closing, setClosing] = useState(false) // panel stays mounted during the exit
    const rootRef = useRef(null)
    const reqRef = useRef(0) // staleness guard for overlapping fetches
    const closeTimerRef = useRef(null)

    const canApprove = hasPermission('document.approve')
    const canVerify = hasPermission('verification.view')

    // Every refresh is silent: the panel always renders the last known data
    // (there is no loading flip that could hide the empty state), and stale
    // responses from overlapping fetches are dropped so the badge/panel can't
    // flicker out of order.
    const load = useCallback(async () => {
        const id = ++reqRef.current
        const [a, v] = await Promise.all([
            canApprove
                ? api('/document-approvals?status=pending&per_page=5')
                    .then((res) => ({list: res.data?.data ?? [], total: res.data?.total ?? 0}))
                    .catch(() => null)
                : Promise.resolve({list: [], total: 0}),
            canVerify
                ? api('/verification-forms?status=pending&per_page=5')
                    .then((res) => ({list: res.data?.data ?? [], total: res.data?.total ?? 0}))
                    .catch(() => null)
                : Promise.resolve({list: [], total: 0}),
        ])
        if (id !== reqRef.current) return
        // Keep last-known data unless every active source refreshed successfully,
        // so a transient API error never blanks the badge/panel.
        if ((!canApprove || a) && (!canVerify || v)) {
            setApprovals(canApprove ? a.list : [])
            setVerifications(canVerify ? v.list : [])
            setTotal((a?.total ?? 0) + (v?.total ?? 0))
        }
    }, [canApprove, canVerify])

    // Load once on mount; reopening refreshes silently — the panel content
    // (including the empty state) never flashes or "blinks".
    useEffect(() => {
        load()
    }, [load])

    // Periodic silent refresh so the badge stays fresh without reopening.
    useEffect(() => {
        if (refreshMs <= 0) return
        const id = window.setInterval(load, refreshMs)
        return () => window.clearInterval(id)
    }, [load, refreshMs])

    useEffect(() => {
        if (open) load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open])

    // Play the 500ms exit animation, then tell the header to close. The `open`
    // guard matters: the outside-click/Escape listeners are always active, so
    // without it a stray click while the panel is closed would flash it open.
    const requestClose = useCallback(() => {
        if (!open || closing) return
        setClosing(true)
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = window.setTimeout(() => {
            setClosing(false)
            onClose()
        }, CLOSE_MS)
    }, [open, closing, onClose])

    // Clear any pending close timer on unmount.
    useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

    // Close on outside click or Escape — with the exit animation.
    useEffect(() => {
        function onPointerDown(e) {
            if (rootRef.current && !rootRef.current.contains(e.target)) requestClose()
        }

        function onKey(e) {
            if (e.key === 'Escape') requestClose()
        }

        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
            document.removeEventListener('keydown', onKey)
        }
    }, [requestClose])

    // Clicking the bell: open, close (animated), or cancel a mid-exit close.
    function handleToggle() {
        if (closing) {
            // Reopening during the exit cancels it — the panel glides back open.
            window.clearTimeout(closeTimerRef.current)
            setClosing(false)
            return
        }
        if (open) {
            requestClose()
        } else {
            onToggle()
        }
    }

    function go(path) {
        requestClose()
        navigate(path)
    }

    const empty = total === 0

    // No approval surfaces visible to this user — hide the bell entirely.
    if (!canApprove && !canVerify) return null

    return (
        <div ref={rootRef} className="relative">
            <Tooltip content={t('header.notifications')}>
                <button
                    onClick={handleToggle}
                    className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/70 bg-white/70 backdrop-blur-md shadow-sm text-slate-500 transition hover:bg-white hover:text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-200"
                    aria-label={t('header.notifications')}
                >
                    <Bell className="h-[18px] w-[18px]"/>
                    {total > 0 && (
                        <span className="absolute -end-0 -top-0 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-neutral-900">
              {total > 99 ? '99+' : total}
            </span>
                    )}
                </button>
            </Tooltip>

            {(open || closing) && (
                <div
                    className={`${closing ? 'notification-panel-out' : 'notification-panel'} absolute end-0 top-full z-30 mt-1 w-80 overflow-hidden rounded-[11px] border border-slate-200 bg-[#F8F9FF] shadow-lg dark:border-neutral-700 dark:bg-neutral-800`}
                >
                    <div
                        className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-neutral-700">
                        <p className="text-sm font-semibold text-slate-800 dark:text-neutral-100">{t('header.notifications')}</p>
                        {total > 0 && (
                            <span
                                className="badge bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">{total}</span>
                        )}
                    </div>

                    <div tabIndex={0} onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            e.currentTarget.scrollBy({top: e.key === 'ArrowDown' ? 120 : -120, behavior: 'smooth'})
                        }
                    }} className="max-h-80 overflow-y-auto outline-none">
                        {empty && (
                            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                                <Inbox className="h-6 w-6 text-slate-300 dark:text-neutral-600"/>
                                <p className="text-sm text-slate-600 dark:text-neutral-400">{t('header.noNotifications')}</p>
                            </div>
                        )}

                        {canApprove && approvals.length > 0 && (
                            <div className="border-b border-slate-100 py-1 dark:border-neutral-700">
                                <p className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-500">
                                    <Stamp className="h-3.5 w-3.5"/>
                                    {t('header.pendingApprovals')}
                                </p>
                                {approvals.map((row) => (
                                    <button
                                        key={row.document_approval_id}
                                        onClick={() => go('/document-approvals?status=pending')}
                                        className="flex w-full items-start gap-2 px-4 py-2 text-start transition hover:bg-slate-50 dark:hover:bg-neutral-700/50"
                                    >
                                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"/>
                                        <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-700 dark:text-neutral-200">
                        {row.receiving_document?.student_program?.student?.name ?? t('fields.student')}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-neutral-500">
                        {row.receiving_document?.student_program?.student?.registration_number}
                      </span>
                    </span>
                                    </button>
                                ))}
                                <button
                                    onClick={() => go('/document-approvals?status=pending')}
                                    className="flex w-full items-center gap-1 px-4 py-1.5 text-start text-xs font-medium text-brand-600 transition hover:bg-slate-50 dark:text-brand-400 dark:hover:bg-neutral-700/50"
                                >
                                    {t('header.viewAll')}
                                    {dir === 'rtl' ? <ArrowLeft className="h-3 w-3"/> :
                                        <ArrowRight className="h-3 w-3"/>}
                                </button>
                            </div>
                        )}

                        {canVerify && verifications.length > 0 && (
                            <div className="py-1">
                                <p className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-500">
                                    <BadgeCheck className="h-3.5 w-3.5"/>
                                    {t('header.pendingVerifications')}
                                </p>
                                {verifications.map((row) => (
                                    <button
                                        key={row.verification_form_id}
                                        onClick={() => go('/verification-forms?status=pending')}
                                        className="flex w-full items-start gap-2 px-4 py-2 text-start transition hover:bg-slate-50 dark:hover:bg-neutral-700/50"
                                    >
                                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"/>
                                        <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-700 dark:text-neutral-200">
                        {row.student_program?.student?.name ?? t('fields.student')}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-neutral-500">
                        {row.student_program?.student?.registration_number}
                      </span>
                    </span>
                                    </button>
                                ))}
                                <button
                                    onClick={() => go('/verification-forms?status=pending')}
                                    className="flex w-full items-center gap-1 px-4 py-1.5 text-start text-xs font-medium text-brand-600 transition hover:bg-slate-50 dark:text-brand-400 dark:hover:bg-neutral-700/50"
                                >
                                    {t('header.viewAll')}
                                    {dir === 'rtl' ? <ArrowLeft className="h-3 w-3"/> :
                                        <ArrowRight className="h-3 w-3"/>}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
