import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, GraduationCap, Languages, Loader2, Lock, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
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

  if (initializing) {
    // Session is being restored — avoid flashing the form to logged-in users.
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-100 via-slate-50 to-slate-100 dark:from-brand-950 dark:via-black dark:to-black">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600 dark:text-brand-400" />
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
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
      const from = location.state?.from || '/dashboard'
      navigate(from, { replace: true })
    } catch (err) {
      setError(err.message || t('auth.login.error'))
    } finally {
      setSubmitting(false)
    }
  }

  function fillDemo(u, p) {
    setUsername(u)
    setPassword(p)
    setError(null)
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-100 via-slate-50 to-slate-100 px-4 py-10 dark:from-brand-950 dark:via-black dark:to-black">
      {/* Decorative backdrop — soft brand-tinted blobs and a faint dot grid
          give the frosted card something to blur in light mode. */}
<div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="login-blob login-blob-1 absolute -left-28 -top-28 h-[26rem] w-[26rem] rounded-full bg-brand-300/60 blur-3xl dark:bg-brand-800/30" />
          <div className="login-blob login-blob-2 absolute -bottom-32 -right-20 h-[24rem] w-[24rem] rounded-full bg-violet-300/50 blur-3xl dark:bg-violet-900/25" />
          <div className="login-blob login-blob-3 absolute left-1/2 top-1/4 h-72 w-72 -translate-x-1/2 rounded-full bg-sky-200/60 blur-3xl dark:bg-sky-900/20" />
        <div
          className="absolute inset-0 opacity-40 dark:opacity-15"
          style={{
            backgroundImage: 'radial-gradient(circle, rgb(79 70 229 / 0.16) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
      </div>

      {/* Language & theme controls — pinned to the physical top-right corner so
          they never move when switching between LTR (English) and RTL (Dari/Pashto).
          The pill keeps dir="ltr" internally so the buttons stay in the same
          order in every language. */}
      <LanguageSwitcher alwaysExpanded className="absolute right-4 top-4 z-10">
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-white/10" />
        <ThemeSwitch />
      </LanguageSwitcher>

      <div className="relative w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="relative z-0 mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-brand-600 text-white shadow-lg shadow-brand-600/40 shining">
            {/* Animated light ring — same orbit-ring as the glass islands */}
            <span className="orbit-ring" aria-hidden="true" />
            <GraduationCap className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('app.name')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">{t('app.tagline')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="glass-edge card-entrance relative rounded-3xl border border-slate-300/70 bg-white/40 p-7 shadow-2xl shadow-brand-900/10 backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/50"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('auth.login.title')}</h2>
          <p className="mt-0.5 mb-6 text-sm text-slate-500 dark:text-neutral-400">{t('auth.login.subtitle')}</p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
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
                  className="absolute end-3 top-1/2 -translate-y-1/2 rounded-xl p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-neutral-800 dark:hover:text-brand-400"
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

        {/* Demo accounts */}
        <div
          className="glass-edge card-entrance relative mt-6 rounded-3xl border border-slate-200 bg-white/60 p-4 shadow-md shadow-slate-900/5 backdrop-blur-md dark:border-neutral-800 dark:bg-white/5 shining"
          style={{ animationDelay: '120ms' }}
        >
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            <Languages className="h-3.5 w-3.5" />
            {t('auth.login.demo')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => fillDemo('admin', 'admin123')}
              title="admin / admin123"
              className="group rounded-xl border border-slate-200/80 bg-white/60 px-3 py-2 text-start transition hover:border-brand-300 hover:bg-white hover:shadow-md hover:shadow-brand-600/10 dark:border-white/10 dark:bg-white/5 dark:hover:border-brand-700 dark:hover:bg-white/10"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">admin</p>
              <p className="text-xs text-slate-500 dark:text-neutral-400">University Admin · ••••••••</p>
            </button>
            <button
              onClick={() => fillDemo('teacher01', '123456')}
              title="teacher01 / 123456"
              className="group rounded-xl border border-slate-200/80 bg-white/60 px-3 py-2 text-start transition hover:border-brand-300 hover:bg-white hover:shadow-md hover:shadow-brand-600/10 dark:border-white/10 dark:bg-white/5 dark:hover:border-brand-700 dark:hover:bg-white/10"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">teacher01</p>
              <p className="text-xs text-slate-500 dark:text-neutral-400">Supervisor · ••••••</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
