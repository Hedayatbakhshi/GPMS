import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, LogOut, Menu, Search, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import ApprovalBell from './ApprovalBell'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeSwitch from './ThemeSwitch'

// Logout requires a 1.5-second press-and-hold (accidental-click protection).
const LOGOUT_HOLD_MS = 1500

export default function Header({ onMenuClick, onSearchClick }) {
  const { user, roles, logout } = useAuth()
  const { theme } = useTheme()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [userOpen, setUserOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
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

  // --- Hold-to-logout ------------------------------------------------------
  // Pointer users must press-and-hold the logout item for 3 seconds (a color
  // fill sweeps across its background from the start edge). Releasing early
  // cancels. Keyboard activation (Enter/Space → click with detail 0) still
  // logs out at once, so the control stays fully accessible.
  const [holdProgress, setHoldProgress] = useState(0)
  const holdRaf = useRef(null)

  function beginHold(e) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already inactive — its own events still fire */
    }
    const start = performance.now()
    const tick = (now) => {
      const pct = Math.min(100, ((now - start) / LOGOUT_HOLD_MS) * 100)
      setHoldProgress(pct)
      if (pct >= 100) {
        holdRaf.current = null
        handleLogout()
        return
      }
      holdRaf.current = requestAnimationFrame(tick)
    }
    holdRaf.current = requestAnimationFrame(tick)
  }

  function cancelHold() {
    if (holdRaf.current != null) cancelAnimationFrame(holdRaf.current)
    holdRaf.current = null
    setHoldProgress(0)
  }

  function handleLogoutClick(e) {
    // Pointer-produced clicks (detail > 0) are handled by the hold; ignore
    // them so a quick tap never logs out. Keyboard clicks have detail 0.
    if (e.detail > 0) return
    handleLogout()
  }

  useEffect(() => () => cancelHold(), [])

  // Floating rounded island (Dynamic-Island style): detached from the screen
  // edges with its own gutter on mobile; on desktop it sits inside the
  // Layout's p-4 gutter and stays 16px from the top when pinned.
  return (
    <header ref={rootRef} className="island-entrance-down glass-edge sticky top-3 z-20 mx-3 flex h-16 items-center gap-3 rounded-3xl border border-slate-200 bg-white/40 px-4 shadow-md shadow-slate-900/5 backdrop-blur-xl dark:border-neutral-800 dark:bg-neutral-900/40 lg:top-4 lg:mx-0">
      {/* Orbiting light ring around the island (see .orbit-ring in index.css) */}
      <span className="orbit-ring" aria-hidden="true" />
      <button
        onClick={onMenuClick}
        className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-800 lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-800 dark:text-neutral-200">{t('app.name')}</p>
      </div>

      {/* Global search — quick-search key "/" (browsers don't reserve it) */}
      <button
        onClick={() => {
          setUserOpen(false)
          onSearchClick()
        }}
        className="flex h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 text-slate-500 transition hover:bg-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
        aria-label={t('header.search')}
        title={`${t('header.search')} (/ )`}
      >
        <Search className="h-4 w-4" />
        <span className="hidden text-xs lg:inline">{t('header.search')}</span>
        <kbd className="hidden rounded border border-slate-300 bg-white px-1 text-[10px] font-semibold text-slate-400 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-400 md:inline">
          /
        </kbd>
      </button>

      {/* Approval bell — pending document approvals & verifications */}
      <ApprovalBell
        open={bellOpen}
        onToggle={() => {
          setUserOpen(false)
          setBellOpen((o) => !o)
        }}
        onClose={() => setBellOpen(false)}
      />

      {/* Language switcher — sliding pill (login-page look), compact popover on mobile */}
      <LanguageSwitcher />

      {/* Theme switch (FR-216) — sliding pill: click or drag the knob
          between Light and Dark. The disc-reveal view transition still
          expands from the switch; the kbd chip makes the Shift+T shortcut
          discoverable. */}
      <div className="flex items-center gap-1.5">
        <ThemeSwitch
          title={theme === 'dark' ? 'Switch to light mode (Shift+T)' : 'Switch to dark mode (Shift+T)'}
        />
        <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-400 lg:inline">
          ⇧T
        </kbd>
      </div>

      {/* User menu */}
      <div className="relative">
        <button
          onClick={() => {
            setUserOpen((o) => !o)
          }}
          className="flex items-center gap-2 rounded-xl p-1.5 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
          aria-label="Account menu"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm shadow-brand-600/30">
            <UserRound className="h-5 w-5" />
          </span>
          <div className="hidden text-start md:block">
            <p className="text-sm font-semibold leading-tight text-slate-800 dark:text-neutral-100">{user?.username}</p>
            <p className="text-xs leading-tight text-slate-500 dark:text-neutral-400">{roles[0] ?? t('common.role')}</p>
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
                    {role}
                  </span>
                ))}
              </div>
            </div>
            <button
              onPointerDown={beginHold}
              onPointerUp={cancelHold}
              onPointerCancel={cancelHold}
              onPointerLeave={cancelHold}
              onClick={handleLogoutClick}
              title={t('auth.logoutHold')}
              className="relative flex w-full select-none items-center overflow-hidden px-4 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              {/* Hold-progress fill — sweeps across the background from the
                  start edge (left in LTR, right in RTL) over the 3s hold */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 start-0 bg-rose-500/20 dark:bg-rose-500/25"
                style={{ width: `${holdProgress}%` }}
              />
              <span className="relative flex items-center gap-2">
                <LogOut className="h-4 w-4" />
                {t('auth.logout')}
              </span>
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
