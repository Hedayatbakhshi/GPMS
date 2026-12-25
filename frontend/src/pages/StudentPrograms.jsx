import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardList, Pencil, Plus, Search, Trash2, Circle, Pause, GraduationCap, LogOut } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import YearField from '../components/YearField'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { degreeLabel } from '../utils/degrees'
import { toWesternDigits } from '../utils/validation'
import { translateError } from '../utils/translateError'
import { formatSupervisorName } from '../utils/formatters'
import { useOptions } from '../hooks/useOptions'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

const SEMESTER_ORDINAL_KEYS = {
  1: 'fields.firstSemester',
  2: 'fields.secondSemester',
  3: 'fields.thirdSemester',
  4: 'fields.fourthSemester',
}

const STATUS_COLORS = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
  graduated: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400',
  suspended: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
  withdrawn: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400',
}
const DOT_COLORS = { active: 'bg-emerald-500', graduated: 'bg-sky-500', suspended: 'bg-amber-500', withdrawn: 'bg-rose-500' }
const STATUS_TEXT_KEYS = {
  active: 'fields.active',
  graduated: 'fields.graduated',
  suspended: 'fields.suspended',
  withdrawn: 'fields.withdrawn',
}

export function AcademicStatusBadge({ status }) {
  const { t } = useLanguage()
  const iconMap = {
    active: <Circle className="h-3 w-3 fill-emerald-500 text-emerald-500" />,
    suspended: <Pause className="h-3 w-3 text-amber-500" />,
    graduated: <GraduationCap className="h-3 w-3 text-sky-500" />,
    withdrawn: <LogOut className="h-3 w-3 text-rose-500" />,
  }
  return (
    <span className={`badge ${STATUS_COLORS[status] ?? 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'}`}>
      {iconMap[status] ?? <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />}
      {t(STATUS_TEXT_KEYS[status] ?? status)}
    </span>
  )
}

const EMPTY = {
  student_id: '',
  registration_number: '',
  concours_id: '',
  phd_concours_id: '',
  department_id: '',
  degree_id: '',
  educational_plan_id: '',
  class_id: '',
  semester_id: '',
  academic_status: 'active',
  start_date: '',
  enrollment_date: '',
  graduation_year: '',
  section: '',
}

/**
 * Registration number autocomplete: type in the same field and matching
 * existing numbers drop down underneath. Picking a row selects that
 * student (student_id + number); typing a new unique value keeps the
 * current student and will update their number on save. A value matching
 * another student shows a duplicate hint.
 */
function ExistingNumbers({ students, value, currentStudentId, onInput, onSelect, t }) {
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const wrapRef = useRef(null)

  const numbers = useMemo(() => (
    (students ?? [])
      .filter((s) => s.registration_number)
      .map((s) => ({ id: s.student_id, number: s.registration_number, name: s.name }))
      .sort((a, b) => String(a.number).localeCompare(String(b.number)))
  ), [students])

  const norm = (v) => String(v ?? '').trim().toLowerCase()
  const query = norm(value)
  const filtered = query
    ? numbers.filter((n) => norm(n.number).includes(query) || norm(n.name).includes(query))
    : numbers
  const shown = filtered.slice(0, 8)

  const duplicate = query && numbers.some(
    (n) => norm(n.number) === query && String(n.id) !== String(currentStudentId ?? ''),
  )

  useEffect(() => { setHi(0) }, [query])

  useEffect(() => {
    if (!open) return
    function onDoc(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDoc)
    return () => document.removeEventListener('pointerdown', onDoc)
  }, [open])

  function pick(n) {
    if (n) onSelect(n)
    setOpen(false)
  }

  return (
    <div ref={wrapRef} className="relative">
      <input
        className="input"
        dir="ltr"
        value={value}
        onChange={(e) => { onInput(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); return }
          if (!open || shown.length === 0) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => (h + 1) % shown.length) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => (h - 1 + shown.length) % shown.length) }
          else if (e.key === 'Enter' && open && shown[hi]) { e.preventDefault(); pick(shown[hi]) }
        }}
        required
        role="combobox"
        aria-expanded={open}
        aria-controls="reg-numbers-listbox"
        aria-activedescendant={open && shown[hi] ? `reg-num-${shown[hi].id}` : undefined}
        aria-describedby={duplicate ? 'reg-duplicate-hint' : undefined}
        autoComplete="off"
      />
      {duplicate && (
        <p id="reg-duplicate-hint" className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
          {t('pages.studentPrograms.duplicateNumber')}
        </p>
      )}
      {open && shown.length > 0 && (
        <div
          id="reg-numbers-listbox"
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-neutral-900"
        >
          <div className="max-h-60 overflow-auto p-1">
            {shown.map((n, i) => (
              <button
                key={n.id}
                id={`reg-num-${n.id}`}
                type="button"
                role="option"
                aria-selected={i === hi}
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(n)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start transition ${i === hi ? 'bg-slate-100 dark:bg-white/10' : ''} hover:bg-slate-100 dark:hover:bg-white/10`}
                title={t('pages.studentPrograms.clickToUse')}
              >
                <span dir="ltr" className="text-[13px] font-semibold tabular-nums text-slate-800 dark:text-neutral-100">
                  {n.number}
                </span>
                <span className="truncate text-xs text-slate-500 dark:text-neutral-400">{n.name}</span>
              </button>
            ))}
          </div>
          <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400 dark:border-white/10 dark:text-neutral-500">
            {t('pages.studentPrograms.existingNumbers')} · {numbers.length}
          </p>
        </div>
      )}
    </div>
  )
}

export default function StudentPrograms() {  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/student-programs')
  const { env: departmentsEnv } = useOptions('/departments?per_page=500')
  const { env: degreesEnv } = useOptions('/degrees?per_page=500')
  const departments = departmentsEnv?.data?.data ?? []
  const degrees = degreesEnv?.data?.data ?? []
  const [plans, setPlans] = useState([])
  const [classes, setClasses] = useState([])
  const [semesters, setSemesters] = useState([])

  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  // The server searches students by name *and* registration number, so the
  // same list serves the student picker and the registration-number typeahead.
  const studentOptions = useAsyncOptions('/students', { selectedIds: form.student_id })
  const students = studentOptions.items
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const canCreate = hasPermission('student-program.create')
  const canUpdate = hasPermission('student-program.update')
  const canDelete = hasPermission('student-program.delete')

  // Educational plans are department-scoped: when the user changes the
  // department dropdown we fetch the filtered plans and reset the plan.
  const departmentId = form.department_id
  useEffect(() => {
    if (!departmentId) {
      setPlans([])
      return
    }
    api(`/educational-plans?per_page=500&department_id=${departmentId}`)
      .then((res) => setPlans(res.data.data ?? []))
      .catch(() => {})
  }, [departmentId])

  // Classes belong to the chosen plan — صنف options follow the plan the
  // same way the plan follows the department.
  const educationalPlanId = form.educational_plan_id
  useEffect(() => {
    if (!educationalPlanId) {
      setClasses([])
      return
    }
    api(`/classes?per_page=500&educational_plan_id=${educationalPlanId}`)
      .then((res) => setClasses(res.data.data ?? []))
      .catch(() => {})
  }, [educationalPlanId])

  // Semesters belong to the chosen class — سمستر options follow صنف.
  const classId = form.class_id
  useEffect(() => {
    if (!classId) {
      setSemesters([])
      return
    }
    api(`/semesters?per_page=500&class_id=${classId}`)
      .then((res) => setSemesters(res.data.data ?? []))
      .catch(() => {})
  }, [classId])

  // Keep dependent fields in sync when the department changes on edit.
  function setField(key, value) {
    setForm((f) => {
      const next = { ...f, [key]: value }
      if (key === 'student_id' && value !== f.student_id) {
        // Prefill the registration number from the selected student — it is
        // edited here and persisted back to the student record on save.
        const selected = studentOptions.byId(value)
        next.registration_number = selected?.registration_number ?? ''
      }
      if (key === 'department_id' && value !== f.department_id) {
        next.educational_plan_id = ''
        next.class_id = ''
        next.semester_id = ''
      }
      if (key === 'educational_plan_id' && value !== f.educational_plan_id) {
        next.class_id = ''
        next.semester_id = ''
      }
      if (key === 'class_id' && value !== f.class_id) {
        next.semester_id = ''
      }
      return next
    })
  }

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      student_id: row.student_id,
      registration_number: row.student?.registration_number ?? '',
      concours_id: row.concours_id ?? '',
      phd_concours_id: row.phd_concours_id ?? '',
      department_id: row.department_id,
      degree_id: row.degree_id,
      educational_plan_id: row.educational_plan_id,
      class_id: row.class_id ?? '',
      semester_id: row.semester_id ?? '',
      academic_status: row.academic_status,
      start_date: row.start_date ?? '',
      enrollment_date: row.enrollment_date ?? '',
      graduation_year: row.graduation_year ?? '',
      section: row.section ?? '',
    })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the messages under each field.
    const missing = ['student_id', 'department_id', 'degree_id', 'educational_plan_id'].filter((k) => !form[k])
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, t('validation.required')])))
      setSaving(false)
      return
    }
    const payload = {
      ...form,
      student_id: Number(form.student_id),
      // A blank registration number means "auto-generate" on the backend.
      registration_number: form.registration_number || null,
      // The ID کانکور ماستری is a separate registrar-entered identifier —
      // never generated, never confused with the registration number.
      concours_id: form.concours_id || null,
      // The PhD کانکور ID is the doctorate-level counterpart of the above.
      phd_concours_id: form.phd_concours_id || null,
      department_id: Number(form.department_id),
      degree_id: Number(form.degree_id),
      educational_plan_id: Number(form.educational_plan_id),
      class_id: form.class_id ? Number(form.class_id) : null,
      semester_id: form.semester_id ? Number(form.semester_id) : null,
      start_date: form.start_date || null,
      enrollment_date: form.enrollment_date || null,
      graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
      section: form.section || null,
    }
    try {
      if (editing) {
        await crud.update(editing.student_program_id, payload)
        toast.success(t('crud.updated'))
      } else {
        await crud.create(payload)
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.student_program_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t) || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns = [
    {
      key: 'student',
      header: t('fields.student'),
      className: 'text-center',
      render: (row) => {
        const s = row.student
        return (
          <div className="flex items-center justify-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <ClipboardList className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
              <p className="text-xs text-slate-500 dark:text-neutral-500">{s?.registration_number}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'program',
      header: t('fields.degree'),
      className: 'text-center',
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-slate-700 dark:text-neutral-200">{degreeLabel(row.degree, t)}</p>
          <p className="text-xs text-slate-500 dark:text-neutral-500">{row.department?.department_name}</p>
        </div>
      ),
    },
    {
      key: 'class',
      header: t('fields.class'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-300">{row.class?.class_name ?? '—'}</span>
      ),
    },
    {
      key: 'semester',
      header: t('fields.semester'),
      className: 'text-center',
      render: (row) => {
        const n = row.semester?.semester_number
        if (!n) return <span className="text-sm text-slate-500 dark:text-neutral-500">—</span>
        return (
          <span className="inline-flex h-8 items-center justify-center rounded-lg bg-brand-50 px-2.5 text-xs font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            {t(SEMESTER_ORDINAL_KEYS[n] ?? n)}
          </span>
        )
      },
    },
    {
      key: 'supervisor',
      header: t('fields.supervisorTeacher'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{formatSupervisorName(row.supervisor_teacher) || '—'}</span>,
    },
    {
      key: 'suggested_topic',
      header: t('fields.suggestedTopic'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.suggested_topic?.topic_name ?? '—'}</span>,
    },
    {
      key: 'status',
      header: t('fields.academicStatus'),
      className: 'text-center',
      render: (row) => <AcademicStatusBadge status={row.academic_status} />,
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-28 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          {canUpdate && (
            <Tooltip content={t('crud.edit')}>
              <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')}>
                <Pencil className="h-4 w-4" />
              </button>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip content={t('crud.delete')}>
              <button
                onClick={() => setDeleting(row)}
                className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
                aria-label={t('crud.delete')}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Tooltip>
          )}
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.studentPrograms.title')}
        subtitle={t('pages.studentPrograms.subtitle')}
        actions={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={crud.search}
                onChange={(e) => crud.setSearch(e.target.value)}
                placeholder={t('crud.search')}
                className="search-input ps-9"
                aria-label={t('crud.search')}
              />
            </div>
            <div className="w-44">
              <Combobox
                options={[
                  { value: '', label: t('fields.academicStatus') },
                  { value: 'active', label: t('fields.active'), icon: <Circle className="size-3.5 fill-emerald-500 text-emerald-500" /> },
                  { value: 'suspended', label: t('fields.suspended'), icon: <Pause className="size-3.5 text-amber-500" /> },
                  { value: 'graduated', label: t('fields.graduated'), icon: <GraduationCap className="size-3.5 text-sky-500" /> },
                  { value: 'withdrawn', label: t('fields.withdrawn'), icon: <LogOut className="size-3.5 text-rose-500" /> },
                ]}
                value={crud.filters.academic_status ?? ''}
                onChange={(v) => crud.setFilter('academic_status', v)}
                placeholder={t('fields.academicStatus')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.academicStatus')}
                searchable={false}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.studentPrograms.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="student-programs"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.studentPrograms.edit') : t('pages.studentPrograms.add')}
        wide
        footer={
          <>
            <button onClick={requestClose} disabled={saving} className="btn-ghost">
              {t('crud.cancel')}
            </button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? t('crud.saving') : t('crud.save')}
            </button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormError message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.student')} required error={fieldErrors.student_id}>
              <Combobox
                options={students.map((s) => ({
                  value: String(s.student_id),
                  label: [s.name, s.registration_number].filter(Boolean).join(' — '),
                }))}
                onSearch={studentOptions.search}
                loading={studentOptions.loading}
                searchingMessage={t('crud.searching')}
                value={form.student_id}
                onChange={(v) => {
                  setField('student_id', v)
                  setFieldErrors((fe) => ({ ...fe, student_id: undefined }))
                }}
                placeholder={t('fields.selectStudent')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.student')}
                invalid={Boolean(fieldErrors.student_id)}
                disabled={Boolean(editing)}
              />
            </Field>
            <Field label={t('fields.registrationNumber')} required>
              <ExistingNumbers
                students={students}
                value={form.registration_number}
                currentStudentId={form.student_id || editing?.student_id}
                onInput={(v) => {
                  const number = toWesternDigits(v)
                  setField('registration_number', number)
                  studentOptions.search(number)
                }}
                onSelect={(s) => {
                  setField('student_id', String(s.id))
                  setField('registration_number', s.number ?? '')
                }}
                t={t}
              />
            </Field>
            <Field label={t('fields.concoursId')}>
              <input
                className="input"
                dir="ltr"
                value={form.concours_id}
                onChange={(e) => setField('concours_id', toWesternDigits(e.target.value))}
              />
            </Field>
            <Field label={t('fields.phdConcoursId')}>
              <input
                className="input"
                dir="ltr"
                value={form.phd_concours_id}
                onChange={(e) => setField('phd_concours_id', toWesternDigits(e.target.value))}
              />
            </Field>
            <Field label={t('fields.department')} required error={fieldErrors.department_id}>
              <Combobox
                options={departments.map((d) => ({
                  value: String(d.department_id),
                  label: d.department_name,
                }))}
                value={form.department_id}
                onChange={(v) => {
                  setField('department_id', v)
                  setFieldErrors((fe) => ({ ...fe, department_id: undefined }))
                }}
                placeholder={t('fields.selectDepartment')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.department')}
                invalid={Boolean(fieldErrors.department_id)}
              />
            </Field>
            <Field label={t('fields.degree')} required error={fieldErrors.degree_id}>
              <Combobox
                options={degrees.map((d) => ({
                  value: String(d.degree_id),
                  label: degreeLabel(d, t),
                }))}
                value={form.degree_id}
                onChange={(v) => {
                  setField('degree_id', v)
                  setFieldErrors((fe) => ({ ...fe, degree_id: undefined }))
                }}
                placeholder={t('fields.selectDegree')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.degree')}
                searchable={false}
                invalid={Boolean(fieldErrors.degree_id)}
              />
            </Field>
            <Field label={t('fields.educationalPlan')} required error={fieldErrors.educational_plan_id}>
              <Combobox
                options={plans.map((p) => ({
                  value: String(p.educational_plan_id),
                  label: p.plan_name,
                }))}
                value={form.educational_plan_id}
                onChange={(v) => {
                  setField('educational_plan_id', v)
                  setFieldErrors((fe) => ({ ...fe, educational_plan_id: undefined }))
                }}
                placeholder={t('fields.selectPlan')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.educationalPlan')}
                invalid={Boolean(fieldErrors.educational_plan_id)}
              />
            </Field>
            <Field label={t('fields.class')}>
              <Combobox
                options={[
                  ...(form.educational_plan_id ? [] : [{ value: '', label: t('fields.selectPlanFirst') }]),
                  ...classes.map((c) => ({ value: String(c.class_id), label: c.class_name })),
                ]}
                value={form.class_id}
                onChange={(v) => setField('class_id', v)}
                placeholder={form.educational_plan_id ? t('fields.selectClass') : t('fields.selectPlanFirst')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.class')}
                disabled={!form.educational_plan_id}
              />
            </Field>
            <Field label={t('fields.semester')}>
              <Combobox
                options={[
                  ...(form.class_id ? [] : [{ value: '', label: t('fields.selectClassFirst') }]),
                  ...semesters.map((s) => ({
                    value: String(s.semester_id),
                    label: `${t('fields.semester')} ${s.semester_number}`,
                  })),
                ]}
                value={form.semester_id}
                onChange={(v) => setField('semester_id', v)}
                placeholder={form.class_id ? t('fields.selectSemester') : t('fields.selectClassFirst')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.semester')}
                disabled={!form.class_id}
              />
            </Field>
            <Field label={t('fields.academicStatus')}>
              <Combobox
                options={[
                  { value: 'active', label: t('fields.active'), icon: <Circle className="size-3.5 fill-emerald-500 text-emerald-500" /> },
                  { value: 'suspended', label: t('fields.suspended'), icon: <Pause className="size-3.5 text-amber-500" /> },
                  { value: 'graduated', label: t('fields.graduated'), icon: <GraduationCap className="size-3.5 text-sky-500" /> },
                  { value: 'withdrawn', label: t('fields.withdrawn'), icon: <LogOut className="size-3.5 text-rose-500" /> },
                ]}
                value={form.academic_status}
                onChange={(v) => setField('academic_status', v)}
                placeholder={t('fields.academicStatus')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.academicStatus')}
                searchable={false}
              />
            </Field>
            <Field label={t('fields.enrollmentDate')}>
              <DateField
                value={form.enrollment_date}
                onChange={(v) => setField('enrollment_date', v)}
              />
            </Field>
            <Field label={t('fields.startDate')}>
              <DateField
                value={form.start_date}
                onChange={(v) => setField('start_date', v)}
              />
            </Field>
            <Field label={t('fields.graduationYear')}>
              <YearField
                value={form.graduation_year}
                onChange={(v) => setField('graduation_year', v)}
              />
            </Field>
            <Field label={t('fields.section')}>
              <input
                className="input"
                value={form.section}
                onChange={(e) => setField('section', e.target.value)}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.studentPrograms.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
