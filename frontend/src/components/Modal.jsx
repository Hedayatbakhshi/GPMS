import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children, footer, wide = false }) {
  const panelRef = useRef(null)

  useEffect(() => {
    if (!open) return

    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-900 ${
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        } animate-[gpms-modal-in_.2s_ease-out]`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-neutral-700">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-neutral-700">{footer}</div>}
      </div>
    </div>
  )
}
