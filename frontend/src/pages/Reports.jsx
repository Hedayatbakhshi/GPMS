import { useEffect, useState } from 'react'
import { Award, GraduationCap, Inbox, Search, UserRound } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useLanguage } from '../context/LanguageContext'
import DataTable from '../components/DataTable'
import { PageHeader, WorkflowStatusBadge } from '../components/ui'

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
const GRADES = ['A', 'B', 'C', 'D', 'F']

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
    <span className={`badge ${ACADEMIC_META[status] ?? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
      {t(ACADEMIC_KEY[status] ?? status)}
    </span>
  )
}

const GRADE_META = {
  A: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
  B: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  C: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
  D: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
}

function GradeBadge({ grade }) {
  return <span className={`badge ${GRADE_META[grade] ?? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'}`}>{grade}</span>
}

/** Student identity cell — rows come from either program-based or workflow tables. */
function StudentCell({ row }) {
  const s = row.student ?? row.student_program?.student
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
        <UserRound className="h-4.5 w-4.5" />
      </span>
      <div>
        <p className="font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
        <p className="text-xs text-slate-400 dark:text-slate-500">{s?.registration_number}</p>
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

function degreeName(row) {
  return row.degree?.degree_name ?? row.student_program?.degree?.degree_name ?? '—'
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
function ReportTable({ basePath, searchable = true, perPage = 20, columns, filterDefs = [] }) {
  const { t } = useLanguage()
  const crud = useCrud(basePath, { searchable, perPage })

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
      </div>
      <DataTable
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
      />
    </div>
  )
}

const TABS = [
  { id: 'students', label: 'pages.reports.tabStudents', icon: UserRound },
  { id: 'graduates', label: 'pages.reports.tabGraduates', icon: GraduationCap },
  { id: 'defense', label: 'pages.reports.tabDefense', icon: Award },
  { id: 'documents', label: 'pages.reports.tabDocuments', icon: Inbox },
]

export default function Reports() {
  const { t } = useLanguage()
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

  // Order matters: students/graduates support all of these; defense/documents
  // use only department/degree/supervisor (slice(2)) since their endpoints
  // have no university/faculty filters.
  const orgFilterDefs = [
    { key: 'university_id', label: t('fields.university'), type: 'select', options: ref.universities.map((u) => [String(u.university_id), u.university_name]) },
    { key: 'faculty_id', label: t('fields.faculty'), type: 'select', options: ref.faculties.map((f) => [String(f.faculty_id), f.faculty_name]) },
    { key: 'department_id', label: t('fields.department'), type: 'select', options: ref.departments.map((d) => [String(d.department_id), d.department_name]) },
    { key: 'degree_id', label: t('fields.degree'), type: 'select', options: ref.degrees.map((d) => [String(d.degree_id), d.degree_name]) },
    { key: 'supervisor_teacher_id', label: t('fields.supervisorTeacher'), type: 'select', options: ref.supervisors.map((s) => [String(s.supervisor_teacher_id), s.name]) },
  ]

  const studentsColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} /> },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-slate-400">{orgLine(row)}</span> },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{degreeName(row)}</span> },
    { key: 'supervisor', header: t('fields.supervisorTeacher'), render: (row) => <span className="text-sm text-slate-600 dark:text-slate-300">{supervisorName(row)}</span> },
    { key: 'status', header: t('fields.status'), render: (row) => <AcademicStatusBadge status={row.academic_status} /> },
    { key: 'year', header: t('fields.graduationYear'), render: (row) => <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{row.graduation_year ?? '—'}</span> },
  ]

  const graduatesColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} /> },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-slate-400">{orgLine(row)}</span> },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{degreeName(row)}</span> },
    { key: 'supervisor', header: t('fields.supervisorTeacher'), render: (row) => <span className="text-sm text-slate-600 dark:text-slate-300">{supervisorName(row)}</span> },
    { key: 'year', header: t('fields.graduationYear'), render: (row) => <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{row.graduation_year ?? '—'}</span> },
  ]

  const defenseColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} /> },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-slate-400">{orgLine(row)}</span> },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{degreeName(row)}</span> },
    { key: 'location', header: t('fields.location'), render: (row) => <span className="text-sm text-slate-500 dark:text-slate-400">{row.location?.location_name ?? '—'}</span> },
    { key: 'total', header: t('fields.totalScore'), render: (row) => <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">{row.total_score ?? '—'}</span> },
    { key: 'grade', header: t('fields.finalGrade'), render: (row) => (row.final_grade ? <GradeBadge grade={row.final_grade} /> : '—') },
    { key: 'status', header: t('fields.status'), render: (row) => <WorkflowStatusBadge status={row.status} /> },
    { key: 'date', header: t('fields.defenseDate'), render: (row) => <span className="text-xs text-slate-500 dark:text-slate-400">{shortDate(row.defense_date)}</span> },
  ]

  const documentsColumns = [
    { key: 'student', header: t('fields.student'), render: (row) => <StudentCell row={row} /> },
    { key: 'org', header: t('fields.department'), render: (row) => <span className="text-xs text-slate-500 dark:text-slate-400">{orgLine(row)}</span> },
    { key: 'degree', header: t('fields.degree'), render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{degreeName(row)}</span> },
    { key: 'teacher', header: t('fields.supervisorTeacher'), render: (row) => <span className="text-sm text-slate-600 dark:text-slate-300">{row.teacher?.name ?? '—'}</span> },
    { key: 'received', header: t('fields.receivedDate'), render: (row) => <span className="text-xs text-slate-500 dark:text-slate-400">{shortDate(row.received_date)}</span> },
    {
      key: 'approvals',
      header: t('fields.approvalStatus'),
      render: (row) => {
        const approvals = row.approvals ?? []
        if (approvals.length === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
        return (
          <div className="flex flex-wrap gap-1">
            {approvals.map((a) => (
              <WorkflowStatusBadge key={a.approval_id ?? a.document_approval_id} status={a.status} />
            ))}
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <PageHeader title={t('pages.reports.title')} subtitle={t('pages.reports.subtitle')} />

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              tab === id
                ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
          filterDefs={[
            { key: 'academic_status', label: t('fields.status'), type: 'select', options: ACADEMIC_STATUSES.map(([v, l]) => [v, t(l)]) },
            ...orgFilterDefs,
          ]}
        />
      )}

      {tab === 'graduates' && <ReportTable basePath="/reports/graduates" columns={graduatesColumns} filterDefs={orgFilterDefs} />}

      {tab === 'defense' && (
        <ReportTable
          basePath="/reports/defense"
          searchable={false}
          columns={defenseColumns}
          filterDefs={[
            { key: 'status', label: t('fields.status'), type: 'select', options: DEFENSE_STATUSES.map(([v, l]) => [v, t(l)]) },
            { key: 'final_grade', label: t('fields.finalGrade'), type: 'select', options: GRADES.map((g) => [g, g]) },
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
          filterDefs={[
            { key: 'approval_status', label: t('fields.approvalStatus'), type: 'select', options: APPROVAL_STATUSES.map(([v, l]) => [v, t(l)]) },
            ...orgFilterDefs.slice(2),
          ]}
        />
      )}
    </div>
  )
}
