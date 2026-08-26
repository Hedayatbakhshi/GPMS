import { useEffect, useState } from 'react'
import { Award, Download, GraduationCap, Inbox, Printer, Search, UserRound } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useLanguage } from '../context/LanguageContext'
import DataTable from '../components/DataTable'
import { PageHeader, WorkflowStatusBadge } from '../components/ui'
import { degreeLabel } from '../utils/degrees'

const ACADEMIC_STATUSES = [
  ['active', 'fields.active'],
  ['graduated', 'fields.graduated'],
  ['suspended', 'fields.suspended'],
  ['withdrawn', 'fields.withdrawn'],
]
const DEFENSE_STATUSES = [
  ['pending', 'fields.statusPending'],
  ['completed', 'fields.statusCompleted'],
]
const APPROVAL_STATUSES = [
  ['pending', 'fields.statusPending'],
  ['approved', 'fields.statusApproved'],
  ['rejected', 'fields.statusRejected'],
]

const ACADEMIC_META = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
  graduated: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  suspended: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
  withdrawn: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400',
}
const ACADEMIC_KEY = {
  active: 'fields.active',
  graduated: 'fields.graduated',
  suspended: 'fields.suspended',
  withdrawn: 'fields.withdrawn',
}

function AcademicStatusBadge({ status }) {
  const { t } = useLanguage()
  return (
    <span className={`badge ${ACADEMIC_META[status] ?? 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
      {t(ACADEMIC_KEY[status] ?? status)}
    </span>
  )
}

/** Student identity cell — rows come from either program-based or workflow tables. */
function StudentCell({ row }) {
  const s = row.student ?? row.student_program?.student
  return (
    <div className="flex items-center justify-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
        <UserRound className="h-4.5 w-4.5" />
      </span>
      <div>
        <p className="font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
        <p className="text-xs text-slate-400 dark:text-neutral-500">{s?.registration_number}</p>
      </div>
    </div>
  )
}

/** Organization chain (department · faculty · university) from either row shape. */
function orgLine(row) {
  const d = row.department ?? row.student_program?.department
  if (!d) return '—'
  const parts = [d.department_name]
  if (d.faculty?.faculty_name) parts.push(d.faculty.faculty_name)
  if (d.faculty?.university?.university_name) parts.push(d.faculty.university.university_name)
  return parts.join(' · ')
}

function degreeName(row, t) {
  return degreeLabel(row.degree ?? row.student_program?.degree, t)
}

function supervisorName(row) {
  return row.supervisor_teacher?.name ?? row.student_program?.supervisor_teacher?.name ?? '—'
}

function shortDate(value) {
  return value ? String(value).slice(0, 10) : '—'
}

function FilterSelect({ label, value, onChange, options, allLabel }) {
  return (
    <select className="input w-auto py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{allLabel}</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  )
}

/**
 * A report table: paginated list + optional search + filter controls.
 * filterDefs: [{ key, label, type: 'select'|'year', options: [[value,label],...] }]
 */
/**
 * A report table: paginated list + optional search + filter controls +
 * CSV / PDF export. Each tab on the Reports page renders its own
 * ReportTable with a different `basePath` and column configuration.
 */
function ReportTable({ basePath, searchable = true, perPage = 20, columns, filterDefs = [], titleKey }) {
  const { t } = useLanguage()
  const crud = useCrud(basePath, { searchable, perPage })
  const [exporting, setExporting] = useState(false)

  /** Fetch ALL rows matching the current filters (exports ignore pagination). */
  async function fetchAllRows() {
    const params = new URLSearchParams()
    params.set('per_page', '100000')
    if (searchable && crud.search) params.set('search', crud.search)
    Object.entries(crud.filters).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) params.set(key, String(value))
    })
    const res = await api(`${basePath}?${params.toString()}`)
    return res.data?.data ?? []
  }

  /** Export the current report as a CSV file (UTF-8 + BOM so Excel and
      Persian/Dari/Pashto text render correctly). */
  async function exportCsv() {
    setExporting(true)
    try {
      const all = await fetchAllRows()
      if (all.length === 0) return
      // RFC 4180 CSV escaping: wrap in double-quotes if the value contains
      // a comma, newline, or existing double-quote (doubled to escape).
      const escape = (v) => {
        const s = v === null || v === undefined ? '' : String(v)
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const header = columns.map((c) => escape(c.header))
      const lines = [header.join(',')]
      for (const row of all) {
        lines.push(columns.map((c) => escape(c.exportValue ? c.exportValue(row) : '')).join(','))
      }
      // BOM (\uFEFF) prefix ensures Excel opens the file as UTF-8, so
      // Dari/Pashto characters render correctly instead of showing garbled text.
      // Without the BOM, Excel defaults to the system locale encoding.
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${basePath.replace(/\//g, '_')}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  /** Open a print-friendly view of the current report (browser "Save as PDF"). */
  async function exportPdf() {
    setExporting(true)
    try {
      const all = await fetchAllRows()
      const w = window.open('', '_blank', 'width=980,height=760')
      if (!w) return
      const title = t(titleKey ?? 'pages.reports.title')
      const dir = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'
      const rows = all
        .map(
          (row) =>
            `<tr>${columns.map((c) => `<td>${escapeHtml(c.exportValue ? c.exportValue(row) : '')}</td>`).join('')}</tr>`,
        )
        .join('')
      const head = columns.map((c) => `<th>${escapeHtml(c.header)}</th>`).join('')
      w.document.write(`<!doctype html><html dir="${dir}"><head><meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Tahoma, 'Noto Naskh Arabic', sans-serif; margin: 32px; color: #0f172a; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { color: #64748b; font-size: 12px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #f1f5f9; text-align: start; padding: 8px 10px; border-bottom: 2px solid #cbd5e1; }
  td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  @media print { body { margin: 12mm; } }
</style></head><body>
<h1>${escapeHtml(title)}</h1>
<p class="sub">GPMS · ${new Date().toLocaleString()} · ${all.length} ${escapeHtml(t('crud.records'))}</p>
<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
</body></html>`)
      w.document.close()
      w.focus()
      setTimeout(() => w.print(), 350)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {searchable && (
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={crud.search}
              onChange={(e) => crud.setSearch(e.target.value)}
              placeholder={t('crud.search')}
              className="input ps-9 py-2 text-sm sm:w-48"
              aria-label={t('crud.search')}
            />
          </div>
        )}
        {filterDefs.map((fd) =>
          fd.type === 'year' ? (
            <input
              key={fd.key}
              type="number"
              min={2000}
              max={2100}
              placeholder={fd.label}
              value={crud.filters[fd.key] ?? ''}
              onChange={(e) => crud.setFilter(fd.key, e.target.value)}
              className="input w-32 py-2 text-sm"
              aria-label={fd.label}
            />
          ) : (
            <FilterSelect
              key={fd.key}
              label={fd.label}
              value={crud.filters[fd.key] ?? ''}
              onChange={(v) => crud.setFilter(fd.key, v)}
              options={fd.options}
              allLabel={fd.label}
            />
          ),
        )}

        <div className="ms-auto flex items-center gap-2">
          <button onClick={exportCsv} disabled={exporting} className="btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium">
            <Download className="h-3.5 w-3.5" />
            {t('crud.exportCsv')}
          </button>
          <button onClick={exportPdf} disabled={exporting} className="btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs font-medium">
            <Printer className="h-3.5 w-3.5" />
            {t('crud.exportPdf')}
          </button>
        </div>
      </div>
      <DataTable
        sticky
        tableId={`report-${basePath.replace(/\//g, '-')}`}
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        onSort={crud.setSort}
      />
    </div>
  )
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const TABS = [
  { id: 'students', label: 'pages.reports.tabStudents', icon: UserRound },
  { id: 'graduates', label: 'pages.reports.tabGraduates', icon: GraduationCap },
  { id: 'defense', label: 'pages.reports.tabDefense', icon: Award },
  { id: 'documents', label: 'pages.reports.tabDocuments', icon: Inbox },
]

export default function Reports() {
  const { t, formatDate } = useLanguage()
  const [tab, setTab] = useState('students')
  const [ref, setRef] = useState({ universities: [], faculties: [], departments: [], degrees: [], supervisors: [] })

  useEffect(() => {
    Promise.all([
      api('/universities?per_page=500').then((r) => r.data.data ?? []).catch(() => []),
      api('/faculties?per_page=500').then((r) => r.data.data ?? []).catch(() => []),
      api('/departments?per_page=500').then((r) => r.data.data ?? []).catch(() => []),
      api('/degrees?per_page=500').then((r) => r.data.data ?? []).catch(() => []),
      api('/supervisor-teachers?per_page=500').then((r) => r.data.data ?? []).catch(() => []),
    ]).then(([universities, faculties, departments, degrees, supervisors]) =>
      setRef({ universities, faculties, departments, degrees, supervisors }),
    )
  }, [])

  // Order matters: students/graduates support all filters (university,
  // faculty, department, degree, supervisor). Defense/documents use only
  // department/degree/supervisor (slice(2)) because their backend endpoints
  // scope through the studentProgram relationship, not directly on the
  // workflow table, so university/faculty filters aren't applicable.
  const orgFilterDefs = [
    { key: 'university_id', label: t('fields.university'), type: 'select', options: ref.universities.map((u) => [String(u.university_id), u.university_name]) },
    { key: 'faculty_id', label: t('fields.faculty'), type: 'select', options: ref.faculties.map((f) => [String(f.faculty_id), f.faculty_name]) },
    { key: 'department_id', label: t('fields.department'), type: 'select', options: ref.departments.map((d) => [String(d.department_id), d.department_name]) },
    { key: 'degree_id', label: t('fields.degree'), type: 'select', options: ref.degrees.map((d) => [String(d.degree_id), degreeLabel(d, t)]) },
    { key: 'supervisor_teacher_id', label: t('fields.supervisorTeacher'), type: 'select', options: ref.supervisors.map((s) => [String(s.supervisor_teacher_id), s.name]) },
  ]

  const studentsColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} />, sortable: true, sortValue: (row) => row.student?.name ?? '', exportValue: (row) => `${row.student?.name ?? ''} ${row.student?.registration_number ?? ''}` },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-neutral-400">{orgLine(row)}</span>, sortable: true, sortValue: orgLine, exportValue: orgLine },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{degreeName(row, t)}</span>, sortable: true, sortValue: (row) => degreeName(row, t), exportValue: (row) => degreeName(row, t) },
    { key: 'supervisor', header: t('fields.supervisorTeacher'), render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{supervisorName(row)}</span>, sortable: true, sortValue: supervisorName, exportValue: supervisorName },
    { key: 'status', header: t('fields.status'), render: (row) => <AcademicStatusBadge status={row.academic_status} />, sortable: true, sortValue: (row) => row.academic_status ?? '', exportValue: (row) => t(ACADEMIC_KEY[row.academic_status] ?? row.academic_status ?? '') },
    { key: 'year', header: t('fields.graduationYear'), render: (row) => <span className="text-sm tabular-nums text-slate-600 dark:text-neutral-300">{row.graduation_year ?? '—'}</span>, sortable: true, sortValue: (row) => row.graduation_year ?? '', exportValue: (row) => row.graduation_year ?? '' },
  ]

  const graduatesColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} />, sortable: true, sortValue: (row) => row.student?.name ?? '', exportValue: (row) => `${row.student?.name ?? ''} ${row.student?.registration_number ?? ''}` },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-neutral-400">{orgLine(row)}</span>, sortable: true, sortValue: orgLine, exportValue: orgLine },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{degreeName(row, t)}</span>, sortable: true, sortValue: (row) => degreeName(row, t), exportValue: (row) => degreeName(row, t) },
    { key: 'supervisor', header: t('fields.supervisorTeacher'), render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{supervisorName(row)}</span>, sortable: true, sortValue: supervisorName, exportValue: supervisorName },
    { key: 'year', header: t('fields.graduationYear'), render: (row) => <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{row.graduation_year ?? '—'}</span>, sortable: true, sortValue: (row) => row.graduation_year ?? '', exportValue: (row) => row.graduation_year ?? '' },
  ]

  const defenseColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} />, sortable: true, sortValue: (row) => row.student_program?.student?.name ?? '', exportValue: (row) => `${row.student_program?.student?.name ?? ''} ${row.student_program?.student?.registration_number ?? ''}` },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-neutral-400">{orgLine(row)}</span>, exportValue: orgLine },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{degreeName(row, t)}</span>, exportValue: (row) => degreeName(row, t) },
    { key: 'location', header: t('fields.location'), render: (row) => <span className="text-sm text-slate-500 dark:text-neutral-400">{row.location?.location_name ?? '—'}</span>, sortable: true, sortValue: (row) => row.location?.location_name ?? '', exportValue: (row) => row.location?.location_name ?? '' },
    { key: 'total', header: t('fields.totalScore'), render: (row) => <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-neutral-200">{row.total_score ?? '—'}</span>, sortable: true, sortValue: (row) => row.total_score ?? '', exportValue: (row) => row.total_score ?? '' },
    { key: 'status', header: t('fields.status'), render: (row) => <WorkflowStatusBadge status={row.status} />, sortable: true, sortValue: (row) => row.status ?? '', exportValue: (row) => row.status ?? '' },
    { key: 'date', header: t('fields.defenseDate'), render: (row) => <span className="text-xs text-slate-500 dark:text-neutral-400">{formatDate(row.defense_date)}</span>, sortable: true, sortValue: (row) => row.defense_date ?? '', exportValue: (row) => shortDate(row.defense_date) },
  ]

  const documentsColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} />, sortable: true, sortValue: (row) => row.student_program?.student?.name ?? '', exportValue: (row) => `${row.student_program?.student?.name ?? ''} ${row.student_program?.student?.registration_number ?? ''}` },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-neutral-400">{orgLine(row)}</span>, exportValue: orgLine },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{degreeName(row, t)}</span>, exportValue: (row) => degreeName(row, t) },
    { key: 'teacher', header: t('fields.supervisorTeacher'), render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.teacher?.name ?? '—'}</span>, exportValue: (row) => row.teacher?.name ?? '' },
    { key: 'received', header: t('fields.receivedDate'), render: (row) => <span className="text-xs text-slate-500 dark:text-neutral-400">{formatDate(row.received_date)}</span>, sortable: true, sortValue: (row) => row.received_date ?? '', exportValue: (row) => shortDate(row.received_date) },
    {
      key: 'approvals',
      header: t('fields.approvalStatus'),
      render: (row) => {
        const approvals = row.approvals ?? []
        if (approvals.length === 0) return <span className="text-xs text-slate-400 dark:text-neutral-500">—</span>
        return (
          <div className="flex flex-wrap gap-1">
            {approvals.map((a) => (
              <WorkflowStatusBadge key={a.approval_id ?? a.document_approval_id} status={a.status} />
            ))}
          </div>
        )
      },
      exportValue: (row) => (row.approvals ?? []).map((a) => a.status).join(', '),
    },
  ]

  return (
    <div>
      <PageHeader title={t('pages.reports.title')} subtitle={t('pages.reports.subtitle')} />

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-1 dark:border-neutral-800 dark:bg-neutral-900">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === id
                ? 'bg-white text-brand-700 shadow-sm dark:bg-neutral-800 dark:text-brand-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="h-4 w-4" />
            {t(label)}
          </button>
        ))}
      </div>

      {tab === 'students' && (
        <ReportTable
          basePath="/reports/students"
          columns={studentsColumns}
          titleKey="pages.reports.tabStudents"
          filterDefs={[
            { key: 'academic_status', label: t('fields.status'), type: 'select', options: ACADEMIC_STATUSES.map(([v, l]) => [v, t(l)]) },
            ...orgFilterDefs,
          ]}
        />
      )}

      {tab === 'graduates' && (
        <ReportTable basePath="/reports/graduates" columns={graduatesColumns} titleKey="pages.reports.tabGraduates" filterDefs={orgFilterDefs} />
      )}

      {tab === 'defense' && (
        <ReportTable
          basePath="/reports/defense"
          searchable={false}
          columns={defenseColumns}
          titleKey="pages.reports.tabDefense"
          filterDefs={[
            { key: 'status', label: t('fields.status'), type: 'select', options: DEFENSE_STATUSES.map(([v, l]) => [v, t(l)]) },
            { key: 'academic_year', label: t('fields.academicYear'), type: 'year' },
            ...orgFilterDefs.slice(2),
          ]}
        />
      )}

      {tab === 'documents' && (
        <ReportTable
          basePath="/reports/documents"
          searchable={false}
          columns={documentsColumns}
          titleKey="pages.reports.tabDocuments"
          filterDefs={[
            { key: 'approval_status', label: t('fields.approvalStatus'), type: 'select', options: APPROVAL_STATUSES.map(([v, l]) => [v, t(l)]) },
            ...orgFilterDefs.slice(2),
          ]}
        />
      )}
    </div>
  )
}
