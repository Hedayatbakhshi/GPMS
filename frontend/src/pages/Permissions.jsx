import { Lock, Search } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useLanguage } from '../context/LanguageContext'
import DataTable from '../components/DataTable'
import { PageHeader } from '../components/ui'

export default function Permissions() {
  const { t, tPerm, tPermDesc } = useLanguage()
  const crud = useCrud('/permissions', { perPage: 100 })

  const columns = [
    {
      key: 'permission',
      header: t('fields.permissionName'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <Lock className="h-4.5 w-4.5" />
          </span>
          <p className="font-semibold text-slate-900 dark:text-white">{tPerm(row.permission_name)}</p>
        </div>
      ),
    },
    {
      key: 'description',
      header: t('fields.description'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-400">{row.description ? tPermDesc(row.permission_name) : '—'}</span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.permissions.title')}
        subtitle={t('pages.permissions.subtitle')}
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={crud.search}
              onChange={(e) => crud.setSearch(e.target.value)}
              placeholder={t('crud.search')}
              className="input ps-9 py-2 text-sm sm:w-56"
              aria-label={t('crud.search')}
            />
          </div>
        }
      />

      <DataTable
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
      />
    </div>
  )
}
