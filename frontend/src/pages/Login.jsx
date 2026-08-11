import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, GraduationCap, Languages, Loader2, Lock, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import Stars from '../components/Stars'

export default function Login() {
  const { login, isAuthenticated, initializing } = useAuth()
  const { theme, toggle } = useTheme()
  const { t, lang, setLang, languages } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Sliding active-language indicator: measure the active button's position
  // inside the pill whenever the language (or viewport) changes, and let CSS
  // transition the thumb between positions. Pure positioning — no layout shift.
  const pillRef = useRef(null)
  const [indicator, setIndicator] = useState(null)

  useEffect(() => {
    const pill = pillRef.current
    const btn = pill?.querySelector(`[data-lang="${lang}"]`)
    if (!pill || !btn) return
    const measure = () => {
      const pr = pill.getBoundingClientRect()
      const br = btn.getBoundingClientRect()
      setIndicator({ left: br.left - pr.left, width: br.width })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [lang])

  if (initializing) {
    // Session is being restored — avoid flashing the form to logged-in users.
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-100 via-slate-50 to-slate-100 dark:from-brand-950 dark:via-slate-950 dark:to-slate-950">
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-100 via-slate-50 to-slate-100 px-4 py-10 dark:from-brand-950 dark:via-slate-950 dark:to-slate-950">
      {/* Twinkling stars — visible only in dark mode (CSS-controlled) */}
      <Stars />

      {/* Decorative glows */}
      <div className="pointer-events-none absolute -top-32 -start-32 h-96 w-96 rounded-full bg-brand-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -end-32 h-96 w-96 rounded-full bg-violet-600/10 blur-3xl" />

      {/* Language & theme controls — pinned to the physical top-right corner so
          they never move when switching between LTR (English) and RTL (Dari/Pashto).
          dir="ltr" keeps the buttons in the same order in every language. */}
      <div
        ref={pillRef}
        dir="ltr"
        className="lang-switcher-glow absolute right-4 top-4 z-10 flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/70 p-1 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:shadow-none"
      >
        {/* Sliding thumb behind the active language button */}
        <span
          className="switcher-indicator"
          style={{
            left: indicator?.left ?? 0,
            width: indicator?.width ?? 0,
            opacity: indicator ? 1 : 0,
          }}
        />
        {languages.map((l) => (
          <button
            key={l.code}
            data-lang={l.code}
            onClick={() => setLang(l.code)}
            className={`relative cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors duration-300 ${
              l.code === lang
                ? 'text-brand-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
            aria-label={l.label}
            aria-pressed={l.code === lang}
          >
            {l.native}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-white/10" />
        <button
          onClick={(e) => toggle(e.currentTarget)}
          className="theme-toggle-btn h-9 w-9 cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10 dark:hover:bg-white/10"
          aria-label="Toggle theme"
          aria-pressed={theme === 'dark'}
        >
          <span className="disc-container">
            <span className="sun-disc" />
            <span className="moon-disc" />
          </span>
        </button>
      </div>

      <div className="relative w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/40">
            <GraduationCap className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('app.name')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('app.tagline')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white/85 p-7 shadow-xl shadow-slate-900/10 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('auth.login.title')}</h2>
          <p className="mt-0.5 mb-6 text-sm text-slate-500 dark:text-slate-400">{t('auth.login.subtitle')}</p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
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
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input ps-10"
                  placeholder="••••••••"
                />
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
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white/70 p-4 shadow-md shadow-slate-900/5 backdrop-blur-md dark:border-slate-800 dark:bg-white/5">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Languages className="h-3.5 w-3.5" />
            {t('auth.login.demo')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => fillDemo('admin', 'admin123')}
              className="rounded-lg border border-slate-200/80 bg-white/60 px-3 py-2 text-start transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">admin</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">University Admin · admin123</p>
            </button>
            <button
              onClick={() => fillDemo('teacher01', '123456')}
              className="rounded-lg border border-slate-200/80 bg-white/60 px-3 py-2 text-start transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">teacher01</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Supervisor · 123456</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
