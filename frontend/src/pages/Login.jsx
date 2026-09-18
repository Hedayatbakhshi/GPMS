import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, GraduationCap, Loader2, Lock, UserRound, ShieldCheck, Zap, Layers } from 'lucide-react'
import { useAuth, SESSION_NOTICE_KEY, SESSION_NOTICE_TAKEOVER } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { translateError } from '../utils/translateError'
import LanguageSwitcher from '../components/LanguageSwitcher'
import ThemeSwitch from '../components/ThemeSwitch'

export default function Login() {
  const { login, isAuthenticated, initializing } = useAuth()
  const { t, dir } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [sessionNotice, setSessionNotice] = useState(false)

  // One-shot session notice: shown as a persistent inline banner only
  // (no toast — toast + banner looked like a duplicated message).
  useEffect(() => {
    if (initializing || isAuthenticated) return
    if (sessionStorage.getItem(SESSION_NOTICE_KEY) !== SESSION_NOTICE_TAKEOVER) return
    sessionStorage.removeItem(SESSION_NOTICE_KEY)
    setSessionNotice(true)
  }, [initializing, isAuthenticated])

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FF] dark:bg-[var(--surface-page)]">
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
    setSessionNotice(false)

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
      setError(translateError(err, t) || t('auth.login.error'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F6F8FF] dark:bg-[var(--surface-page)] px-4 py-10 lg:px-6 lg:py-6">
      {/* ---------- Soft atmospheric background — dark uses the shared page surface ---------- */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* very light base gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-white via-[#F6F8FF] to-[#EEF2FF] dark:from-[var(--surface-page)] dark:via-[var(--surface-page)] dark:to-[var(--surface-page)]" />
        {/* large blurred abstract shapes – subtle, not obvious SVG */}
        <div className="absolute -top-[260px] -left-[240px] h-[760px] w-[760px] rounded-full bg-gradient-to-br from-[#E0E7FF]/90 via-[#DBEAFE]/55 to-transparent opacity-[0.9] blur-[2px] dark:from-white/[0.04] dark:via-white/[0.02] dark:to-transparent" style={{ filter: 'blur(70px)' }} />
        <div className="absolute -top-[200px] -right-[280px] h-[680px] w-[680px] rounded-full bg-gradient-to-bl from-[#EFF6FF]/80 via-[#E0E7FF]/45 to-transparent opacity-80 dark:from-white/[0.03] dark:via-transparent dark:to-transparent" style={{ filter: 'blur(70px)' }} />
        <div className="absolute -bottom-[320px] left-[18%] h-[720px] w-[900px] rounded-[100%] bg-gradient-to-t from-[#DBEAFE]/40 via-[#EFF6FF]/30 to-transparent opacity-70 dark:from-white/[0.02] dark:via-transparent" style={{ filter: 'blur(80px)' }} />
        <div className="absolute bottom-[8%] right-[-160px] h-[520px] w-[520px] rounded-full bg-gradient-to-l from-[#BFDBFE]/35 to-transparent opacity-60 dark:from-white/[0.02]" style={{ filter: 'blur(60px)' }} />
        {/* faint grid / vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_62%,_rgba(255,255,255,0.85)_100%)] dark:bg-[radial-gradient(ellipse_at_center,_transparent_62%,_rgba(36,36,36,0.85)_100%)]" />
      </div>

      {/* Language & theme controls — DO NOT MODIFY: preserved exactly */}
      <LanguageSwitcher alwaysExpanded className="login-controls absolute right-4 top-4 z-20">
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-white/10" />
        <ThemeSwitch />
      </LanguageSwitcher>

      {/* ---------- Centered page composition: branding on top outside card, card centered ---------- */}
      <div className="relative flex w-full max-w-[580px] flex-col items-center justify-center gap-6">
        {/* ========== TOP BRANDING — outside card, centered, with logo + horizontal features ========== */}
        <div dir={dir} className="flex w-full flex-col items-center gap-4 text-center" style={{ animation: 'gpmsFadeUp 0.7s cubic-bezier(0.22,1,0.36,1) both' }}>
          <span className="flex h-[64px] w-[64px] items-center justify-center rounded-[20px] bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-[0_16px_32px_rgba(37,99,235,0.28),0_4px_12px_rgba(37,99,235,0.18)] ring-1 ring-white/20">
            <GraduationCap className="h-8 w-8" strokeWidth={1.9} />
          </span>
          <div className="space-y-1.5">
            <h1 className="whitespace-nowrap text-[18px] font-extrabold leading-tight tracking-tight text-[#0F172A] dark:text-white sm:text-[20px] md:text-[22px] lg:text-[24px] xl:text-[26px]">
              {t('app.name')}
            </h1>
            <p className="text-[14px] font-medium leading-relaxed text-[#64748B] dark:text-slate-400">
              {t('app.tagline')}
            </p>
          </div>
          {/* features – horizontal with | separators, icon on right of each title — now translated */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              {t('auth.login.feature.transparency')}
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-white/[0.06] dark:ring-white/10">
                <ShieldCheck className="h-3 w-3 text-[#2563EB] dark:text-blue-400" strokeWidth={1.9} />
              </span>
            </span>
            <span className="mx-1 text-slate-300 dark:text-white/20" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              {t('auth.login.feature.speed')}
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-white/[0.06] dark:ring-white/10">
                <Zap className="h-3 w-3 text-[#2563EB] dark:text-blue-400" strokeWidth={1.9} />
              </span>
            </span>
            <span className="mx-1 text-slate-300 dark:text-white/20" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              {t('auth.login.feature.easy')}
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-white/[0.06] dark:ring-white/10">
                <Layers className="h-3 w-3 text-[#2563EB] dark:text-blue-400" strokeWidth={1.9} />
              </span>
            </span>
          </div>
        </div>

        {/* ========== CENTERED LOGIN CARD — dark uses the shared page surface ========== */}
        <div dir={dir} className="w-full max-w-[440px] shrink-0" style={{ animation: 'gpmsCardIn 0.7s cubic-bezier(0.22,1,0.36,1) 0.08s both' }}>
          <form
            onSubmit={handleSubmit}
            className="relative overflow-hidden rounded-[32px] border border-white/70 bg-white/75 px-7 py-7 shadow-[0_24px_64px_-16px_rgba(37,99,235,0.18),0_12px_32px_-8px_rgba(15,23,42,0.06),0_0_0_1px_rgba(255,255,255,0.6)_inset] backdrop-blur-[28px] dark:border-white/[0.08] dark:bg-white/[0.06] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.45),0_8px_24px_-8px_rgba(0,0,0,0.25)] sm:px-8 sm:py-8"
          >
            {/* very subtle inner glass decorations */}
            <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-gradient-to-br from-[#60A5FA]/[0.09] via-[#818CF8]/[0.06] to-transparent blur-2xl dark:from-white/[0.04] dark:via-white/[0.02]" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-20 -left-20 h-52 w-52 rounded-full bg-gradient-to-tr from-[#93C5FD]/[0.10] to-transparent blur-2xl dark:from-white/[0.03]" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-white/[0.08]" aria-hidden="true" />

            {/* heading */}
            <div className="mb-6 space-y-1.5">
              <h2 className="text-[19px] font-bold leading-snug text-[#0F172A] dark:text-white">
                {t('auth.login.subtitle')}
              </h2>
              <p className="text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                {t('app.tagline')}
              </p>
            </div>

            {sessionNotice && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/90 px-4 py-3 text-[13px] leading-relaxed text-amber-800 shadow-sm backdrop-blur-sm dark:border-amber-900/30 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span><strong>{t('auth.sessionEnded.title')}: </strong>{t('auth.sessionEnded.body')}</span>
              </div>
            )}

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200/70 bg-rose-50/90 px-4 py-3 text-[13px] leading-relaxed text-rose-700 shadow-sm backdrop-blur-sm dark:border-rose-900/30 dark:bg-rose-950/30 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-4">
              {/* username */}
              <div className="space-y-1.5">
                <label htmlFor="username" className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300">
                  {t('auth.login.username')}
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 dark:text-slate-500" strokeWidth={1.8} />
                  <input
                    id="username"
                    type="text"
                    autoFocus
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t('auth.login.username')}
                    className="h-[48px] w-full rounded-2xl border border-slate-200/80 bg-white/90 ps-11 pe-4 text-[14px] font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 placeholder:font-normal focus:border-[#6B8CFF] focus:bg-white focus:shadow-[0_0_0_4px_rgba(37,99,235,0.10)] focus:ring-0 dark:border-white/10 dark:bg-[#1f1f1f] dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-[#3B82F6] dark:focus:bg-[#242424] dark:focus:shadow-[0_0_0_4px_rgba(59,130,246,0.15)]"
                  />
                </div>
              </div>

              {/* password */}
              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-[13px] font-semibold text-slate-700 dark:text-slate-300">
                  {t('auth.login.password')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 dark:text-slate-500" strokeWidth={1.8} />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-[48px] w-full rounded-2xl border border-slate-200/80 bg-white/90 ps-11 pe-12 text-[14px] font-medium tracking-wide text-slate-900 shadow-sm outline-none transition-all placeholder:tracking-[0.18em] placeholder:text-slate-400 focus:border-[#6B8CFF] focus:bg-white focus:shadow-[0_0_0_4px_rgba(37,99,235,0.10)] focus:ring-0 dark:border-white/10 dark:bg-[#1f1f1f] dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-[#3B82F6] dark:focus:bg-[#242424] dark:focus:shadow-[0_0_0_4px_rgba(59,130,246,0.15)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute end-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* submit */}
              <button
                type="submit"
                disabled={submitting}
                className="mt-1 flex h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#2563EB] bg-[length:200%_100%] px-6 text-[14.5px] font-bold tracking-wide text-white shadow-[0_10px_24px_rgba(37,99,235,0.28),0_2px_8px_rgba(37,99,235,0.18)] ring-1 ring-[#2563EB]/20 transition-all duration-200 hover:bg-[position:100%_0] hover:shadow-[0_14px_32px_rgba(37,99,235,0.34),0_4px_12px_rgba(37,99,235,0.2)] hover:brightness-[1.02] active:scale-[0.985] active:shadow-[0_6px_16px_rgba(37,99,235,0.22)] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
              >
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

            {/* subtle bottom hint – trust line — now translated */}
            <p className="mt-6 text-center text-[11.5px] leading-relaxed text-slate-400 dark:text-slate-500">
              {t('auth.login.trust')}
            </p>
          </form>
        </div>
      </div>

      {/* animations */}
      <style>{`@keyframes gpmsFadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}@keyframes gpmsCardIn{from{opacity:0;transform:translateY(14px) scale(0.98)}to{opacity:1;transform:translateY(0) scale(1)}}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`}</style>
    </div>
  )
}
