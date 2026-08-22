import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, ChevronDown, ChevronRight, LogOut, Menu, Search, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import ApprovalBell from './ApprovalBell'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeSwitch from './ThemeSwitch'
import CalendarSwitcher from './CalendarSwitcher'

// Logout is an iPhone-style "slide to power off": drag the knob across the
// track to sign out; releasing early springs it back (accidental-click
// protection).

export default function Header({ onMenuClick, onSearchClick, entrance = false }) {
  const { user, roles, logout } = useAuth()
  const { theme } = useTheme()
  const { t, tRole, dir } = useLanguage()
  const navigate = useNavigate()
  const [userOpen, setUserOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const rootRef = useRef(null)

  // Close the user menu on outside click or Escape. The bell panel dismisses
  // itself (with its exit animation) via ApprovalBell's own handlers.
  useEffect(() => {
    function onPointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setUserOpen(false)
      }
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        setUserOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  // --- Swipe-to-logout (iPhone slide-to-power-off style) -------------------
  const KNOB_SIZE = 36
  const TRACK_PAD = 4
  const SNAP_THRESHOLD = 0.85
  const SNAP_MS = 300
  const [swipeProgress, setSwipeProgress] = useState(0)
  const [swiping, setSwiping] = useState(false)
  const trackRef = useRef(null)
  const swipeRef = useRef({ startX: 0, dir: 1, max: 0, active: false })
  const snappedRef = useRef(false)
  const snapTimer = useRef(null)

  function onSwipeStart(e) {
    const rect = trackRef.current.getBoundingClientRect()
    swipeRef.current = {
      startX: e.clientX,
      dir: document.documentElement.dir === 'rtl' ? -1 : 1,
      max: Math.max(0, rect.width - KNOB_SIZE - TRACK_PAD * 2),
      active: true,
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already inactive */
    }
    setSwiping(true)
    setSwipeProgress(0)
  }

  function onSwipeMove(e) {
    const { startX, dir, max, active } = swipeRef.current
    if (!active || !max || snappedRef.current) return
    const pct = Math.min(1, Math.max(0, ((e.clientX - startX) * dir) / max))
    setSwipeProgress(pct)
    if (pct >= SNAP_THRESHOLD) {
      snappedRef.current = true
      setSwiping(false)
      setSwipeProgress(1)
      snapTimer.current = setTimeout(() => {
        snapTimer.current = null
        handleLogout().catch(() => {
          snappedRef.current = false
          setSwiping(false)
          setSwipeProgress(0)
        })
      }, SNAP_MS)
    }
  }

  function endSwipe() {
    swipeRef.current.active = false
    if (snappedRef.current) return
    setSwiping(false)
    setSwipeProgress(0)
  }

  useEffect(() => {
    window.addEventListener('pointerup', endSwipe)
    window.addEventListener('pointercancel', endSwipe)
    window.addEventListener('lostpointercapture', endSwipe)
    return () => {
      window.removeEventListener('pointerup', endSwipe)
      window.removeEventListener('pointercancel', endSwipe)
      window.removeEventListener('lostpointercapture', endSwipe)
    }
  }, [])

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => () => {
    if (snapTimer.current) clearTimeout(snapTimer.current)
  }, [])

  return (
    <header ref={rootRef} className={`${entrance ? 'header-entrance' : ''} ${scrolled ? 'header-scrolled' : ''} glass-edge glass-edge-glow sticky top-3 z-20 mx-3 flex h-16 items-center gap-3 rounded-3xl px-4 lg:top-4 lg:mx-0 print:hidden`}>
      {/* Orbiting light ring around the island */}
      <span className="orbit-ring" aria-hidden="true" />

      <button
        onClick={onMenuClick}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-slate-500 backdrop-blur-md transition hover:bg-white/25 hover:text-slate-700 dark:border-white/10 dark:text-neutral-400 dark:hover:bg-white/15 dark:hover:text-neutral-200"
        aria-label="Toggle sidebar"
      >
        <Menu className="h-4.5 w-4.5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-800 dark:text-neutral-200">
          {dir === 'rtl'
            ? t('app.name').split(/(\s+)/).map((part, i) =>
                part.match(/^\s+$/) ? part : (
                  <span key={i} className="nav-domino inline-block" style={{ animationDelay: `${0.5 + i * 80}ms` }}>
                    {part}
                  </span>
                )
              )
            : t('app.name').split('').map((char, i) => (
                <span key={i} className="nav-domino inline-block" style={{ animationDelay: `${0.5 + i * 20}ms` }}>
                  {char === ' ' ? '\u00A0' : char}
                </span>
              ))
          }
        </p>
      </div>

      {/* Global search */}
      <button
        onClick={() => {
          setUserOpen(false)
          onSearchClick()
        }}
        className="flex h-9 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 text-slate-500 transition hover:bg-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
        aria-label={t('header.search')}
        title={`${t('header.search')} (/ )`}
      >
        <Search className="h-4 w-4" />
        <span className="hidden text-xs lg:inline">{t('header.search')}</span>
        <kbd className="hidden rounded border border-slate-300 bg-white px-1 text-[10px] font-semibold text-slate-400 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-400 md:inline">
          /
        </kbd>
      </button>

      {/* Approval bell */}
      <div>
        <ApprovalBell
          open={bellOpen}
          onToggle={() => {
            setUserOpen(false)
            setBellOpen((o) => !o)
          }}
          onClose={() => setBellOpen(false)}
        />
      </div>

      {/* Calendar switcher */}
      <div>
        <CalendarSwitcher />
      </div>

      {/* Language switcher */}
      <div>
        <LanguageSwitcher />
      </div>

      {/* Theme switch */}
      <div className="flex items-center gap-1.5">
        <ThemeSwitch
          title={theme === 'dark' ? 'Switch to light mode (Shift+T)' : 'Switch to dark mode (Shift+T)'}
        />
      </div>

      {/* User menu */}
      <div className="relative">
        <button
          onClick={() => {
            setUserOpen((o) => !o)
          }}
          className="flex items-center gap-2 rounded-full p-1.5 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
          aria-label="Account menu"
        >
          <span className={`${entrance ? 'shell-element-enter' : ''} flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm shadow-brand-600/30`}>
            <UserRound className="h-5 w-5" />
          </span>
          <div className="hidden text-start md:block">
            <p className="text-sm font-semibold leading-tight text-slate-800 dark:text-neutral-100">{user?.username}</p>
            <p className="truncate text-xs leading-tight text-slate-500 dark:text-neutral-400">
              {[roles[0] ? tRole(roles[0]) : t('common.role'), user?.organization?.name]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <ChevronDown className="hidden h-4 w-4 text-slate-400 md:block" />
        </button>

        {userOpen && (
          <div className="absolute end-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-neutral-700 dark:bg-neutral-800">
            <div className="border-b border-slate-100 px-4 py-3 dark:border-neutral-700">
              <p className="text-sm font-semibold text-slate-800 dark:text-neutral-100">{user?.username}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {roles.map((role) => (
                  <span key={role} className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    {tRole(role)}
                  </span>
                ))}
                {user?.organization?.name && (
                  <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                    <Building2 className="h-3 w-3" aria-hidden="true" />
                    {user.organization.name}
                  </span>
                )}
              </div>
            </div>
            {/* Swipe-to-sign-out track */}
            <div
              ref={trackRef}
              onPointerDown={onSwipeStart}
              onPointerMove={onSwipeMove}
              onPointerUp={endSwipe}
              onPointerCancel={endSwipe}
              onLostPointerCapture={endSwipe}
              role="slider"
              aria-label={t('auth.logoutSwipe')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(swipeProgress * 100)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleLogout()
                }
              }}
              title={t('auth.logoutSwipe')}
              className="relative mx-2 mb-2 flex h-10 cursor-grab touch-none select-none items-center overflow-hidden rounded-full bg-slate-100 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 dark:bg-neutral-900/70 active:cursor-grabbing"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 start-0 bg-rose-500/15 dark:bg-rose-500/20"
                style={{ width: `${swipeProgress * 100}%` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400"
                style={{ opacity: 1 - swipeProgress * 0.6 }}
              >
                {t('auth.logoutSwipe')}
                <ChevronRight
                  className={`h-3.5 w-3.5 ${document.documentElement.dir === 'rtl' ? 'rotate-180' : ''}`}
                />
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-rose-600 text-white shadow-md shadow-rose-600/30"
                style={{
                  insetInlineStart: TRACK_PAD,
                  transform: `translate(${swipeProgress * swipeRef.current.max * swipeRef.current.dir}px, -50%)`,
                  transition: swiping ? 'none' : 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              >
                <LogOut className="h-4 w-4" />
              </span>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
