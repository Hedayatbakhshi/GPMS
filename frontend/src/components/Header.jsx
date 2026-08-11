import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, Languages, LogOut, Menu, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'

export default function Header({ onMenuClick }) {
  const { user, roles, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const { t, lang, setLang, languages } = useLanguage()
  const navigate = useNavigate()
  const [langOpen, setLangOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const rootRef = useRef(null)

  // Close dropdowns on outside click or Escape.
  useEffect(() => {
    function onPointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setLangOpen(false)
        setUserOpen(false)
      }
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        setLangOpen(false)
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

  const current = languages.find((l) => l.code === lang) ?? languages[0]

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  // Floating rounded island (Dynamic-Island style): detached from the screen
  // edges with its own gutter on mobile; on desktop it sits inside the
  // Layout's p-4 gutter and stays 16px from the top when pinned.
  return (
    <header ref={rootRef} className="island-entrance-down glass-edge sticky top-3 z-20 mx-3 flex h-16 items-center gap-3 rounded-2xl border border-slate-200 bg-white/40 px-4 shadow-md shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/40 lg:top-4 lg:mx-0">
      <button
        onClick={onMenuClick}
        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{t('app.name')}</p>
      </div>

      {/* Language switcher */}
      <div className="relative">
        <button
          onClick={() => {
            setLangOpen((o) => !o)
            setUserOpen(false)
          }}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Change language"
        >
          <Languages className="h-4 w-4" />
          <span className="hidden sm:inline">{current.native}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {langOpen && (
          <div className="absolute end-0 top-full z-30 mt-1 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
            {languages.map((l) => (
              <button
                key={l.code}
                onClick={() => {
                  setLang(l.code)
                  setLangOpen(false)
                }}
                className={`flex w-full items-center justify-between px-3.5 py-2 text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-700 ${
                  l.code === lang ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <span>{l.native}</span>
                <span className="text-xs text-slate-400">{l.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Dark mode toggle (FR-216) — sun/moon disc with disc-reveal view transition */}
      <button
        onClick={(e) => toggle(e.currentTarget)}
        className="theme-toggle-btn h-9 w-9 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        aria-label="Toggle theme"
        aria-pressed={theme === 'dark'}
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <span className="disc-container">
          <span className="sun-disc" />
          <span className="moon-disc" />
        </span>
      </button>

      {/* User menu */}
      <div className="relative">
        <button
          onClick={() => {
            setUserOpen((o) => !o)
            setLangOpen(false)
          }}
          className="flex items-center gap-2 rounded-lg p-1.5 transition hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Account menu"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm shadow-brand-600/30">
            <UserRound className="h-5 w-5" />
          </span>
          <div className="hidden text-start md:block">
            <p className="text-sm font-semibold leading-tight text-slate-800 dark:text-slate-100">{user?.username}</p>
            <p className="text-xs leading-tight text-slate-500 dark:text-slate-400">{roles[0] ?? t('common.role')}</p>
          </div>
          <ChevronDown className="hidden h-4 w-4 text-slate-400 md:block" />
        </button>

        {userOpen && (
          <div className="absolute end-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-700">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{user?.username}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {roles.map((role) => (
                  <span key={role} className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    {role}
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <LogOut className="h-4 w-4" />
              {t('auth.logout')}
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
