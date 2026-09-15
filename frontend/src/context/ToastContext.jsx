import { createContext, useCallback, useContext, useMemo, useState, useRef } from 'react'
import * as Toast from '@radix-ui/react-toast'
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, X } from 'lucide-react'

const ToastContext = createContext(null)

const ICONS = {
  success: CircleCheckIcon,
  error: OctagonXIcon,
  info: InfoIcon,
  warning: TriangleAlertIcon,
}

const COLORS = {
  success: {
    bg: 'bg-white/90 dark:bg-neutral-800/90',
    border: 'border-emerald-200/60 dark:border-emerald-800/40',
    text: 'text-slate-800 dark:text-neutral-100',
    iconWrap: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400',
  },
  error: {
    bg: 'bg-white/90 dark:bg-neutral-800/90',
    border: 'border-rose-200/60 dark:border-rose-800/40',
    text: 'text-slate-800 dark:text-neutral-100',
    iconWrap: 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400',
  },
  info: {
    bg: 'bg-white/90 dark:bg-neutral-800/90',
    border: 'border-sky-200/60 dark:border-sky-800/40',
    text: 'text-slate-800 dark:text-neutral-100',
    iconWrap: 'bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400',
  },
  warning: {
    bg: 'bg-white/90 dark:bg-neutral-800/90',
    border: 'border-amber-200/60 dark:border-amber-800/40',
    text: 'text-slate-800 dark:text-neutral-100',
    iconWrap: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400',
  },
}

const EXIT_DURATION = 300

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const push = useCallback((type, message) => {
    const id = ++idRef.current
    setToasts((prev) => [...prev, { id, type, message, open: true }])
  }, [])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.map((t) => t.id === id ? { ...t, open: false } : t))
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, EXIT_DURATION)
  }, [])

  const value = useMemo(
    () => ({
      push,
      success: (msg) => push('success', msg),
      error: (msg) => push('error', msg),
      info: (msg) => push('info', msg),
      warning: (msg) => push('warning', msg),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={value}>
      <Toast.Provider swipeDirection="start">
        {children}
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
        <Toast.Viewport className="fixed bottom-4 end-4 z-[9999] flex flex-col gap-2.5 w-[380px] max-w-[calc(100vw-1.5rem)]" style={{ listStyle: 'none' }} />
      </Toast.Provider>
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onDismiss }) {
  const colors = COLORS[toast.type] || COLORS.info
  const Icon = ICONS[toast.type] || InfoIcon

  return (
    <Toast.Root
      open={toast.open}
      onOpenChange={(open) => { if (!open) onDismiss(toast.id) }}
      duration={4500}
      className={`toast-item group relative overflow-hidden flex items-start gap-3 rounded-2xl border px-3.5 py-3 shadow-xl backdrop-blur-xl ${colors.bg} ${colors.border}`}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${colors.iconWrap}`}>
        <Icon className="h-4 w-4" />
      </span>
      <Toast.Description className={`text-[13px] font-medium leading-5 flex-1 pt-1 ${colors.text}`}>
        {toast.message}
      </Toast.Description>
      <Toast.Close asChild>
        <button className="shrink-0 rounded-full p-1.5 text-slate-400 transition hover:bg-black/5 hover:text-slate-600 dark:text-neutral-500 dark:hover:bg-white/10 dark:hover:text-neutral-300" aria-label="Dismiss">
          <X className="h-3.5 w-3.5" />
        </button>
      </Toast.Close>
    </Toast.Root>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
