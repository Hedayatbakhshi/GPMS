import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, ChevronDown, CornerDownLeft, LayoutGrid, Loader2, LogOut, Menu, Search, UserCog, UserRound, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { api, apiUpload, apiOptions } from '../api/client'
import { NAV_SECTIONS } from './nav'
import ApprovalBell from './ApprovalBell'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeSwitch from './ThemeSwitch'
import CalendarSwitcher from './CalendarSwitcher'
import Tooltip from './Tooltip'
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card'

export default function Header({ onMenuClick, menuOpen = false, entrance = false }) {
  const { user, roles, logout, refreshUser, hasPermission } = useAuth()
  const { t, tRole } = useLanguage()
  const toast = useToast()
  const navigate = useNavigate()
  const [bellOpen, setBellOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const rootRef = useRef(null)
  const avatarInputRef = useRef(null)
  const avatarSrc = user?.avatar_path ? `/storage/${user.avatar_path}` : (user?.avatar_url || null)

  // inline search state (replaces Dynamic Island palette)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [results, setResults] = useState({ students: [], programs: [], teachers: [] })
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const [mobileOpen, setMobileOpen] = useState(false)
  const inputRef = useRef(null)
  const wrapRef = useRef(null)
  const mobileWrapRef = useRef(null)
  const dropdownRef = useRef(null)
  const mobileDropdownRef = useRef(null)
  const reqRef = useRef(0)
  const debounceRef = useRef(null)

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  async function handleLogout() { await logout(); navigate('/login', { replace: true }) }
  async function handleAvatarChange(e) {
    const file = e.target.files?.[0]; if (!file) return; e.target.value=''
    if (!file.type.startsWith('image/')) { toast.error(t('common.invalidImage')); return }
    const fd=new FormData(); fd.append('avatar', file); setUploading(true)
    try{ await apiUpload('/auth/avatar', fd); await refreshUser(); toast.success(t('common.avatarUpdated')) }catch(err){ toast.error(err?.message||t('common.error')) }finally{ setUploading(false)}
  }
  async function handleRemoveAvatar(){ setUploading(true); try{ await api('/auth/avatar',{method:'POST',body:{remove_avatar:true}}); await refreshUser(); toast.success(t('common.avatarRemoved')) }catch(err){ toast.error(err?.message||t('common.error')) }finally{ setUploading(false)} }

  const pageItems = useMemo(()=>{
    const items=[]; NAV_SECTIONS.forEach(s=>{ s.items.forEach(item=>{ if(hasPermission(item.perm)) items.push({key:'pages', id:item.to, to:item.to, label:t(item.label), section:t(s.key), icon:item.icon}) }) }); return items
  },[hasPermission,t])

  const sources = useMemo(()=>{
    const list=[{key:'pages', label:t('palette.pages'), icon:LayoutGrid, to:null, local:true}]
    if(hasPermission('student.view')) list.push({key:'students', label:t('palette.students'), icon:UserRound, to:'/students'})
    if(hasPermission('student-program.view')) list.push({key:'programs', label:t('palette.programs'), icon:LayoutGrid, to:'/student-programs'})
    if(hasPermission('supervisor-teacher.view')) list.push({key:'teachers', label:t('palette.teachers'), icon:UserCog, to:'/supervisor-teachers'})
    return list
  },[hasPermission,t])

  const flat = useMemo(()=>{
    const items=[]; sources.forEach(src=>{ (results[src.key]??[]).forEach(row=> items.push({...src,row,to: src.local?row.to:src.to})) }); return items
  },[sources, results])

  // search effect
  useEffect(()=>{
    const q=query.trim().toLowerCase()
    const id=++reqRef.current
    window.clearTimeout(debounceRef.current)
    if(!q){
      setResults({pages: pageItems, students:[], programs:[], teachers:[]})
      setActive(0); setLoading(false); return
    }
    setLoading(true)
    debounceRef.current=window.setTimeout(async()=>{
      const out={ pages: pageItems.filter(p=> p.label.toLowerCase().includes(q)||p.section.toLowerCase().includes(q)), students:[], programs:[], teachers:[]}
      await Promise.all(sources.filter(s=>!s.local).map(async src=>{
        try{
          const ep= src.key==='teachers' ? 'supervisor-teachers' : src.key==='programs' ? 'student-programs' : 'students'
          const res= await apiOptions(`/${ep}?search=${encodeURIComponent(query.trim())}&per_page=6`)
          out[src.key]= res.data?.data ?? []
        }catch{ out[src.key]=[] }
      }))
      if(reqRef.current===id){ setResults(out); setActive(0); setLoading(false) }
    },250)
    return()=> window.clearTimeout(debounceRef.current)
  },[query, pageItems, sources])

  // init results when focused with empty query
  useEffect(()=>{ if(focused) setResults(r=> r.pages?.length ? r : {pages: pageItems, students:[], programs:[], teachers:[]}) },[focused, pageItems])

  // outside click & esc — close when click is outside any search container/dropdown
  useEffect(()=>{
    function onPointerDown(e){
      const insideDesktop = wrapRef.current?.contains(e.target) || dropdownRef.current?.contains(e.target)
      const insideMobile = mobileWrapRef.current?.contains(e.target) || mobileDropdownRef.current?.contains(e.target)
      if(!insideDesktop && !insideMobile){
        setFocused(false); setMobileOpen(false)
      }
    }
    function onKey(e){ if(e.key==='Escape'){ setFocused(false); setMobileOpen(false) } }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return()=>{ document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKey)}
  },[])

  // "/" and Ctrl/Cmd K to focus — Ctrl/Cmd K must be captured even inside inputs and must prevent browser's address-bar focus
  useEffect(()=>{
    function onKey(e){
      const isInput = e.target?.tagName==='INPUT' || e.target?.tagName==='TEXTAREA' || e.target?.isContentEditable
      const isSlash = e.key==='/' && !e.metaKey && !e.ctrlKey && !e.altKey
      const isK = (e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase()==='k')
      if(isK){
        e.preventDefault()
        e.stopPropagation()
        if(window.innerWidth < 768) setMobileOpen(true)
        setFocused(true)
        setTimeout(()=> {
          const el = window.innerWidth < 768 ? mobileWrapRef.current?.querySelector('input') : inputRef.current
          el?.focus()
        }, 50)
        return
      }
      if(isSlash){
        if(isInput) return
        e.preventDefault()
        if(window.innerWidth < 768) setMobileOpen(true)
        setFocused(true)
        setTimeout(()=> inputRef.current?.focus(), 50)
      }
    }
    window.addEventListener('keydown', onKey)
    return()=> window.removeEventListener('keydown', onKey)
  },[])

  function onKeyDown(e){
    if(!focused && !mobileOpen) return
    if(e.key==='ArrowDown' && flat.length>0){ e.preventDefault(); setActive(i=> Math.min(i+1, flat.length-1)) }
    else if(e.key==='ArrowUp' && flat.length>0){ e.preventDefault(); setActive(i=> Math.max(i-1,0)) }
    else if(e.key==='Enter'){ if(flat[active]){ e.preventDefault(); select(flat[active]) } }
  }
  function select(item){
    setFocused(false); setMobileOpen(false); setQuery(''); navigate(item.to)
  }
  function subtitle(src,row){
    if(src.local) return row.section
    if(src.key==='students') return row.registration_number
    if(src.key==='programs') return [row.student?.registration_number, row.department?.department_name].filter(Boolean).join(' · ')
    return row.department?.department_name ?? ''
  }

  const showDropdown = (focused || mobileOpen) && (query.trim() || true)

  return (
    <header
      ref={rootRef}
      className={`${entrance ? 'header-entrance' : ''} glass-edge glass-edge-glow sticky top-3 z-20 mx-3 flex h-16 items-center gap-3 rounded-2xl px-4 lg:top-4 lg:mx-0 lg:gap-4 lg:px-5 print:hidden`}
    >
      {/* RIGHT — menu only (logo + branding lives in Brand.jsx, keeps RTL on right) */}
      <div className="flex min-w-0 items-center">
        <Tooltip content={menuOpen ? t('common.collapseMenu') : t('common.expandMenu')}>
          <button
            onClick={onMenuClick}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-white/60 hover:text-slate-700 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-200"
            aria-label="Toggle sidebar"
            aria-expanded={menuOpen}
          >
            <span className="relative block h-[18px] w-[18px]">
              <Menu className={`absolute inset-0 h-[18px] w-[18px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? 'scale-75 rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100'}`} />
              <X className={`absolute inset-0 h-[18px] w-[18px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? 'scale-100 rotate-0 opacity-100' : 'scale-75 -rotate-90 opacity-0'}`} />
            </span>
          </button>
        </Tooltip>
      </div>

      {/* CENTER — Global search (largest control, unified with header glass) */}
      <div className="hidden flex-1 justify-center md:flex">
        <div ref={wrapRef} className="relative w-full max-w-[640px]">
          <div className={`flex h-10 w-full items-center gap-2.5 rounded-full border px-3.5 transition ${focused ? 'border-brand-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-800' : 'border-white/30 bg-white/45 backdrop-blur-sm hover:bg-white/60 dark:border-white/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.08]'}`}>
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={e=> setQuery(e.target.value)}
              onFocus={()=> setFocused(true)}
              onKeyDown={onKeyDown}
              placeholder={t('header.search')}
              className="h-full w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              aria-label={t('header.search')}
            />
            {!focused && (
              <kbd className="hidden shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium leading-none text-slate-500 dark:border-white/10 dark:bg-white/10 dark:text-neutral-400 lg:inline-block">
                {isMac ? '⌘ K' : 'Ctrl K'}
              </kbd>
            )}
            {focused && query && (
              <button onClick={()=> setQuery('')} className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Clear"><X className="h-3.5 w-3.5" /></button>
            )}
          </div>
          {/* dropdown */}
          {showDropdown && focused && (
            <div ref={dropdownRef} className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-800">
              <div className="max-h-[380px] overflow-y-auto p-2">
                {query.trim() && loading && <p className="px-3 py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>}
                {query.trim() && !loading && flat.length===0 && <p className="px-3 py-6 text-center text-sm text-slate-500">{t('palette.noResults')}</p>}
                {!loading && sources.map(src=>{
                  const rows=results[src.key]??[]; if(!rows.length) return null
                  const Icon=src.icon
                  return (
                    <div key={src.key} className="mb-1">
                      <p className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-500"><Icon className="h-3.5 w-3.5" />{src.label}</p>
                      {rows.map(row=>{
                        const idx=flat.findIndex(f=> f.key===src.key && f.row===row)
                        const RowIcon= src.local ? row.icon : Icon
                        return (
                          <button
                            key={row.id ?? row[`${src.key==='programs' ? 'student_program' : src.key==='teachers' ? 'supervisor_teacher' : 'student'}_id`] ?? idx}
                            data-active={idx===active}
                            onMouseEnter={()=> setActive(idx)}
                            onClick={()=> select(flat[idx])}
                            className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-start transition ${idx===active ? 'bg-brand-50 dark:bg-brand-950/60' : 'hover:bg-slate-50 dark:hover:bg-neutral-700/50'}`}
                          >
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${idx===active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-neutral-700 dark:text-neutral-400'}`}><RowIcon className="h-4 w-4" /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-slate-800 dark:text-neutral-100">{src.local ? row.label : src.key==='programs' ? row.student?.name : row.name}</span>
                              <span className="block truncate text-xs text-slate-500 dark:text-neutral-500">{subtitle(src,row)}</span>
                            </span>
                            {idx===active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-brand-500" />}
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-[11px] text-slate-400 dark:border-neutral-700 dark:text-neutral-500">
                <span>{t('palette.hint')}</span>
                <span className="hidden sm:inline">ESC to close</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile search icon / expanded input */}
      <div className="flex flex-1 justify-end md:hidden">
        {!mobileOpen ? (
          <button
            onClick={()=> { setMobileOpen(true); setTimeout(()=> mobileWrapRef.current?.querySelector('input')?.focus(), 50) }}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-white/60 dark:text-neutral-400 dark:hover:bg-white/10"
            aria-label={t('header.search')}
          >
            <Search className="h-4 w-4" />
          </button>
        ) : (
          <div ref={mobileWrapRef} className="flex w-full items-center gap-2">
            <div className="flex h-9 flex-1 items-center gap-2 rounded-full border border-white/30 bg-white/50 px-3 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06]">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={e=> setQuery(e.target.value)}
                onFocus={()=> setFocused(true)}
                onKeyDown={onKeyDown}
                placeholder={t('header.search')}
                className="h-full w-full bg-transparent text-sm outline-none dark:text-neutral-100"
              />
              <button onClick={()=> { setMobileOpen(false); setQuery(''); setFocused(false) }} className="shrink-0 text-slate-400"><X className="h-4 w-4" /></button>
            </div>
          </div>
        )}
      </div>
      {/* mobile dropdown portal */}
      {mobileOpen && showDropdown && (
        <div ref={mobileDropdownRef} className="absolute inset-x-3 top-[68px] z-30 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-800 md:hidden">
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {query.trim() && loading && <p className="px-3 py-6 text-center text-sm text-slate-500">{t('common.loading')}</p>}
            {query.trim() && !loading && flat.length===0 && <p className="px-3 py-6 text-center text-sm text-slate-500">{t('palette.noResults')}</p>}
            {!loading && sources.map(src=>{
              const rows=results[src.key]??[]; if(!rows.length) return null
              return (
                <div key={src.key}>
                  <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{src.label}</p>
                  {rows.map(row=>{
                    const idx=flat.findIndex(f=> f.key===src.key && f.row===row)
                    return <button key={idx} onClick={()=> select(flat[idx])} className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-start hover:bg-slate-50"><span className="text-sm text-slate-800">{src.local ? row.label : row.name}</span></button>
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="hidden md:block flex-1 lg:hidden" />

      {/* LEFT — Global controls (compact utilities, unified with header glass) */}
      <div className="flex shrink-0 items-center gap-0.5 lg:gap-1">
        <ApprovalBell open={bellOpen} onToggle={() => setBellOpen((o) => !o)} onClose={() => setBellOpen(false)} />
        <div className="hidden sm:block"><CalendarSwitcher /></div>
        <span className="inline-flex items-center"><ThemeSwitch title={`${t('shortcuts.theme')} (Shift+T)`} ariaLabel={t('shortcuts.theme')} /></span>
        <LanguageSwitcher />
        <span aria-hidden className="mx-1.5 hidden h-6 w-px bg-slate-200/60 dark:bg-white/10 sm:block" />
        <HoverCard openDelay={100} closeDelay={200}>
          <HoverCardTrigger asChild>
            <button className="group flex items-center gap-2 rounded-full py-1 pe-1.5 ps-1 transition hover:bg-white/60 dark:hover:bg-white/10" aria-label="Account menu">
              <span className={`${entrance ? 'shell-element-enter' : ''} flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm transition-all duration-500 ease-in-out data-[state=open]:translate-y-1 data-[state=open]:scale-90 data-[state=open]:opacity-0`}>
                {avatarSrc ? <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" /> : <UserRound className="h-4 w-4" />}
              </span>
              <div className="hidden text-start lg:block">
                <p className="max-w-[160px] truncate text-sm font-semibold leading-none text-slate-800 dark:text-neutral-100">{user?.username}</p>
                <p className="max-w-[160px] truncate text-[11px] leading-none text-slate-500 dark:text-neutral-400">{user?.organization?.name || [roles[0] ? tRole(roles[0]) : t('common.role')].filter(Boolean).join(' · ')}</p>
              </div>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180 lg:block" />
            </button>
          </HoverCardTrigger>
          <HoverCardContent align="end" sideOffset={8} className="w-80 flex flex-col gap-0 p-0 rounded-xl bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 shadow-xl">
            <div className="flex items-center gap-3 px-4 pt-4 pb-3">
              <div className="relative group/avatar shrink-0">
                <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm">
                  {avatarSrc ? <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" /> : <UserRound className="h-6 w-6" />}
                </span>
                {uploading ? <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 backdrop-blur-[1px]"><Loader2 className="h-4 w-4 animate-spin text-white" /></span> : (
                  <div className="absolute inset-0 flex overflow-hidden rounded-full opacity-0 transition group-hover/avatar:opacity-100">
                    <button type="button" onClick={() => avatarInputRef.current?.click()} className="flex flex-1 items-center justify-center bg-black/45 backdrop-blur-[1px] hover:bg-black/60"><Camera className="h-3.5 w-3.5 text-white" /></button>
                    <div className="w-px bg-white/20" />
                    <button type="button" onClick={handleRemoveAvatar} disabled={!avatarSrc} className="flex flex-1 items-center justify-center bg-black/45 backdrop-blur-[1px] hover:bg-rose-600/80 disabled:opacity-40"><X className="h-3.5 w-3.5 text-white" /></button>
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 dark:text-neutral-100">{user?.username}</p>
                <p className="text-xs text-slate-500 dark:text-neutral-400 break-words">{user?.organization?.name}</p>
              </div>
            </div>
            {roles.length > 0 && <div className="px-4 pb-3"><div className="flex flex-wrap gap-1">{roles.map((role) => (<span key={role} className="inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-[0.65rem] font-semibold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">{tRole(role)}</span>))}</div></div>}
            <div className="h-px bg-slate-200/60 dark:bg-white/10 mx-3" />
            <div className="p-2 mt-auto"><button onClick={handleLogout} className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400"><LogOut className="h-4 w-4" />{t('auth.logoutSwipe')}</button></div>
          </HoverCardContent>
        </HoverCard>
        <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/jpg" className="hidden" onChange={handleAvatarChange} />
      </div>
    </header>
  )
}
