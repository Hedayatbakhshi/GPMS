import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, GraduationCap, LayoutGrid, Search, UserCog, UserRound } from 'lucide-react'
import { apiOptions } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { NAV_SECTIONS } from './nav'

/**
 * Dynamic Island command palette (Ctrl/⌘+K).
 *
 * Two separate rounded elements — a search pill on top, results card below
 * — connected by a translucent "neck" bridge that grows on open and
 * retracts on close.  Both elements are fully rounded (pill shape).
 *
 * Phases: 0 closed → 1 pill appears → 2 neck grows + results open →
 *          3 fully open → 4 results close + neck retracts →
 *          5 pill shrinks away → 0
 */
export default function CommandPalette({ open, onClose }) {
  const { hasPermission } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [results, setResults] = useState({ students: [], programs: [], teachers: [] })
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const [phase, setPhase] = useState(0) // 0-5

  const inputRef = useRef(null)
  const listRef = useRef(null)
  const debounceRef = useRef(null)
  const reqRef = useRef(0)
  const phaseTimer = useRef(null)

  /* ── data ──────────────────────────────────────────────────────────── */
  const pageItems = useMemo(() => {
    const items = []
    NAV_SECTIONS.forEach((section) => {
      section.items.forEach((item) => {
        if (hasPermission(item.perm)) {
          items.push({
            key: 'pages', id: item.to, to: item.to,
            label: t(item.label), section: t(section.key), icon: item.icon,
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

  const flat = useMemo(() => {
    const items = []
    sources.forEach((src) => {
      ;(results[src.key] ?? []).forEach((row) => items.push({ ...src, row, to: src.local ? row.to : src.to }))
    })
    return items
  }, [sources, results])

  /* ── open ──────────────────────────────────────────────────────────── */
  useEffect(() => {
    if (!open) return
    setQuery('')
    setResults({ pages: pageItems, students: [], programs: [], teachers: [] })
    setActive(0)

    setPhase(1)
    window.clearTimeout(phaseTimer.current)
    window.setTimeout(() => inputRef.current?.focus(), 50)
    phaseTimer.current = window.setTimeout(() => setPhase(2), 280)
    phaseTimer.current = window.setTimeout(() => setPhase(3), 750)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => () => {
    window.clearTimeout(phaseTimer.current)
    window.clearTimeout(debounceRef.current)
  }, [])

  /* ── close — no transition/animation overlap ────────────────────────── */
  const requestClose = useCallback(() => {
    if (phase === 0 || phase >= 4) return
    window.clearTimeout(phaseTimer.current)
    // Phase 4: results + neck collapse (pill stays wide)
    setPhase(4)
    phaseTimer.current = window.setTimeout(() => {
      // Phase 5: pill shrinks away (animation-only, no transition)
      setPhase(5)
      phaseTimer.current = window.setTimeout(() => {
        setPhase(0)
        onClose()
      }, 500)
    }, 450)
  }, [phase, onClose])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && phase >= 1 && phase <= 3) {
        e.preventDefault(); requestClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [requestClose, phase])

  /* ── search ────────────────────────────────────────────────────────── */
  useEffect(() => {
    if (phase < 1) return
    const q = query.trim().toLowerCase()
    const id = ++reqRef.current
    window.clearTimeout(debounceRef.current)
    if (!q) {
      setResults({ pages: pageItems, students: [], programs: [], teachers: [] })
      setActive(0); setLoading(false); return
    }
    setLoading(true)
    debounceRef.current = window.setTimeout(async () => {
      const out = {
        pages: pageItems.filter((p) => p.label.toLowerCase().includes(q) || p.section.toLowerCase().includes(q)),
        students: [], programs: [], teachers: [],
      }
      await Promise.all(
        sources.filter((s) => !s.local).map(async (src) => {
          try {
            const ep = src.key === 'teachers' ? 'supervisor-teachers'
              : src.key === 'programs' ? 'student-programs' : 'students'
            // Search results go through the session-cached apiOptions so an
            // identical query resolves instantly (bounded cache, in-flight
            // dedup, invalidation on writes, and cleared on logout).
            const res = await apiOptions(`/${ep}?search=${encodeURIComponent(query.trim())}&per_page=6`)
            out[src.key] = res.data?.data ?? []
          } catch { out[src.key] = [] }
        }),
      )
      if (reqRef.current === id) { setResults(out); setActive(0); setLoading(false) }
    }, 250)
    return () => window.clearTimeout(debounceRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, phase, sources, pageItems])

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  /* ── keyboard ──────────────────────────────────────────────────────── */
  function onKeyDown(e) {
    if (e.key === 'ArrowDown' && flat.length > 0) {
      e.preventDefault(); setActive((i) => Math.min(i + 1, flat.length - 1))
    } else if (e.key === 'ArrowUp' && flat.length > 0) {
      e.preventDefault(); setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault(); if (flat[active]) select(flat[active])
    }
  }
  function select(item) { requestClose(); navigate(item.to) }
  function subtitle(src, row) {
    if (src.local) return row.section
    if (src.key === 'students') return row.registration_number
    if (src.key === 'programs')
      return [row.student?.registration_number, row.department?.department_name].filter(Boolean).join(' · ')
    return row.department?.department_name ?? ''
  }

  if (phase === 0) return null

  // Build class strings — each phase maps to exactly one set of classes
  const pillCls = [
    'di-pill',
    phase === 1 && 'di-pill-enter',
    phase === 2 && 'di-pill-stretch',
    (phase === 3 || phase === 4) && 'di-pill-open',
    phase === 5 && 'di-pill-shrink',
  ].filter(Boolean).join(' ')

  const resultsCls = [
    'di-results-card',
    (phase === 2 || phase === 3) && 'di-results-open',
    phase === 4 && 'di-results-close',
  ].filter(Boolean).join(' ')

  // Always mount the card from phase 1 so the open transition has a
  // "before" state (max-height:0, opacity:0) to animate FROM.
  const showResults = phase >= 1

  return (
    <>
      {/* ── backdrop ────────────────────────────────────────────────── */}
      <div
        className={`di-backdrop ${phase === 5 ? 'di-backdrop-out' : ''} fixed inset-0 z-50 bg-white/20 backdrop-blur-lg dark:bg-white/5`}
        onPointerDown={(e) => { if (e.target === e.currentTarget) requestClose() }}
        role="dialog" aria-modal="true" aria-label={t('header.search')}
      />

      {/* ── Dynamic Island — centred ───────────────────────────────── */}
      <div className="di-center z-50">

        {/* ── Search pill (fully rounded, always visible) ─────────────── */}
        <div className={pillCls}>
          <div className="flex items-center gap-2.5 px-4 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-500 dark:text-neutral-500" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t('palette.placeholder')}
              className="di-input h-full w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              aria-label={t('header.search')}
            />
            <kbd className="di-kbd hidden shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline dark:border-neutral-700 dark:bg-neutral-800">
              ESC
            </kbd>
          </div>
        </div>

        {/* ── Results card (fully rounded, separate element) ──────────── */}
        {phase >= 1 && (
          <div className={resultsCls}>
            <div ref={listRef} className="max-h-80 overflow-y-auto p-2">
              {query.trim() && loading && (
                <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-neutral-500">{t('common.loading')}</p>
              )}
              {query.trim() && !loading && flat.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-neutral-500">{t('palette.noResults')}</p>
              )}
              {!loading && sources.map((src) => {
                const rows = results[src.key] ?? []
                if (!rows.length) return null
                const Icon = src.icon
                return (
                  <div key={src.key} className="mb-1">
                    <p className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-500">
                      <Icon className="h-3.5 w-3.5" />{src.label}
                    </p>
                    {rows.map((row) => {
                      const idx = flat.findIndex((f) => f.key === src.key && f.row === row)
                      const RowIcon = src.local ? row.icon : Icon
                      return (
                        <button
                          key={row.id ?? row[`${src.key === 'programs' ? 'student_program' : src.key === 'teachers' ? 'supervisor_teacher' : 'student'}_id`] ?? idx}
                          data-active={idx === active}
                          onMouseEnter={() => setActive(idx)}
                          onClick={() => select(flat[idx])}
                          className={`relative z-0 flex w-full items-center gap-3 rounded-[11px] px-3 py-2.5 text-start transition ${
                            idx === active ? 'bg-brand-50 dark:bg-brand-950/60' : 'hover:bg-slate-50 dark:hover:bg-neutral-800/60'
                          }`}
                        >
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] ${
                            idx === active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
                          }`}>
                            <RowIcon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-800 dark:text-neutral-100">
                              {src.local ? row.label : src.key === 'programs' ? row.student?.name : row.name}
                            </span>
                            <span className="block truncate text-xs text-slate-500 dark:text-neutral-500">{subtitle(src, row)}</span>
                          </span>
                          {idx === active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-brand-500 dark:text-brand-400" />}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-400 dark:border-neutral-700 dark:text-neutral-500">
              <span>{t('palette.hint')}</span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="di-kbd rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-neutral-700 dark:bg-neutral-800">/</kbd>
                  {t('header.search')}
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="di-kbd rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-neutral-700 dark:bg-neutral-800">⇧T</kbd>
                  {t('header.theme')}
                </span>
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
