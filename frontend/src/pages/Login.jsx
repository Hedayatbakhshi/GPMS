import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, GraduationCap, Loader2, Lock, LogIn, UserRound } from 'lucide-react'
import { useAuth, SESSION_NOTICE_KEY, SESSION_NOTICE_TAKEOVER } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { translateError } from '../utils/translateError'
import LanguageSwitcher from '../components/LanguageSwitcher'
import ThemeSwitch from '../components/ThemeSwitch'

export default function Login() {
  const { login, isAuthenticated, initializing } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  // "Your session was ended" banner: set only when the previous session was
  // killed mid-use by a 401 (account signed in elsewhere / token revoked
  // server-side) — never after a normal/inactivity/cross-tab logout. The
  // flag is cleared once shown so it never lingers across logins.
  const [sessionNotice] = useState(() => {
    if (sessionStorage.getItem(SESSION_NOTICE_KEY) !== SESSION_NOTICE_TAKEOVER) return null
    sessionStorage.removeItem(SESSION_NOTICE_KEY)
    return SESSION_NOTICE_TAKEOVER
  })

  if (initializing) {
    // Session is being restored — avoid flashing the form to logged-in users.
    return (
      <div className="login-shell flex min-h-screen items-center justify-center bg-[#F1F5F9] dark:bg-[#242424]">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600 dark:text-brand-400" />
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to='/dashboard' replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!username.trim() || !password) {
      setError(t('auth.login.required'))
      return
    }

    setSubmitting(true)
    try {
      await login(username.trim(), password)
      const from = location.state?.from || localStorage.getItem('gpms_last_route') || '/dashboard'
      navigate(from, { replace: true })
    } catch (err) {
      // Backend rejects bad credentials with an errors.* key (translated by
      // the API client via translationKey); raw fallbacks keep working.
      setError(translateError(err, t) || t('auth.login.error'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F1F5F9] px-4 py-10 dark:bg-[#242424]">
      {/* Floating gradient blobs — soft, slow-drifting orbs that give the
          background a living, breathing feel. pointer-events:none so they
          never intercept clicks. */}
      <div className="login-blob login-blob-1" aria-hidden="true" />
      <div className="login-blob login-blob-2" aria-hidden="true" />
      <div className="login-blob login-blob-3" aria-hidden="true" />

      {/* Language & theme controls — pinned to the physical top-right corner so
          they never move when switching between LTR (English) and RTL (Dari/Pashto).
          The pill keeps dir="ltr" internally so the buttons stay in the same
          order in every language. */}
      <LanguageSwitcher alwaysExpanded className="login-controls absolute right-4 top-4 z-10">
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-white/10" />
        <ThemeSwitch />
      </LanguageSwitcher>

      <div className="relative w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="login-logo-enter relative z-0 mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-brand-600 text-white shadow-lg shadow-brand-600/40">
            <GraduationCap className="h-7 w-7" />
          </span>
          <h1 className="login-title-enter text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('app.name')}</h1>
          <p className="login-subtitle-enter mt-1 text-sm text-slate-600 dark:text-neutral-400">{t('app.tagline')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
           className="login-form-enter login-form glass-edge relative rounded-3xl p-7"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('auth.login.title')}</h2>
          <p className="mt-0.5 mb-6 text-sm text-slate-600 dark:text-neutral-400">{t('auth.login.subtitle')}</p>

          {sessionNotice && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
            >
              <LogIn className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="block font-semibold">{t('auth.sessionEnded.title')}</span>
                {t('auth.sessionEnded.body')}
              </span>
            </div>
          )}

          {error && (
            <div className="login-error mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="username" className="label">
                {t('auth.login.username')}
              </label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute start-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="username"
                  type="text"
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input ps-10"
                  placeholder="admin"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="label">
                {t('auth.login.password')}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input ps-10 pe-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-neutral-800 dark:hover:text-brand-400"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('auth.login.loading')}
                </>
              ) : (
                t('auth.login.submit')
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
