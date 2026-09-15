import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, ChevronDown, Loader2, LogOut, Menu, Search, UserRound, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { api, apiUpload } from '../api/client'
import ApprovalBell from './ApprovalBell'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeSwitch from './ThemeSwitch'
import CalendarSwitcher from './CalendarSwitcher'
import Tooltip from './Tooltip'
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card'

// Logout is an iPhone-style "slide to power off": drag the knob across the
// track to sign out; releasing early springs it back (accidental-click
// protection).

export default function Header({ onMenuClick, menuOpen = false, onSearchClick, entrance = false }) {
  const { user, roles, logout, refreshUser } = useAuth()
  const { t, tRole, dir } = useLanguage()
  const toast = useToast()
  const navigate = useNavigate()
  const [bellOpen, setBellOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const rootRef = useRef(null)
  const avatarInputRef = useRef(null)

  const avatarSrc = user?.avatar_path ? `/storage/${user.avatar_path}` : (user?.avatar_url || null)

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    if (!file.type.startsWith('image/')) {
      toast.error(t('common.invalidImage'))
      return
    }
    const fd = new FormData()
    fd.append('avatar', file)
    setUploading(true)
    try {
      await apiUpload('/auth/avatar', fd)
      await refreshUser()
      toast.success(t('common.avatarUpdated'))
    } catch (err) {
      toast.error(err?.message || t('common.error'))
    } finally {
      setUploading(false)
    }
  }

  async function handleRemoveAvatar() {
    setUploading(true)
    try {
      await api('/auth/avatar', { method: 'POST', body: { remove_avatar: true } })
      await refreshUser()
      toast.success(t('common.avatarRemoved'))
    } catch (err) {
      toast.error(err?.message || t('common.error'))
    } finally {
      setUploading(false)
    }
  }



  return (
    <header ref={rootRef} className={`${entrance ? 'header-entrance' : ''} glass-edge glass-edge-glow sticky top-3 z-20 mx-3 flex h-16 items-center gap-3 rounded-2xl px-4 lg:top-4 lg:mx-0 print:hidden`}>
      <Tooltip content={menuOpen ? t('common.collapseMenu') : t('common.expandMenu')}>
        <button
          onClick={onMenuClick}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/20 bg-white/10 text-slate-500 backdrop-blur-md transition hover:bg-white/25 hover:text-slate-700 dark:border-white/10 dark:text-neutral-400 dark:hover:bg-white/15 dark:hover:text-neutral-200"
          aria-label="Toggle sidebar"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>
      </Tooltip>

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
      <Tooltip content={`${t('header.search')} ( / )`}>
        <button
          onClick={() => {
            onSearchClick()
          }}
          className="flex h-9 items-center gap-1.5 rounded-full bg-slate-100 px-4 text-slate-500 transition hover:bg-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
          aria-label={t('header.search')}
        >
          <Search className="h-4 w-4" />
          <span className="hidden text-xs lg:inline">{t('header.search')}</span>
          <kbd className="hidden rounded border border-slate-300 bg-white px-1 text-[10px] font-semibold text-slate-400 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-400 md:inline">
            /
          </kbd>
        </button>
      </Tooltip>

      {/* Approval bell */}
      <div>
        <ApprovalBell
          open={bellOpen}
          onToggle={() => {
            setBellOpen((o) => !o)
          }}
          onClose={() => setBellOpen(false)}
        />
      </div>

      {/* Calendar switcher */}
      <div>
        <CalendarSwitcher />
      </div>

      {/* Display prefs cluster: locale + theme (visually grouped) */}
      <span aria-hidden className="hidden h-6 w-px bg-slate-200 dark:bg-neutral-700 lg:block" />
      <div className="flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitch
          title={`${t('shortcuts.theme')} (Shift+T)`}
          ariaLabel={t('shortcuts.theme')}
        />
      </div>

      {/* User menu */}
      <HoverCard openDelay={100} closeDelay={200}>
        <HoverCardTrigger asChild>
          <button
            className="group flex items-center gap-2 rounded-full p-1.5 transition hover:bg-slate-100 dark:hover:bg-neutral-800 md:w-64"
            aria-label="Account menu"
          >
            {/* Avatar is the "collapsed state" of the pull-down card: while
               the panel is open (Radix sets data-state=open on the trigger)
               it scales down, fades and nudges downward — mirroring the
               prototype's icon push-down. Pure CSS, no re-renders. */}
            <span
              className={`${entrance ? 'shell-element-enter' : ''} flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm shadow-brand-600/30 transition-all duration-500 ease-in-out data-[state=open]:translate-y-1.5 data-[state=open]:scale-50 data-[state=open]:opacity-0`}
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" />
              ) : (
                <UserRound className="h-5 w-5" />
              )}
            </span>
            <div className="hidden text-start md:block">
              <p className="text-sm font-semibold leading-tight text-slate-800 dark:text-neutral-100">{user?.username}</p>
              <p className="truncate text-xs leading-tight text-slate-600 dark:text-neutral-400">
                {[roles[0] ? tRole(roles[0]) : t('common.role'), user?.organization?.name]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <ChevronDown className="hidden h-4 w-4 text-slate-400 transition-transform duration-500 group-data-[state=open]:rotate-180 md:ms-auto md:block" />
          </button>
        </HoverCardTrigger>
        <HoverCardContent align="end" sideOffset={8} className="w-64 p-0 rounded-[11px] bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 shadow-xl">
            {/* Profile header */}
            <div className="flex items-center gap-3 px-4 pt-4 pb-3">
              <div className="relative group/avatar shrink-0">
                <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm shadow-brand-600/30">
                  {avatarSrc ? (
                    <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" />
                  ) : (
                    <UserRound className="h-6 w-6" />
                  )}
                </span>
                {uploading ? (
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 backdrop-blur-[1px]">
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                  </span>
                ) : (
                  <div className="absolute inset-0 flex overflow-hidden rounded-full opacity-0 transition group-hover/avatar:opacity-100">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="flex flex-1 items-center justify-center bg-black/45 backdrop-blur-[1px] transition hover:bg-black/60"
                      aria-label="Change avatar"
                    >
                      <Camera className="h-3.5 w-3.5 text-white" />
                    </button>
                    <div className="w-px bg-white/20" />
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={!avatarSrc}
                      className="flex flex-1 items-center justify-center bg-black/45 backdrop-blur-[1px] transition hover:bg-rose-600/80 disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label={t('common.remove')}
                      title={t('common.remove')}
                    >
                      <X className="h-3.5 w-3.5 text-white" />
                    </button>
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-neutral-100 truncate">{user?.username}</p>
                <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                  {user?.organization?.name}
                </p>
              </div>
            </div>
            {/* Roles */}
            <div className="px-4 pb-3">
              <div className="flex flex-wrap gap-1">
                {roles.map((role) => (
                  <span key={role} className="inline-flex items-center rounded-full bg-brand-100/80 px-2 py-0.5 text-[0.65rem] font-semibold text-brand-700 dark:bg-brand-900/60 dark:text-brand-300">
                    {tRole(role)}
                  </span>
                ))}
              </div>
            </div>

            {/* Divider */}
            <div className="h-px bg-slate-200/60 dark:bg-neutral-600/40 mx-3" />

            {/* Sign-out button */}
            <div className="p-2">
              <button
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500/25"
              >
                <LogOut className="h-4 w-4" />
                {t('auth.logoutSwipe')}
              </button>
            </div>
        </HoverCardContent>
        </HoverCard>
      <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/jpg" className="hidden" onChange={handleAvatarChange} />
    </header>
  )
}
