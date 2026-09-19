import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Inbox,
  Loader2,
  Rows3,
  SearchX,
  X,
} from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import SkeletonRows from './SkeletonRows'
import { Skeleton } from './Skeleton'

// Below this width the table becomes a stack of cards (one per row) so phones
// never have to scroll a 560px-wide table sideways. Matches Tailwind's `md`.
const PHONE_QUERY = '(max-width: 767.98px)'

/** True while the viewport matches `query`; false where matchMedia is missing (SSR / old jsdom). */
function useMediaQuery(query) {
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false)
  const [matches, setMatches] = useState(get)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(query)
    const onChange = (e) => setMatches(e.matches)
    setMatches(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [query])
  return matches
}

/**
 * Generic table for CRUD lists.
 * columns: [{ key, header, render(row), className, sortable, sortValue(row) }]
 *   - `sortable: true` adds a clickable sort toggle (client-side, on the
 *     loaded rows — the current page).
 *   - `sortValue(row)` overrides the value used for sorting (defaults to the
 *     rendered text or row[key]).
 * meta: pagination metadata from the backend envelope.
 * sticky: keeps the header visible while scrolling a tall table (on by
 *   default; print always resets it so tables aren't clipped).
 * tableId: enables the column-visibility menu and persists choices to
 *   localStorage under `gpms:table-cols:<tableId>`.
 * selectable: shows a checkbox column for bulk actions.
 * rowKey: the row field that uniquely identifies a row (default 'id').
 * bulkActions: [{ key, label, icon, variant, onClick(selectedKeys) }] — shown
 *   in a selection bar when rows are checked; selection clears after the
 *   action's promise resolves.
 * refreshing: true while rows already on screen are being refreshed in the
 *   background — shows a subtle "Refreshing…" chip instead of a skeleton.
 * filtered: true when a search / filter is active, so an empty result reads
 *   as "no matches" (with the clear action) instead of "nothing here yet".
 * Below `md` rows render as stacked cards: every visible column becomes a
 *   label/value line and the `actions` column (key === 'actions') moves to
 *   the card footer.
 */
export default function DataTable({
  columns,
  rows,
  meta,
  loading,
  refreshing = false,
  error,
  onRetry,
  onPage,
  emptyHint,
  emptyAction,
  filtered = false,
  sticky = true,
  tableId,
  onSort,
  selectable = false,
  rowKey = 'id',
  bulkActions = [],
}) {
  const { t, formatNumber } = useLanguage()
  const [sortKey, setSortKey] = useState(null)
  const [sortDir, setSortDir] = useState('asc')
  // Hidden columns are persisted to localStorage so the user's layout choice
  // survives page refreshes. Keyed by `tableId` to keep tables independent.
  const [hiddenCols, setHiddenCols] = useState(() => readHidden(tableId))
  const [colsOpen, setColsOpen] = useState(false)
  const colsRef = useRef(null)
  const [density, setDensity] = useState(readDensity)
  const [selected, setSelected] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const selectAllRef = useRef(null)
  const isPhone = useMediaQuery(PHONE_QUERY)

  // Close the columns menu on outside click / Escape.
  useEffect(() => {
    if (!colsOpen) return
    function onPointerDown(e) {
      if (colsRef.current && !colsRef.current.contains(e.target)) setColsOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setColsOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [colsOpen])

  // Selection is per loaded page — drop stale keys whenever the data changes
  // so the user doesn't accidentally act on rows that are no longer visible.
  useEffect(() => {
    setSelected(new Set())
  }, [rows])

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.includes(c.key)),
    [columns, hiddenCols],
  )

  // Client-side sort on the current page only — server-side sorting (via
  // onSort) bypasses this entirely since the backend returns pre-sorted data.
  const sortedRows = useMemo(() => {
    if (onSort || !sortKey) return rows
    const col = columns.find((c) => c.key === sortKey)
    if (!col) return rows
    const dir = sortDir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = col.sortValue ? col.sortValue(a) : String(a[sortKey] ?? '')
      const vb = col.sortValue ? col.sortValue(b) : String(b[sortKey] ?? '')
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir
    })
  }, [rows, sortKey, sortDir, columns, onSort])

  const getKey = (row) => String(row[rowKey] ?? '')
  // Tri-state checkbox: all selected, some selected (indeterminate), or none.
  const allSelected = sortedRows.length > 0 && sortedRows.every((row) => selected.has(getKey(row)))
  const someSelected = selected.size > 0 && !allSelected

  // Reflect the tri-state (all / some / none) on the select-all checkbox.
  // Uses the native `indeterminate` property which can't be set via JSX.
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected
    }
  }, [someSelected, sortedRows, selected])

  function toggleSort(col) {
    if (!col.sortable) return
    const nextDir = sortKey === col.key && sortDir === 'asc' ? 'desc' : 'asc'
    setSortKey(col.key)
    setSortDir(nextDir)
    if (onSort) onSort(col.key, nextDir)
  }

  function toggleColumn(key) {
    setHiddenCols((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      writeHidden(tableId, next)
      return next
    })
  }

  function toggleDensity() {
    setDensity((d) => {
      const next = d === 'compact' ? 'comfortable' : 'compact'
      writeDensity(next)
      return next
    })
  }

  function toggleRow(row) {
    const key = getKey(row)
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) {
        sortedRows.forEach((row) => next.delete(getKey(row)))
      } else {
        sortedRows.forEach((row) => next.add(getKey(row)))
      }
      return next
    })
  }

  async function runBulk(action) {
    const keys = [...selected]
    setBulkBusy(true)
    try {
      await action.onClick(keys)
      // The action reported its own result — drop the finished selection.
      setSelected(new Set())
    } catch {
      // The action surfaces its own error toast; keep the selection so the
      // user can retry instead of silently losing it.
    } finally {
      setBulkBusy(false)
    }
  }

  const dense = density === 'compact'
  const thClass = dense ? 'px-3 py-1.5' : 'px-3 py-2.5'
  const tdClass = dense ? 'px-3 py-1.5' : 'px-3 py-2'
  // The density toggle is available on every table; the column-visibility
  // menu and its count only when a tableId is provided.
  const showToolbar = columns.length > 0
  const colSpan = visibleColumns.length + (selectable ? 1 : 0)

  // Empty state: an active search/filter that matched nothing is a different
  // situation from a list that has no records yet — the copy and the offered
  // action (clear filters vs. create) differ.
  const emptyState = (
    <div className="mx-auto flex max-w-xs flex-col items-center px-4 py-12 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-neutral-800 dark:text-neutral-500">
        {filtered ? <SearchX className="h-6 w-6" /> : <Inbox className="h-6 w-6" />}
      </span>
      <p className="text-sm font-semibold text-slate-800 dark:text-neutral-200">
        {filtered ? t('crud.noMatches') : t('crud.noRecordsYet')}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-neutral-500">
        {emptyHint ?? (filtered ? t('crud.noResultsHint') : t('crud.noRecordsYetHint'))}
      </p>
      {emptyAction && (
        <button onClick={emptyAction.onClick} className={`mt-5 ${filtered ? 'btn-ghost' : 'btn-primary'}`}>
          {emptyAction.icon && <emptyAction.icon className="h-4 w-4" />}
          {emptyAction.label}
        </button>
      )}
    </div>
  )

  const errorState = (
    <div className="px-4 py-12 text-center">
      <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
      <button onClick={onRetry} className="btn-ghost mt-3">
        {t('common.retry')}
      </button>
    </div>
  )

  // Phone layout: one card per row. The `actions` column is the row's
  // buttons; it goes to the card footer instead of being labelled.
  const cardColumns = visibleColumns.filter((c) => c.key !== 'actions')
  const actionsColumn = visibleColumns.find((c) => c.key === 'actions')
  const phoneList = (
    <div data-testid="datatable-cards">
      {loading ? (
        <ul className="divide-y divide-slate-200 dark:divide-neutral-800">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="space-y-3 p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </li>
          ))}
        </ul>
      ) : error ? (
        errorState
      ) : sortedRows.length === 0 ? (
        emptyState
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-neutral-800">
          {sortedRows.map((row, i) => {
            const key = getKey(row)
            return (
              <li
                key={key || i}
                className={`p-4 transition-colors ${selected.has(key) ? 'bg-brand-50/50 dark:bg-brand-950/25' : ''}`}
              >
                <div className="flex items-start gap-3">
                  {selectable && (
                    <input
                      type="checkbox"
                      checked={selected.has(key)}
                      onChange={() => toggleRow(row)}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-neutral-600 dark:bg-neutral-700"
                      aria-label={t('crud.selectRow')}
                    />
                  )}
                  <dl className="min-w-0 flex-1 space-y-2">
                    {cardColumns.map((col) => (
                      <div key={col.key} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-start gap-x-3">
                        <dt className="pt-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-500">{col.header}</dt>
                        {/* Cell renderers were written for a wide table row; two of
                            their layout tricks don't survive a narrow card and are
                            neutralised here: absolutely-positioned leading icons
                            (e.g. the Students name cell's avatar) become inline, and
                            the matching `px-14` reserve for them collapses. */}
                        <dd className="min-w-0 text-sm font-medium text-slate-800 dark:text-neutral-200 [&_.absolute]:static [&_.px-14]:px-0">
                          {col.render ? col.render(row) : row[col.key] ?? '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {actionsColumn && (
                  <div className="mt-3 flex justify-end border-t border-slate-100 pt-3 dark:border-neutral-800">
                    {actionsColumn.render ? actionsColumn.render(row) : null}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )

  return (
    <div className="card card-entrance overflow-hidden">
      {/* Toolbar: column visibility + density toggle — compact */}
      {showToolbar && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-neutral-500">
              {tableId && columns.length > 0
                ? `${formatNumber(visibleColumns.length)} / ${formatNumber(columns.length)} ${t('crud.columns')}`
                : ''}
            </span>
            {refreshing && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-neutral-500"
              >
                <Loader2 className="h-3 w-3 animate-spin text-brand-500" />
                {t('crud.refreshing')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {/* Density only affects table rows — meaningless on the phone cards. */}
            {!isPhone && (
            <button
              onClick={toggleDensity}
              className={`flex items-center gap-1.5 rounded-[11px] px-2.5 py-1.5 text-xs font-medium transition ${
                dense
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
              }`}
              aria-pressed={dense}
            >
              <Rows3 className="h-3.5 w-3.5" />
              {dense ? t('crud.compact') : t('crud.comfortable')}
            </button>
            )}
            {tableId && columns.length > 0 && (
              <div className="relative" ref={colsRef}>
                <button
                  onClick={() => setColsOpen((o) => !o)}
              className={`flex items-center gap-1.5 rounded-[11px] px-2.5 py-1.5 text-xs font-medium transition ${
                    colsOpen
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                      : 'text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                  }`}
                  aria-haspopup="menu"
                  aria-expanded={colsOpen}
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  {t('crud.columns')}
                </button>
                {colsOpen && (
                  <div className="dropdown-panel absolute end-0 top-full z-20 mt-1 max-h-72 w-56 overflow-auto rounded-[11px] border border-slate-200 bg-[var(--surface-popover)] p-1.5 shadow-lg dark:border-neutral-700">
                    {columns.map((col) => (
                      <label
                        key={col.key}
                        className="flex cursor-pointer items-center gap-2 rounded-[11px] px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50 dark:text-neutral-300 dark:hover:bg-neutral-700/60"
                      >
                        <input
                          type="checkbox"
                          checked={!hiddenCols.includes(col.key)}
                          onChange={() => toggleColumn(col.key)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-neutral-600 dark:bg-neutral-700"
                        />
                        <span className="truncate">{col.header}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk selection bar */}
      {selectable && selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 bg-brand-50/60 px-4 py-2 dark:border-brand-900 dark:bg-brand-950/30">
          <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
            {t('crud.selectedCount').replace('{count}', formatNumber(selected.size))}
          </span>
          <div className="flex items-center gap-1.5">
            {bulkActions.map((action) => (
              <button
                key={action.key}
                onClick={() => runBulk(action)}
                disabled={bulkBusy}
                className={`inline-flex items-center gap-1.5 rounded-[11px] px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                  action.variant === 'danger'
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-brand-600 text-white hover:bg-brand-700'
                }`}
              >
                {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : action.icon && <action.icon className="h-3.5 w-3.5" />}
                {action.label}
              </button>
            ))}
            <button
              onClick={() => setSelected(new Set())}
              className="inline-flex items-center gap-1 rounded-[11px] px-2 py-1.5 text-xs text-brand-700 transition hover:bg-brand-100/70 dark:text-brand-300 dark:hover:bg-brand-950/40"
              aria-label={t('crud.clearSelection')}
            >
              <X className="h-3.5 w-3.5" />
              {t('crud.clearSelection')}
            </button>
          </div>
        </div>
      )}

      {/* Exactly one of the two layouts is mounted — never both — so row
          controls exist once in the DOM (screen readers, tests, focus order). */}
      {isPhone ? phoneList : (
      <div
        tabIndex={0}
        onKeyDown={(e) => { if (sticky && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); e.currentTarget.scrollBy({ top: e.key === 'ArrowDown' ? 120 : -120, behavior: 'smooth' }) } }}
        className={`overflow-x-auto ${sticky ? 'max-h-[70vh] overflow-y-auto print:max-h-none print:overflow-visible outline-none' : ''}`}
      >
        <table className="w-full min-w-[560px] text-sm" data-testid="datatable-table">
          <thead
            className={
              sticky
                ? 'sticky top-0 z-10 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80 dark:bg-neutral-800/95 print:bg-white'
                : ''
            }
          >
            <tr className="bg-slate-50/80 dark:bg-neutral-800/50">
              {selectable && (
                <th className={`${thClass} w-10 text-center`}>
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={sortedRows.length === 0}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-neutral-600 dark:bg-neutral-700"
                    aria-label={t('crud.selectAll')}
                  />
                </th>
              )}
              {visibleColumns.map((col) => (
                <th
                  key={col.key}
                  className={`${thClass} text-[0.8rem] font-bold uppercase tracking-wider text-slate-700 dark:text-neutral-300 ${col.className ?? ''} ${col.sortable ? 'group cursor-pointer select-none hover:text-brand-600 dark:hover:text-brand-300' : ''}`}
                  onClick={col.sortable ? () => toggleSort(col) : undefined}
                  onKeyDown={col.sortable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSort(col) } } : undefined}
                  tabIndex={col.sortable ? 0 : undefined}
                  aria-sort={col.sortable && sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {/* Sortable headers always show an affordance: a resting ↕ that
                        strengthens on hover, and a coloured ↑/↓ once active. */}
                    {col.sortable &&
                      (sortKey === col.key ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5 shrink-0 text-brand-500" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 shrink-0 text-brand-500" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-brand-500 dark:text-neutral-500" />
                      ))}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonRows columns={visibleColumns} />
            ) : error ? (
              <tr>
                <td colSpan={colSpan}>{errorState}</td>
              </tr>
            ) : sortedRows.length === 0 ? (
              <tr>
                <td colSpan={colSpan}>{emptyState}</td>
              </tr>
            ) : (
              sortedRows.map((row, i) => {
                const key = getKey(row)
                return (
                  <tr
                    key={key || i}
                    className={`border-b border-slate-200 transition-colors last:border-0 hover:bg-slate-50/70 dark:border-neutral-800 dark:hover:bg-neutral-800/40 ${
                      selected.has(key) ? 'bg-brand-50/50 dark:bg-brand-950/25' : ''
                    }`}
                  >
                    {selectable && (
                      <td className={`${tdClass} w-10 align-middle text-center`}>
                        <input
                          type="checkbox"
                          checked={selected.has(key)}
                          onChange={() => toggleRow(row)}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-neutral-600 dark:bg-neutral-700"
                          aria-label={t('crud.selectRow')}
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => (
                      <td key={col.key} className={`${tdClass} align-middle font-medium text-slate-700 dark:text-neutral-300 ${col.className ?? ''}`}>
                        {col.render ? col.render(row) : row[col.key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* Pagination — compact */}
      {!loading && !error && meta && meta.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
          <p className="text-xs text-slate-600 dark:text-neutral-400">
            {t('crud.total')
              .replace('{from}', formatNumber(meta.from))
              .replace('{to}', formatNumber(meta.to))
              .replace('{total}', formatNumber(meta.total))}
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPage?.(meta.current_page - 1)}
              disabled={meta.current_page <= 1}
              className="btn-ghost px-2.5 py-1.5 text-xs"
              aria-label={t('crud.previous')}
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              {t('crud.previous')}
            </button>
            <span className="px-2 text-xs font-semibold text-slate-600 tabular-nums dark:text-neutral-300">
              {formatNumber(meta.current_page)} / {formatNumber(meta.last_page)}
            </span>
            <button
              onClick={() => onPage?.(meta.current_page + 1)}
              disabled={meta.current_page >= meta.last_page}
              className="btn-ghost px-2.5 py-1.5 text-xs"
              aria-label={t('crud.next')}
            >
              {t('crud.next')}
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Read the persisted hidden-column list for a table (or []). */
function readHidden(tableId) {
  if (!tableId) return []
  try {
    const raw = localStorage.getItem(`gpms:table-cols:${tableId}`)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function writeHidden(tableId, keys) {
  if (!tableId) return
  try {
    localStorage.setItem(`gpms:table-cols:${tableId}`, JSON.stringify(keys))
  } catch {
    /* storage unavailable (private mode) — menu still works for this tab */
  }
}

/** Read the persisted table density preference. */
function readDensity() {
  try {
    return localStorage.getItem('gpms:table-density') === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

function writeDensity(density) {
  try {
    localStorage.setItem('gpms:table-density', density)
  } catch {
    /* storage unavailable — preference stays in memory */
  }
}

export function LoadingState() {
  return (
    <div className="card flex items-center justify-center gap-3 py-16 text-slate-600 dark:text-neutral-400">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
      Loading…
    </div>
  )
}
