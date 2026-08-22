import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children, footer, wide = false }) {
  const panelRef = useRef(null)
  const onCloseRef = useRef(onClose)

  // Track the latest onClose without re-running the focus effect below —
  // pages pass inline closures (e.g. () => setModalOpen(false)) that change
  // identity on every render; depending on onClose directly would re-focus
  // the panel on each keystroke and steal focus from the field being typed in.
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return

    // Remember what opened the modal so focus can return on close.
    const previouslyFocused = document.activeElement

    // Move focus into the panel — prefer the first real form control (input,
    // textarea, select, link) over the header close button so typing can
    // start immediately. Fall back to the first focusable, or the panel
    // itself (tabIndex=-1 makes it focusable without a visible ring).
    const panel = panelRef.current
    const focusables = () =>
      panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    const formControls = () =>
      panel.querySelectorAll('input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href]')
    if (panel) {
      const first = formControls()[0] || focusables()[0]
      if (first) first.focus()
      else panel.focus()
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (e.key === 'Tab') {
        // Trap Tab / Shift+Tab inside the panel so focus can't escape
        // into the page behind the modal.
        const list = focusables()
        if (list.length === 0) {
          e.preventDefault()
          return
        }
        const first = list[0]
        const last = list[list.length - 1]
        const active = document.activeElement
        if (e.shiftKey) {
          if (active === first || active === panel) {
            e.preventDefault()
            last.focus()
          }
        } else if (active === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previouslyFocused?.focus?.()
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="gpms-modal-backdrop absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        tabIndex={-1}
        className={`gpms-modal-panel relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl outline-none sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-900 ${
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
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
