import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import Modal from '../components/Modal'
import { useLanguage } from '../context/LanguageContext'

/**
 * Derives "dirty" for a modal create/edit form without per-page wiring:
 * snapshots `form` the instant the modal opens, then reports true while the
 * modal is open and any field has diverged from that snapshot. Requires the
 * page's `form` state and `modalOpen` state (the standard useCrud pattern).
 */
export function useDirtyModalForm(form, open) {
  const snapshotRef = useRef(form)
  const prevOpenRef = useRef(open)

  useEffect(() => {
    // Snapshot only on the open transition (false → true), not on edits.
    if (open && !prevOpenRef.current) {
      snapshotRef.current = form
    }
    prevOpenRef.current = open
  }, [open, form])

  return open && Object.keys(form).some((k) => form[k] !== snapshotRef.current[k])
}

/**
 * Warns before leaving the page while a form has unsaved edits.
 *
 * Pass `dirty` = true while edits exist; the hook returns `{ dialog }` to
 * render once in the page. It blocks:
 *  - browser refresh / close / tab-away (beforeunload), and
 *  - in-app navigation via internal anchor clicks (sidebar, header, quick
 *    links…) — those open a confirm dialog with Discard / Cancel.
 *
 * Programmatic navigations (e.g. after a successful save) are not blocked —
 * clear `dirty` first (close the modal / reset state) and they pass through.
 */
export default function useUnsavedChangesGuard(dirty) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  // The href the user was trying to leave to, or null when no prompt is open.
  const [pending, setPending] = useState(null)

  useEffect(() => {
    if (!dirty) {
      setPending(null)
      return
    }

    // Browser-level: refresh, close, tab away.
    const onBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }

    // In-app: intercept internal anchor clicks in the capture phase so we
    // beat the router's own handler. Modifier clicks (cmd/ctrl+click) and
    // external / download / new-tab links are left alone.
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target.closest?.('a[href]')
      if (!a) return
      if (a.target === '_blank' || a.hasAttribute('download')) return
      const href = a.getAttribute('href')
      if (!href || !href.startsWith('/')) return
      if (href === window.location.pathname + window.location.search) return
      e.preventDefault()
      setPending(href)
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])

  const confirmLeave = useCallback(() => {
    const href = pending
    setPending(null)
    if (href) navigate(href)
  }, [pending, navigate])

  const cancelLeave = useCallback(() => setPending(null), [])

  const dialog = (
    <Modal
      open={Boolean(pending)}
      onClose={cancelLeave}
      title={t('common.unsavedTitle')}
      footer={
        <>
          <button onClick={cancelLeave} className="btn-ghost">
            {t('crud.cancel')}
          </button>
          <button onClick={confirmLeave} className="btn-danger">
            {t('common.discard')}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-medium text-slate-800 dark:text-neutral-200">{t('common.unsavedTitle')}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">{t('common.unsavedHint')}</p>
        </div>
      </div>
    </Modal>
  )

  return { dialog }
}
