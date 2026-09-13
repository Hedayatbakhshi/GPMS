import { createContext, useCallback, useContext, useMemo } from 'react'
import toast from 'react-hot-toast'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const push = useCallback(
    (type, message) => {
      toast[type](message)
    },
    [],
  )

  const value = useMemo(
    () => ({
      push,
      success: (msg) => push('success', msg),
      error: (msg) => push('error', msg),
      info: (msg) => toast(msg, { icon: 'ℹ️' }),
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
