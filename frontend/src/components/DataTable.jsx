import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Inbox, Loader2 } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import SkeletonRows from './SkeletonRows'

/**
 * Generic table for CRUD lists.
 * columns: [{ key, header, render(row), className, sortable, sortValue(row) }]
 *   - `sortable: true` adds a clickable sort toggle (client-side, on the
 *     loaded rows — the current page).
 *   - `sortValue(row)` overrides the value used for sorting (defaults to the
 *     rendered text or row[key]).
 * meta: pagination metadata from the backend envelope.
 * sticky: keeps the header visible while scrolling a tall table.
 * tableId: enables the column-visibility menu and persists choices to
 *   localStorage under `gpms:table-cols:<tableId>`.
 */
export default function DataTable({
  columns,
  rows,
  meta,
  loading,
  error,
  onRetry,
  onPage,
  emptyHint,
  sticky = false,
  tableId,
  onSort,
}) {
  const { t } = useLanguage()
  const [sortKey, setSortKey] = useState(null)
  const [sortDir, setSortDir] = useState('asc')
  const [hiddenCols, setHiddenCols] = useState(() => readHidden(tableId))
  const [colsOpen, setColsOpen] = useState(false)
  const colsRef = useRef(null)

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

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.includes(c.key)),
    [columns, hiddenCols],
  )

  // Client-side sort is only used when no server-side `onSort` is provided
  // (server-sorted tables get their rows back already ordered).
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

  function toggleSort(col) {
    if (!col.sortable) return
    const nextDir = sortKey === col.key && sortDir === 'asc' ? 'desc' : 'asc'
    setSortKey(col.key)
    setSortDir(nextDir)
    // Server-side tables re-query with sort params; client-side tables
    // re-sort the loaded rows locally.
    if (onSort) onSort(col.key, nextDir)
  }

  function toggleColumn(key) {
    setHiddenCols((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      writeHidden(tableId, next)
      return next
    })
  }

  return (
    <div className="card card-entrance overflow-hidden">
      {/* Column-visibility toolbar */}
      {tableId && columns.length > 0 && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2 dark:border-neutral-800">
          <span className="text-xs text-slate-400 dark:text-neutral-500">
            {visibleColumns.length} / {columns.length} {t('crud.columns')}
          </span>
          <div className="relative" ref={colsRef}>
            <button
              onClick={() => setColsOpen((o) => !o)}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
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
              <div
                className="absolute end-0 top-full z-20 mt-1 max-h-72 w-56 overflow-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
              >
                {columns.map((col) => (
                  <label
                    key={col.key}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50 dark:text-neutral-300 dark:hover:bg-neutral-700/60"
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
        </div>
      )}

      <div className={`overflow-x-auto ${sticky ? 'max-h-[70vh] overflow-y-auto' : ''}`}>
        <table className="w-full min-w-[560px] text-start text-sm">
          <thead
            className={
              sticky
                ? 'sticky top-0 z-10 bg-slate-50/95 shadow-[0_1px_0_0] shadow-slate-200 backdrop-blur dark:bg-neutral-900/95 dark:shadow-neutral-800'
                : ''
            }
          >
            <tr className="border-b border-slate-200 bg-slate-50 text-start dark:border-neutral-800 dark:bg-neutral-800/50">
              {visibleColumns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400 ${col.className ?? ''} ${col.sortable ? 'cursor-pointer select-none hover:text-brand-600 dark:hover:text-brand-300' : ''}`}
                  onClick={col.sortable ? () => toggleSort(col) : undefined}
                  aria-sort={col.sortable && sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {col.sortable &&
                      (sortKey === col.key ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-brand-500" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-brand-500" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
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
                <td colSpan={visibleColumns.length} className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
                  <button onClick={onRetry} className="btn-ghost mt-3">
                    {t('common.retry')}
                  </button>
                </td>
              </tr>
            ) : sortedRows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="px-4 py-14 text-center">
                  <Inbox className="mx-auto mb-3 h-10 w-10 text-slate-300 dark:text-neutral-700" />
                  <p className="text-sm font-medium text-slate-500 dark:text-neutral-400">{t('crud.noResults')}</p>
                  <p className="mt-1 text-xs text-slate-400 dark:text-neutral-500">{emptyHint ?? t('crud.noResultsHint')}</p>
                </td>
              </tr>
            ) : (
              sortedRows.map((row, i) => (
                <tr
                  key={row.id ?? i}
                  className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/70 dark:border-neutral-800 dark:hover:bg-neutral-800/40"
                >
                  {visibleColumns.map((col) => (
                    <td key={col.key} className={`px-4 py-3.5 align-middle text-slate-700 dark:text-neutral-300 ${col.className ?? ''}`}>
                      {col.render ? col.render(row) : row[col.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!loading && !error && meta.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-neutral-800">
          <p className="text-xs text-slate-500 dark:text-neutral-400">
            {t('crud.total').replace('{from}', String(meta.from)).replace('{to}', String(meta.to)).replace('{total}', String(meta.total))}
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
            <span className="px-2 text-xs font-semibold text-slate-600 dark:text-neutral-300 tabular-nums">
              {meta.current_page} / {meta.last_page}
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

export function LoadingState() {
  return (
    <div className="card flex items-center justify-center gap-3 py-16 text-slate-500 dark:text-neutral-400">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
      Loading…
    </div>
  )
}
