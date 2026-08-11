import { ChevronLeft, ChevronRight, Inbox, Loader2 } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

function SkeletonRows({ columns }) {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i} className="animate-pulse border-b border-slate-100 dark:border-slate-800">
          {columns.map((col, j) => (
            <td key={j} className="px-4 py-3.5">
              <div className={`h-4 rounded ${j === 0 ? 'w-3/4 bg-slate-200 dark:bg-slate-700' : 'w-1/2 bg-slate-100 dark:bg-slate-800'}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

/**
 * Generic table for CRUD lists.
 * columns: [{ key, header, render(row), className }]
 * meta: pagination metadata from the backend envelope ({current_page,last_page,total,from,to}).
 */
export default function DataTable({ columns, rows, meta, loading, error, onRetry, onPage, emptyHint }) {
  const { t } = useLanguage()

  return (
    <div className="card card-entrance overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-start text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-start dark:border-slate-800 dark:bg-slate-800/50">
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${col.className ?? ''}`}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonRows columns={columns} />
            ) : error ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
                  <button onClick={onRetry} className="btn-ghost mt-3">
                    {t('common.retry')}
                  </button>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-14 text-center">
                  <Inbox className="mx-auto mb-3 h-10 w-10 text-slate-300 dark:text-slate-700" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('crud.noResults')}</p>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{emptyHint ?? t('crud.noResultsHint')}</p>
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr
                  key={row.id ?? i}
                  className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                >
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3.5 align-middle text-slate-700 dark:text-slate-300 ${col.className ?? ''}`}>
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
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
            <span className="px-2 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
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

export function LoadingState() {
  return (
    <div className="card flex items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
      Loading…
    </div>
  )
}
