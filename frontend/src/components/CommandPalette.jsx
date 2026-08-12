import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, GraduationCap, LayoutGrid, Search, UserCog, UserRound } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { NAV_SECTIONS } from './nav'

/**
 * Global search palette (Ctrl/⌘+K): debounced search across students,
 * student programs, and supervisor teachers — each source permission-gated.
 * Arrow keys navigate, Enter opens the target page, Esc closes.
 */
export default function CommandPalette({ open, onClose }) {
  const { hasPermission } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState({ students: [], programs: [], teachers: [] })
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const [closing, setClosing] = useState(false)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const debounceRef = useRef(null)
  const reqRef = useRef(0)
  const closeTimerRef = useRef(null)

  // Every sidebar page the user can see (same permission filter as the nav).
  const pageItems = useMemo(() => {
    const items = []
    NAV_SECTIONS.forEach((section) => {
      section.items.forEach((item) => {
        if (hasPermission(item.perm)) {
          items.push({
            key: 'pages',
            id: item.to,
            to: item.to,
            label: t(item.label),
            section: t(section.key),
            icon: item.icon,
          })
        }
      })
    })
    return items
  }, [hasPermission, t])

  const sources = useMemo(() => {
    const list = [{ key: 'pages', label: t('palette.pages'), icon: LayoutGrid, to: null, local: true }]
    if (hasPermission('student.view'))
      list.push({ key: 'students', label: t('palette.students'), icon: UserRound, to: '/students' })
    if (hasPermission('student-program.view'))
      list.push({ key: 'programs', label: t('palette.programs'), icon: GraduationCap, to: '/student-programs' })
    if (hasPermission('supervisor-teacher.view'))
      list.push({ key: 'teachers', label: t('palette.teachers'), icon: UserCog, to: '/supervisor-teachers' })
    return list
  }, [hasPermission, t])

  // Flatten grouped results into one navigable list for keyboard handling.
  const flat = useMemo(() => {
    const items = []
    sources.forEach((src) => {
      ;(results[src.key] ?? []).forEach((row) => items.push({ ...src, row, to: src.local ? row.to : src.to }))
    })
    return items
  }, [sources, results])

  useEffect(() => {
    if (!open) return
    setQuery('')
    // Seed pages immediately so the menu is visible on the very first frame.
    setResults({ pages: pageItems, students: [], programs: [], teachers: [] })
    setActive(0)
    setClosing(false)
    window.clearTimeout(closeTimerRef.current)
    window.setTimeout(() => inputRef.current?.focus(), 30)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Clear the exit timer if the palette unmounts early.
  useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

  useEffect(() => {
    if (!open) return
    const q = query.trim().toLowerCase()
    const id = ++reqRef.current
    window.clearTimeout(debounceRef.current)

    // Empty query: show the full sidebar menu instantly (no network call).
    if (!q) {
      setResults({ pages: pageItems, students: [], programs: [], teachers: [] })
      setActive(0)
      setLoading(false)
      return
    }

    setLoading(true)
    debounceRef.current = window.setTimeout(async () => {
      const out = {
        pages: pageItems.filter(
          (p) => p.label.toLowerCase().includes(q) || p.section.toLowerCase().includes(q),
        ),
        students: [],
        programs: [],
        teachers: [],
      }
      await Promise.all(
        sources
          .filter((src) => !src.local)
          .map(async (src) => {
            try {
              const endpoint =
                src.key === 'teachers'
                  ? 'supervisor-teachers'
                  : src.key === 'programs'
                    ? 'student-programs'
                    : 'students'
              const res = await api(`/${endpoint}?search=${encodeURIComponent(query.trim())}&per_page=6`)
              out[src.key] = res.data?.data ?? []
            } catch {
              out[src.key] = []
            }
          }),
      )
      if (reqRef.current === id) {
        setResults(out)
        setActive(0)
        setLoading(false)
      }
    }, 250)

    return () => window.clearTimeout(debounceRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open, sources, pageItems])

  // Keep the active item scrolled into view inside the results list.
  useEffect(() => {
    const el = listRef.current?.querySelector('[data-active="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [active])

  // Play the exit animation (mirror of the entrance), then really unmount.
  // Duration must match the .palette-*-out CSS animation (350ms).
  const requestClose = useCallback(() => {
    // No-op when already closed (Esc pressed while the palette isn't open
    // would otherwise flash it on screen) or mid-exit.
    if (!open || closing) return
    setClosing(true)
    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      setClosing(false)
      onClose()
    }, 350)
  }, [open, closing, onClose])

  // Close on Escape even when focus is outside the input (e.g. on a result).
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [requestClose])

  if (!open && !closing) return null

  function itemSubtitle(src, row) {
    if (src.local) return row.section
    if (src.key === 'students') return row.registration_number
    if (src.key === 'programs') {
      const dept = row.department?.department_name
      return [row.student?.registration_number, dept].filter(Boolean).join(' · ')
    }
    return row.department?.department_name ?? ''
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' && flat.length > 0) {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, flat.length - 1))
    } else if (e.key === 'ArrowUp' && flat.length > 0) {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = flat[active]
      if (item) select(item)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      requestClose()
    }
  }

  function select(item) {
    requestClose()
    navigate(item.to)
  }

  return (
    <div
      className={`palette-backdrop ${closing ? 'palette-backdrop-out' : ''} fixed inset-0 z-50 flex items-center justify-center bg-white/35 px-4 pb-[8vh] backdrop-blur-lg dark:bg-black/50`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('header.search')}
    >
      <div
        className={`palette-panel glass-edge relative ${closing ? 'palette-panel-out' : ''} w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white/40 shadow-2xl shadow-slate-900/20 backdrop-blur-xl dark:border-neutral-700 dark:bg-neutral-900/40`}
      >
        {/* Input row */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 dark:border-neutral-700">
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('palette.placeholder')}
            className="h-14 w-full bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400 dark:text-neutral-100"
            aria-label={t('header.search')}
          />
          <kbd className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-neutral-700 dark:bg-neutral-800">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-80 overflow-y-auto p-2">
          {query.trim() && loading && (
            <p className="px-3 py-6 text-center text-sm text-slate-400 dark:text-neutral-500">{t('common.loading')}</p>
          )}

          {query.trim() && !loading && flat.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-slate-400 dark:text-neutral-500">{t('palette.noResults')}</p>
          )}

          {!loading &&
            sources.map((src) => {
              const rows = results[src.key] ?? []
              if (rows.length === 0) return null
              const Icon = src.icon
              return (
                <div key={src.key} className="mb-1">
                  <p className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-neutral-500">
                    <Icon className="h-3.5 w-3.5" />
                    {src.label}
                  </p>
                  {rows.map((row) => {
                    const idx = flat.findIndex((f) => f.key === src.key && f.row === row)
                    const RowIcon = src.local ? row.icon : Icon
                    return (
                      <button
                        key={
                          row.id ??
                          row[`${src.key === 'programs' ? 'student_program' : src.key === 'teachers' ? 'supervisor_teacher' : 'student'}_id`] ??
                          idx
                        }
                        data-active={idx === active}
                        onMouseEnter={() => setActive(idx)}
                        onClick={() => select(flat[idx])}
                        className={`aurora-hover relative z-0 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition ${
                          idx === active ? 'bg-brand-50 dark:bg-brand-950/60' : 'hover:bg-slate-50 dark:hover:bg-neutral-800/60'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            idx === active
                              ? 'bg-brand-600 text-white'
                              : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
                          }`}
                        >
                          <RowIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800 dark:text-neutral-100">
                            {src.local ? row.label : src.key === 'programs' ? row.student?.name : row.name}
                          </span>
                          <span className="block truncate text-xs text-slate-400 dark:text-neutral-500">
                            {itemSubtitle(src, row)}
                          </span>
                        </span>
                        {idx === active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-brand-500 dark:text-brand-400" />}
                      </button>
                    )
                  })}
                </div>
              )
            })}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-400 dark:border-neutral-700 dark:text-neutral-500">
          <span>{t('palette.hint')}</span>
          <span className="flex shrink-0 items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-neutral-700 dark:bg-neutral-800">/</kbd>
              {t('header.search')}
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-neutral-700 dark:bg-neutral-800">⇧T</kbd>
              {t('header.theme')}
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}
