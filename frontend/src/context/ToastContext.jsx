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
    bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    border: 'border-emerald-200 dark:border-emerald-800',
    text: 'text-emerald-700 dark:text-emerald-300',
    icon: 'text-emerald-500',
  },
  error: {
    bg: 'bg-rose-50 dark:bg-rose-950/60',
    border: 'border-rose-200 dark:border-rose-800',
    text: 'text-rose-700 dark:text-rose-300',
    icon: 'text-rose-500',
  },
  info: {
    bg: 'bg-sky-50 dark:bg-sky-950/60',
    border: 'border-sky-200 dark:border-sky-800',
    text: 'text-sky-700 dark:text-sky-300',
    icon: 'text-sky-500',
  },
  warning: {
    bg: 'bg-amber-50 dark:bg-amber-950/60',
    border: 'border-amber-200 dark:border-amber-800',
    text: 'text-amber-700 dark:text-amber-300',
    icon: 'text-amber-500',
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
        <Toast.Viewport className="fixed bottom-4 end-4 z-[9999] flex flex-col gap-2 w-[380px] max-w-[calc(100vw-2rem)]" style={{ listStyle: 'none' }} />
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
      duration={3000}
      className={`toast-item group relative overflow-hidden flex items-start gap-3 rounded-[11px] border p-4 shadow-lg backdrop-blur-sm ${colors.bg} ${colors.border} ${colors.text}`}
    >
      <Icon className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${colors.icon}`} />
      <Toast.Description className="text-sm font-medium flex-1">
        {toast.message}
      </Toast.Description>
      <Toast.Close asChild>
        <button className={`shrink-0 rounded-md p-1 opacity-60 transition-opacity hover:opacity-100 ${colors.text}`}>
          <X className="h-3.5 w-3.5" />
        </button>
      </Toast.Close>
      <span className="toast-progress" />
    </Toast.Root>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
