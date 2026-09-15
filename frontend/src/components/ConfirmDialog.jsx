import { AlertTriangle, Loader2 } from 'lucide-react'
import Modal from './Modal'
import { useLanguage } from '../context/LanguageContext'

/**
 * Generic destructive-action confirmation. Defaults to delete wording; pass
 * `message`, `confirmLabel` and/or `busyLabel` to reuse it for other
 * irreversible actions (e.g. force sign-out).
 */
export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  hint,
  busy = false,
  message,
  confirmLabel,
  busyLabel,
}) {
  const { t } = useLanguage()

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title || t('crud.confirmDelete')}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className="btn-ghost">
            {t('crud.cancel')}
          </button>
          <button onClick={onConfirm} disabled={busy} className="btn-danger">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? (busyLabel ?? t('crud.deleting')) : (confirmLabel ?? t('crud.delete'))}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-medium text-slate-800 dark:text-neutral-200">
            {message ?? t('crud.confirmDelete')}
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">
            {hint ?? t('crud.confirmDeleteHint')}
          </p>
        </div>
      </div>
    </Modal>
  )
}
