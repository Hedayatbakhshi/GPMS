import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import Modal from '../components/Modal'
import { useLanguage } from '../context/LanguageContext'

/**
 * Adds an "unsaved changes" confirmation when closing a dirty modal form.
 *
 * Replace the form Modal's `onClose` with `requestClose` (this also covers
 * the backdrop click, the X button and Escape — they all funnel through the
 * Modal's onClose prop) and the Cancel button's onClick too. When the form
 * is dirty, closing shows a confirm panel; otherwise it closes immediately.
 *
 * Returns `{ requestClose, dialog }` — render `{dialog}` once in the page.
 */
export default function useDirtyModalClose(dirty, onConfirmedClose) {
  const { t } = useLanguage()
  const [confirmOpen, setConfirmOpen] = useState(false)

  function requestClose() {
    if (dirty) {
      setConfirmOpen(true)
    } else {
      onConfirmedClose()
    }
  }

  function confirmClose() {
    setConfirmOpen(false)
    onConfirmedClose()
  }

  const dialog = (
    <Modal
      open={confirmOpen}
      onClose={() => setConfirmOpen(false)}
      title={t('common.unsavedTitle')}
      footer={
        <>
          <button onClick={() => setConfirmOpen(false)} className="btn-ghost">
            {t('crud.cancel')}
          </button>
          <button onClick={confirmClose} className="btn-danger">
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
          <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">{t('common.unsavedHint')}</p>
        </div>
      </div>
    </Modal>
  )

  return { requestClose, dialog }
}
