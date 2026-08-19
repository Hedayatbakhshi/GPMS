import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Loader2 } from 'lucide-react'

/**
 * Protected route (FR-011/012): unauthenticated visitors are redirected to
 * the login page; while the session is being restored a loader is shown.
 */
export default function ProtectedRoute() {
  const { isAuthenticated, initializing } = useAuth()
  const location = useLocation()

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-[#121212]">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-neutral-400">
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
          <span className="text-sm font-medium">GPMS</span>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
