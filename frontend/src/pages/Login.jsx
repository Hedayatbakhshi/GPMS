import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  UserRound,
  CalendarDays,
  Shield,
  BarChart3,
} from 'lucide-react'
import { useAuth, SESSION_NOTICE_KEY, SESSION_NOTICE_TAKEOVER } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { translateError } from '../utils/translateError'
import LanguageSwitcher from '../components/LanguageSwitcher'
import ThemeSwitch from '../components/ThemeSwitch'

/** Subtle monochrome university building illustration for the branding panel. */
function CampusIllustration() {
  return (
    <svg
      viewBox="0 0 640 240"
      className="h-auto w-full select-none"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMax slice"
    >
      <defs>
        <linearGradient id="gpmsCampus" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="gpmsCampusFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#EEF2FF" stopOpacity="1" />
          <stop offset="35%" stopColor="#EEF2FF" stopOpacity="0" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.16" />
        </linearGradient>
      </defs>
      {/* trees */}
      <g fill="url(#gpmsCampus)" opacity="0.7">
        <circle cx="46" cy="168" r="28" />
        <circle cx="72" cy="180" r="22" />
        <rect x="58" y="190" width="6" height="40" rx="2" />
        <circle cx="590" cy="170" r="26" />
        <circle cx="612" cy="184" r="20" />
        <rect x="598" y="190" width="6" height="40" rx="2" />
      </g>
      {/* main building */}
      <g fill="url(#gpmsCampus)">
        {/* central block */}
        <path d="M230 128 L320 72 L410 128 Z" />
        <rect x="244" y="128" width="152" height="104" />
        {/* side wings */}
        <rect x="140" y="150" width="104" height="82" />
        <rect x="396" y="150" width="104" height="82" />
        <path d="M140 150 L192 126 L244 150 Z" />
        <path d="M396 150 L448 126 L500 150 Z" />
        {/* steps */}
        <rect x="216" y="226" width="208" height="8" rx="2" />
        <rect x="204" y="232" width="232" height="8" rx="2" />
      </g>
      {/* windows / door cut-outs in light color */}
      <g fill="#EEF2FF" opacity="0.85">
        <path d="M300 232 L300 190 A20 20 0 0 1 340 190 L340 232 Z" />
        {[258, 282, 358, 382].map((x) => (
          <rect key={x} x={x} y="150" width="12" height="24" rx="2" />
        ))}
        {[258, 282, 358, 382].map((x) => (
          <rect key={`b-${x}`} x={x} y="188" width="12" height="24" rx="2" />
        ))}
        {[162, 190, 218].map((x) => (
          <rect key={`l-${x}`} x={x} y="170" width="12" height="40" rx="2" />
        ))}
        {[410, 438, 466].map((x) => (
          <rect key={`r-${x}`} x={x} y="170" width="12" height="40" rx="2" />
        ))}
        <circle cx="320" cy="112" r="10" />
      </g>
      {/* soft fade overlay */}
      <rect x="0" y="0" width="640" height="240" fill="url(#gpmsCampusFade)" className="dark:opacity-30" />
    </svg>
  )
}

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
      <div className="flex min-h-screen items-center justify-center bg-[#EEF2FF] dark:bg-[#0B0B10]">
        <Loader2 className="h-8 w-8 animate-spin text-[#2563EB] dark:text-blue-400" />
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

  const features = [
    { icon: CalendarDays, label: t('auth.login.feature.easy') },
    { icon: Shield, label: t('auth.login.feature.speed') },
    { icon: BarChart3, label: t('auth.login.feature.transparency') },
  ]

  const inputClass =
    'h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 text-[14px] font-medium text-slate-900 shadow-sm outline-none transition-all duration-200 placeholder:font-normal placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:ring-4 focus:ring-[#2563EB]/10 dark:border-white/10 dark:bg-white/[0.05] dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-blue-500 dark:focus:bg-white/[0.08] dark:focus:ring-blue-500/15'

  return (
    <div
      dir={dir}
      className="relative flex min-h-screen flex-col overflow-hidden bg-[#EEF2FF] text-slate-800 dark:bg-[#0B0B10] dark:text-neutral-200"
    >
      {/* Soft background decorations */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-40 -right-32 h-[520px] w-[520px] rounded-full bg-gradient-to-br from-blue-200/70 via-indigo-100/50 to-transparent blur-3xl dark:from-blue-900/20 dark:via-indigo-950/10" />
        <div className="absolute top-1/3 -left-40 h-[460px] w-[460px] rounded-full bg-gradient-to-tr from-blue-300/50 via-sky-100/40 to-transparent blur-3xl dark:from-blue-950/25 dark:via-sky-950/10" />
        <svg
          className="absolute inset-0 h-full w-full opacity-60 dark:opacity-25"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
        >
          <path
            d="M0 0 C 320 180, 520 0, 820 120 C 1100 230, 1280 80, 1440 220 L 1440 0 Z"
            fill="rgba(255,255,255,0.55)"
          />
          <path
            d="M0 900 C 260 760, 520 900, 820 780 C 1100 670, 1280 840, 1440 720 L 1440 900 Z"
            fill="rgba(255,255,255,0.5)"
          />
        </svg>
        <div className="absolute bottom-0 left-0 h-64 w-full bg-gradient-to-t from-blue-500/15 to-transparent dark:from-blue-950/30" />
      </div>

      {/* Language & theme controls — DO NOT MODIFY: preserved exactly */}
      <LanguageSwitcher alwaysExpanded className="login-controls absolute right-4 top-4 z-30">
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-white/10" />
        <ThemeSwitch />
      </LanguageSwitcher>

      {/* Main composition */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-20 sm:px-6 lg:px-10 lg:py-16">
        <div dir="ltr" className="grid w-full items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          {/* ============ LEFT — Branding ============ */}
          <div
            dir={dir}
            className="hidden flex-col lg:flex"
            style={{ animation: 'gpmsFadeUp 0.7s cubic-bezier(0.22,1,0.36,1) both' }}
          >
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_14px_30px_-6px_rgba(37,99,235,0.45)]">
                <GraduationCap className="h-7 w-7" strokeWidth={1.9} />
              </span>
              <div>
                <p className="text-[26px] font-extrabold leading-none tracking-tight text-[#142B59] dark:text-white">
                  GPMS
                </p>
                <p className="mt-1.5 text-[13px] font-medium text-slate-500 dark:text-neutral-400">
                  {t('auth.login.brandSubtitle')}
                </p>
              </div>
            </div>

            <h1 className="mt-12 max-w-xl text-[1.5rem] font-extrabold leading-[1.35] tracking-tight text-[#142B59] dark:text-white sm:text-[1.75rem] md:text-[2rem] lg:text-[2.125rem] xl:text-[2.5rem] 2xl:text-[2.75rem]">
              {t('auth.login.brandHeading')}
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-[2] text-slate-600 dark:text-neutral-400">
              {t('auth.login.brandDesc')}
            </p>

            <ul className="mt-8 space-y-4" aria-label={t('auth.login.featureHeading')}>
              {features.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB] ring-1 ring-blue-100 dark:bg-white/[0.06] dark:text-blue-400 dark:ring-white/10">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  </span>
                  <span className="text-[14px] font-semibold text-slate-700 dark:text-neutral-200">
                    {label}
                  </span>
                </li>
              ))}
            </ul>

            <div className="pointer-events-none mt-6 -mb-8 w-full max-w-[760px] opacity-95">
              <CampusIllustration />
            </div>
          </div>

          {/* ============ RIGHT — Login card ============ */}
          <div
            dir={dir}
            className="mx-auto w-full max-w-[440px]"
            style={{ animation: 'gpmsCardIn 0.7s cubic-bezier(0.22,1,0.36,1) 0.08s both' }}
          >
            <div className="relative mt-8">
              {/* Overlapping graduation-cap logo */}
              <div className="absolute -top-8 left-1/2 z-10 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_12px_28px_-4px_rgba(37,99,235,0.5)] ring-4 ring-[#EEF2FF] dark:ring-[#0B0B10]">
                <GraduationCap className="h-8 w-8" strokeWidth={1.9} />
              </div>

              <form
                onSubmit={handleSubmit}
                className="relative overflow-hidden rounded-[24px] border border-white/80 bg-white px-7 pb-7 pt-12 shadow-[0_28px_70px_-20px_rgba(20,43,89,0.28),0_10px_28px_-12px_rgba(20,43,89,0.12)] dark:border-white/[0.08] dark:bg-[#16161c] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.65)] sm:px-9 sm:pb-8"
              >
                {/* Heading */}
                <div className="mb-7 text-center">
                  <h2 className="text-[21px] font-extrabold leading-[1.7] text-[#142B59] dark:text-white">
                    {t('auth.login.subtitle')}
                  </h2>
                  <p className="mt-1.5 text-[13.5px] font-medium text-slate-500 dark:text-neutral-400">
                    {t('app.tagline')}
                  </p>
                </div>

                {sessionNotice && (
                  <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50/90 px-4 py-3 text-[13px] leading-relaxed text-amber-800 shadow-sm dark:border-amber-900/30 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>{t('auth.sessionEnded.title')}: </strong>
                      {t('auth.sessionEnded.body')}
                    </span>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200/70 bg-rose-50/90 px-4 py-3 text-[13px] leading-relaxed text-rose-700 shadow-sm dark:border-rose-900/30 dark:bg-rose-950/30 dark:text-rose-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-4">
                  {/* Username */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="username"
                      className="block text-[13px] font-bold text-slate-700 dark:text-neutral-300"
                    >
                      {t('auth.login.username')}
                    </label>
                    <div className="relative">
                      <UserRound
                        className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 dark:text-neutral-500"
                        strokeWidth={1.8}
                      />
                      <input
                        id="username"
                        type="text"
                        autoFocus
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={t('auth.login.username')}
                        className={`${inputClass} ps-12 pe-4`}
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="password"
                      className="block text-[13px] font-bold text-slate-700 dark:text-neutral-300"
                    >
                      {t('auth.login.password')}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 dark:text-neutral-500"
                        strokeWidth={1.8}
                      />
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClass} ps-12 pe-12 placeholder:tracking-[0.18em]`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute end-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 dark:hover:bg-white/10 dark:hover:text-white"
                        aria-label={
                          showPassword
                            ? t('auth.login.hidePassword')
                            : t('auth.login.showPassword')
                        }
                        aria-pressed={showPassword}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="group relative mt-2 flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#2563EB] bg-[length:200%_100%] px-6 text-[15px] font-bold tracking-wide text-white shadow-[0_14px_28px_-10px_rgba(37,99,235,0.65),0_4px_10px_-4px_rgba(37,99,235,0.35)] ring-1 ring-inset ring-white/15 transition-all duration-300 hover:bg-[position:100%_0] hover:shadow-[0_18px_34px_-10px_rgba(37,99,235,0.7),0_6px_14px_-6px_rgba(37,99,235,0.4)] hover:brightness-[1.03] active:scale-[0.985] active:shadow-[0_8px_18px_-10px_rgba(37,99,235,0.55)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 dark:focus-visible:ring-offset-[#16161c]"
                  >
                    <span
                      className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-xl bg-gradient-to-b from-white/25 to-transparent"
                      aria-hidden="true"
                    />
                    <span className="relative flex items-center justify-center gap-2">
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          {t('auth.login.loading')}
                        </>
                      ) : (
                        <>
                          <span>{t('auth.login.submit')}</span>
                          <LogIn
                            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                            strokeWidth={2.2}
                          />
                        </>
                      )}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* animations */}
      <style>{`@keyframes gpmsFadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}@keyframes gpmsCardIn{from{opacity:0;transform:translateY(14px) scale(0.98)}to{opacity:1;transform:translateY(0) scale(1)}}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`}</style>
    </div>
  )
}
