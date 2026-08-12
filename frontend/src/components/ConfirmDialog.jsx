import { AlertTriangle, Loader2 } from 'lucide-react'
import Modal from './Modal'
import { useLanguage } from '../context/LanguageContext'

export default function ConfirmDialog({ open, onClose, onConfirm, title, hint, busy = false }) {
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
            {busy ? t('crud.deleting') : t('crud.delete')}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-medium text-slate-800 dark:text-neutral-200">{t('crud.confirmDelete')}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
            {hint ?? t('crud.confirmDeleteHint')}
          </p>
        </div>
      </div>
    </Modal>
  )
}
