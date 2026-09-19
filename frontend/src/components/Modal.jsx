import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children, footer, wide = false, xlWide = false }) {
  const panelRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const scrollRef = useRef({ speed: 0, el: null })

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return

    const previouslyFocused = document.activeElement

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
        const list = focusables()
        if (list.length === 0) { e.preventDefault(); return }
        const first = list[0]
        const last = list[list.length - 1]
        const active = document.activeElement
        if (e.shiftKey) {
          if (active === first || active === panel) { e.preventDefault(); last.focus() }
        } else if (active === last) {
          e.preventDefault(); first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previouslyFocused?.focus?.()
      scrollRef.current.speed = 0
      scrollRef.current.el = null
      scrollRef.current._looping = false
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
        className={`gpms-modal-panel relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-[var(--surface-popover)] shadow-2xl outline-none sm:rounded-3xl dark:border-neutral-700 ${
          xlWide ? 'sm:max-w-4xl' : wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-neutral-700">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-[11px] p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className="flex-1 min-h-0 overflow-y-auto px-5 py-5 outline-none"
          onMouseMove={(e) => {
            const body = e.currentTarget
            const EDGE = 80
            const MAX_SPEED = 8

            // Find the deepest scrollable container under the cursor so the
            // magnetic edge-scroll works in nested lists (e.g. the permission
            // panel inside the Roles modal), not just the modal body.
            // elementsFromPoint is missing in a few engines (and in jsdom) —
            // fall back to the modal body instead of throwing on every move.
            let target = body
            const els = typeof document.elementsFromPoint === 'function'
              ? document.elementsFromPoint(e.clientX, e.clientY)
              : []
            const scroller = els.find(
              (node) =>
                node.scrollHeight > node.clientHeight + 1 &&
                ['auto', 'scroll'].includes(getComputedStyle(node).overflowY),
            )
            if (scroller) target = scroller

            const rect = target.getBoundingClientRect()
            const y = e.clientY - rect.top
            const fromBottom = rect.height - y

            let speed = 0
            if (fromBottom > 0 && fromBottom < EDGE) {
              // Near bottom → scroll down, quadratic easing
              speed = MAX_SPEED * Math.pow(1 - fromBottom / EDGE, 2)
            } else if (y > 0 && y < EDGE) {
              // Near top → scroll up, quadratic easing
              speed = -MAX_SPEED * Math.pow(1 - y / EDGE, 2)
            }
            scrollRef.current.speed = speed
            scrollRef.current.el = target

            // Kick the rAF loop if it stopped
            if (Math.abs(speed) > 0.05) {
              // Lazy-start tick — the effect's cleanup handles cancel
              if (!scrollRef.current._looping) {
                scrollRef.current._looping = true
                const tick = () => {
                  const s = scrollRef.current.speed
                  const elNow = scrollRef.current.el
                  if (elNow && Math.abs(s) > 0.05) {
                    elNow.scrollTop += s
                    requestAnimationFrame(tick)
                  } else {
                    scrollRef.current._looping = false
                  }
                }
                requestAnimationFrame(tick)
              }
            }
          }}
          onMouseLeave={() => {
            scrollRef.current.speed = 0
          }}
        >{children}</div>

        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-neutral-700">{footer}</div>}
      </div>
    </div>
  )
}
