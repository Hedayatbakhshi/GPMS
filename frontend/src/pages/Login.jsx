import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, GraduationCap, Languages, Loader2, Lock, Plus, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { api } from '../api/client'
import LanguageSwitcher from '../components/LanguageSwitcher'
import ThemeSwitch from '../components/ThemeSwitch'

/** Default demo accounts — always visible. */
const BASE_ACCOUNTS = [
  {
    username: 'superadmin',
    password: 'admin123',
    icon: '🔑',
    iconBg: 'bg-violet-600',
    badge: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    roleLabel: 'Super Admin',
    scope: 'System-wide access — manages all universities, users, and roles',
    builtin: true,
  },
  {
    username: 'admin',
    password: 'admin123',
    icon: '🏛',
    iconBg: 'bg-blue-600',
    badge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    roleLabel: 'University Admin',
    scope: 'University scope — faculties, departments, students, defenses',
    builtin: true,
  },
  {
    username: 'teacher01',
    password: '123456',
    icon: '👨‍🏫',
    iconBg: 'bg-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    roleLabel: 'Supervisor Teacher',
    scope: 'Assigned students only — reviews proposals, participates in defenses',
    builtin: true,
  },
]

/** Additional demo accounts — created by the seed button. */
const EXTRA_ACCOUNTS = [
  {
    username: 'sysadmin',
    password: 'demo123',
    icon: '🏫',
    iconBg: 'bg-sky-600',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    roleLabel: 'Univ. System Admin',
    scope: 'Single university — manages its faculties, departments, users and data',
    builtin: false,
  },
  {
    username: 'facadmin',
    password: 'demo123',
    icon: '📚',
    iconBg: 'bg-amber-600',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    roleLabel: 'Faculty Admin',
    scope: 'Faculty scope — departments, students, committees, supervisors, defenses',
    builtin: false,
  },
  {
    username: 'deptadmin',
    password: 'demo123',
    icon: '🏢',
    iconBg: 'bg-rose-600',
    badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    roleLabel: 'Department Admin',
    scope: 'Department scope — programs, students, proposals, defenses, evaluations',
    builtin: false,
  },
  {
    username: 'teachadmin',
    password: 'demo123',
    icon: '📋',
    iconBg: 'bg-teal-600',
    badge: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    roleLabel: 'Teaching Admin',
    scope: 'Department scope — registers programs, updates records, no deletes',
    builtin: false,
  },
]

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
  const [seeded, setSeeded] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [seedError, setSeedError] = useState(null)

  if (initializing) {
    // Session is being restored — avoid flashing the form to logged-in users.
    return (
      <div className="login-shell flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-100 via-slate-50 to-surface dark:from-brand-950 dark:via-black dark:to-black">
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

  async function handleSeed() {
    setSeeding(true)
    setSeedError(null)
    try {
      await api('/seed-demo-users', { method: 'POST' })
      setSeeded(true)
    } catch (err) {
      setSeedError(err.message || 'Failed to seed demo users')
    } finally {
      setSeeding(false)
    }
  }

  const allAccounts = seeded ? [...BASE_ACCOUNTS, ...EXTRA_ACCOUNTS] : BASE_ACCOUNTS

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-100 via-slate-50 to-surface px-4 py-10 dark:from-brand-950 dark:via-black dark:to-black">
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
            {/* Animated light ring — same orbit-ring as the glass islands */}
            <span className="orbit-ring" aria-hidden="true" />
            <GraduationCap className="h-7 w-7" />
          </span>
          <h1 className="login-title-enter text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('app.name')}</h1>
          <p className="login-subtitle-enter mt-1 text-sm text-slate-500 dark:text-neutral-400">{t('app.tagline')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
           className="login-form-enter login-form glass-edge relative rounded-3xl p-7"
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
          className="login-demo-enter login-demo glass-edge relative mt-6 rounded-3xl p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
              <Languages className="h-3.5 w-3.5" />
              {t('auth.login.demo')}
            </p>
            {!seeded && (
              <button
                onClick={handleSeed}
                disabled={seeding}
                className="flex items-center gap-1 rounded-full border border-dashed border-slate-300 bg-slate-50/80 px-2.5 py-1 text-[10px] font-semibold text-slate-500 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-600 dark:border-white/15 dark:bg-white/5 dark:text-neutral-400 dark:hover:border-brand-600 dark:hover:text-brand-400"
              >
                {seeding ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Plus className="h-3 w-3" />
                )}
                Create Demo Users
              </button>
            )}
          </div>

          {seedError && (
            <p className="mb-2 text-xs text-red-500 dark:text-red-400">{seedError}</p>
          )}

          <div className="space-y-2.5">
            {allAccounts.map((acc) => (
              <button
                key={acc.username}
                onClick={() => fillDemo(acc.username, acc.password)}
                title={`${acc.username} / ${acc.password}`}
                className="group flex w-full items-start gap-3 rounded-xl border border-slate-200/80 bg-white/60 px-3.5 py-3 text-start transition hover:border-brand-300 hover:bg-white hover:shadow-md hover:shadow-brand-600/10 dark:border-white/10 dark:bg-white/5 dark:hover:border-brand-700 dark:hover:bg-white/10"
              >
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white text-xs font-bold ${acc.iconBg}`}>\n                  {acc.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{acc.username}</p>
                    <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${acc.badge}`}>\n                      {acc.roleLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400 truncate">{acc.scope}</p>
                </div>
                <span className="shrink-0 rounded-lg border border-slate-200/60 bg-slate-50 px-2 py-1 text-[10px] font-medium tabular-nums text-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-neutral-500">
                  {acc.username} / {'•'.repeat(acc.password.length)}
                </span>
              </button>
            ))}
          </div>

          {seeded && (
            <p className="mt-3 text-center text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
              ✓ All demo accounts created — click any to fill credentials
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
