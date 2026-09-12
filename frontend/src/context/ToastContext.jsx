import { createContext, useCallback, useContext, useMemo } from 'react'
import { toast as sonner } from 'sonner'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const push = useCallback(
    (type, message) => {
      sonner[type](message)
    },
    [],
  )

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
      {children}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
