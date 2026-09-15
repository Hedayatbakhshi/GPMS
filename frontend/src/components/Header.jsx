import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, ChevronDown, GraduationCap, Loader2, LogOut, Menu, Search, UserRound, X } from 'lucide-react'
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

export default function Header({ onMenuClick, menuOpen = false, onSearchClick, entrance = false }) {
  const { user, roles, logout, refreshUser } = useAuth()
  const { t, tRole } = useLanguage()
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

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  return (
    <header
      ref={rootRef}
      className="sticky top-0 z-30 flex h-[64px] w-full items-center gap-3 border-b border-slate-200/70 bg-white/80 px-3 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70 dark:border-white/5 dark:bg-neutral-900/70 lg:gap-4 lg:px-6 print:hidden"
    >
      {/* RIGHT — Brand + menu (RTL: visual right) */}
      <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm shadow-brand-600/20">
          <GraduationCap className="h-4.5 w-4.5" />
        </span>
        <div className="hidden min-w-0 leading-none sm:block">
          <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">GPMS</p>
          <p className="hidden truncate text-[11px] font-medium text-slate-500 dark:text-neutral-400 lg:block">{t('app.name')}</p>
        </div>
        <Tooltip content={menuOpen ? t('common.collapseMenu') : t('common.expandMenu')}>
          <button
            onClick={onMenuClick}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-200"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>
        </Tooltip>
      </div>

      {/* CENTER — Global search (anchors header) */}
      <div className="hidden flex-1 justify-center md:flex">
        <button
          onClick={onSearchClick}
          className="flex h-10 w-full max-w-[560px] items-center gap-2.5 rounded-xl border border-slate-200 bg-white/60 px-3 text-sm text-slate-400 backdrop-blur transition hover:border-slate-300 hover:bg-white hover:text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-200"
          aria-label={t('header.search')}
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="flex-1 truncate text-start text-[13px]">{t('header.search')}</span>
          <span className="hidden items-center gap-1 lg:inline-flex">
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium leading-none text-slate-500 dark:border-white/10 dark:bg-white/10 dark:text-neutral-400">
              {isMac ? '⌘ K' : 'Ctrl K'}
            </kbd>
          </span>
        </button>
      </div>

      {/* Mobile search icon (collapsed) */}
      <div className="flex flex-1 justify-end md:hidden">
        <button
          onClick={onSearchClick}
          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-white/10"
          aria-label={t('header.search')}
        >
          <Search className="h-4 w-4" />
        </button>
      </div>

      {/* Spacer for desktop center alignment when search hidden on mobile */}
      <div className="hidden md:block flex-1 lg:hidden" />

      {/* LEFT — Global controls (RTL: visual left) — ordered Notifications, Theme, Language, Profile */}
      <div className="flex shrink-0 items-center gap-1 lg:gap-1.5">
        <ApprovalBell open={bellOpen} onToggle={() => setBellOpen((o) => !o)} onClose={() => setBellOpen(false)} />
        <div className="hidden sm:block">
          <CalendarSwitcher />
        </div>
        <ThemeSwitch title={`${t('shortcuts.theme')} (Shift+T)`} ariaLabel={t('shortcuts.theme')} />
        <LanguageSwitcher />
        {/* subtle separator before profile */}
        <span aria-hidden className="mx-1 hidden h-6 w-px bg-slate-200 dark:bg-white/10 sm:block" />
        <HoverCard openDelay={100} closeDelay={200}>
          <HoverCardTrigger asChild>
            <button className="group flex items-center gap-2 rounded-full py-1 pe-1 ps-1 transition hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Account menu">
              <span className={`${entrance ? 'shell-element-enter' : ''} flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm shadow-brand-600/20 transition-all duration-500 ease-in-out data-[state=open]:translate-y-1 data-[state=open]:scale-90 data-[state=open]:opacity-0`}>
                {avatarSrc ? <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" /> : <UserRound className="h-4 w-4" />}
              </span>
              <div className="hidden text-start lg:block">
                <p className="max-w-[120px] truncate text-sm font-semibold leading-none text-slate-800 dark:text-neutral-100">{user?.username}</p>
                <p className="max-w-[120px] truncate text-[11px] leading-none text-slate-500 dark:text-neutral-400">
                  {[roles[0] ? tRole(roles[0]) : t('common.role')].filter(Boolean).join(' · ')}
                </p>
              </div>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180 lg:block" />
            </button>
          </HoverCardTrigger>
          <HoverCardContent align="end" sideOffset={8} className="w-64 p-0 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 shadow-xl">
            <div className="flex items-center gap-3 px-4 pt-4 pb-3">
              <div className="relative group/avatar shrink-0">
                <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm">
                  {avatarSrc ? <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" /> : <UserRound className="h-6 w-6" />}
                </span>
                {uploading ? (
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 backdrop-blur-[1px]"><Loader2 className="h-4 w-4 animate-spin text-white" /></span>
                ) : (
                  <div className="absolute inset-0 flex overflow-hidden rounded-full opacity-0 transition group-hover/avatar:opacity-100">
                    <button type="button" onClick={() => avatarInputRef.current?.click()} className="flex flex-1 items-center justify-center bg-black/45 backdrop-blur-[1px] hover:bg-black/60"><Camera className="h-3.5 w-3.5 text-white" /></button>
                    <div className="w-px bg-white/20" />
                    <button type="button" onClick={handleRemoveAvatar} disabled={!avatarSrc} className="flex flex-1 items-center justify-center bg-black/45 backdrop-blur-[1px] hover:bg-rose-600/80 disabled:opacity-40"><X className="h-3.5 w-3.5 text-white" /></button>
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-neutral-100">{user?.username}</p>
                <p className="truncate text-xs text-slate-500 dark:text-neutral-400">{user?.organization?.name}</p>
              </div>
            </div>
            <div className="px-4 pb-3">
              <div className="flex flex-wrap gap-1">
                {roles.map((role) => (
                  <span key={role} className="inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-[0.65rem] font-semibold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">{tRole(role)}</span>
                ))}
              </div>
            </div>
            <div className="h-px bg-slate-200/60 dark:bg-white/10 mx-3" />
            <div className="p-2">
              <button onClick={handleLogout} className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400">
                <LogOut className="h-4 w-4" />{t('auth.logoutSwipe')}
              </button>
            </div>
          </HoverCardContent>
        </HoverCard>
        <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/jpg" className="hidden" onChange={handleAvatarChange} />
      </div>
    </header>
  )
}
