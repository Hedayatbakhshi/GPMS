import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { BadgeCheck, Pencil, Plus, Printer, Search, UserCheck, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader, WorkflowStatusBadge } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { buildVerificationFormHtml, openPrintWindow } from '../utils/officialForms'
import { translateError } from '../utils/translateError'
import { useAsyncOptions } from '../hooks/useAsyncOptions'
import { formatSupervisorName } from '../utils/formatters'

const EMPTY = { student_program_id: '', verification_date: '', defense_date: '', remarks: '', status: 'pending', suggested_supervisor_verification: '' }

export default function VerificationForms() {
  const { t, formatDate, effectiveCalendar } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/verification-forms')
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const statusParam = searchParams.get('status')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  const teacherOptions = useAsyncOptions('/supervisor-teachers')
  const teachers = teacherOptions.items
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  const [refereeBusy, setRefereeBusy] = useState(false)

  const canCreate = hasPermission('verification.create')
  const canUpdate = hasPermission('verification.update')

  // Apply ?status= from the URL (e.g. when arriving from the approval bell).
  // Keyed on location.key so re-clicking a bell link re-applies the filter.
  useEffect(() => {
    if (statusParam && crud.filters.status !== statusParam) crud.setFilter('status', statusParam)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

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
      student_program_id: row.student_program_id,
      verification_date: row.verification_date ? String(row.verification_date).slice(0, 10) : '',
      defense_date: row.defense_date ? String(row.defense_date).slice(0, 10) : '',
      remarks: row.remarks ?? '',
      status: row.status ?? 'pending',
      suggested_supervisor_verification: row.suggested_supervisor_verification ?? '',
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
    // button), so validate here and surface the message under the field.
    if (!form.student_program_id) {
      setFieldErrors({ student_program_id: t('validation.required') })
      setSaving(false)
      return
    }
    const payload = {
      student_program_id: Number(form.student_program_id),
      verification_date: form.verification_date || null,
      defense_date: form.defense_date || null,
      remarks: form.remarks || null,
      status: form.status,
      suggested_supervisor_verification: form.suggested_supervisor_verification || null,
    }
    try {
      if (editing) {
        await crud.update(editing.verification_form_id, payload)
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

  // FR-218: print the official verification form for this record.
  async function printOfficialForm(row) {
    try {
      const res = await api(`/verification-forms/${row.verification_form_id}`)
      const ok = openPrintWindow(buildVerificationFormHtml(res.data, t, document.documentElement.dir, formatDate, effectiveCalendar))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  async function addReferee(teacherId) {
    if (!editing) return
    setRefereeBusy(true)
    try {
      const res = await api(`/verification-forms/${editing.verification_form_id}/referees`, {
        method: 'POST',
        body: { supervisor_teacher_id: teacherId },
      })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) => {
        if (!prev) return prev
        const teacher = teacherOptions.byId(teacherId)
        if (!teacher) return prev
        // Use the real id returned by the backend so an immediate remove hits a valid referee.
        return {
          ...prev,
          referees: [...(prev.referees ?? []), { defense_referee_id: res.data.id, supervisor_teacher_id: teacherId, supervisor_teacher: teacher }],
        }
      })
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setRefereeBusy(false)
    }
  }

  async function removeReferee(refereeId) {
    if (!editing) return
    setRefereeBusy(true)
    try {
      await api(`/verification-forms/${editing.verification_form_id}/referees/${refereeId}`, { method: 'DELETE' })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) =>
        prev ? { ...prev, referees: (prev.referees ?? []).filter((r) => r.defense_referee_id !== refereeId) } : prev,
      )
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setRefereeBusy(false)
    }
  }

  const refereeIds = new Set((editing?.referees ?? []).map((r) => r.supervisor_teacher_id))
  const availableTeachers = teachers.filter((x) => !refereeIds.has(x.supervisor_teacher_id))
  // Keep the picker mounted while a search is running or typed, so an empty
  // result page doesn't unmount the input mid-keystroke.
  const canAddReferee = teacherOptions.loading || teacherOptions.query !== '' || availableTeachers.length > 0

  const verificationLabel = (v) => {
    if (v === 'VERIFIED') return t('fields.verified') || 'VERIFIED'
    if (v === 'NOT_VERIFIED') return t('fields.notVerified') || 'NOT_VERIFIED'
    return '—'
  }

  // موضوع پیشنهادی comes from the student program (FK) — shown read-only.
  const selectedProgram = programs.find((p) => String(p.student_program_id) === String(form.student_program_id))
  const selectedTopic = selectedProgram?.suggested_topic?.topic_name ?? ''

  const columns = [
    {
      key: 'student',
      header: t('fields.student'),
      className: 'text-center',
      render: (row) => {
        const s = row.student_program?.student
        return (
          <div className="flex items-center justify-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <BadgeCheck className="h-4.5 w-4.5" />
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
      key: 'topic',
      header: t('fields.topic'),
      className: 'text-center',
      render: (row) => (
        <span className="block max-w-xs text-sm text-slate-600 dark:text-neutral-300">
          {row.student_program?.suggested_topic?.topic_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'referees',
      header: t('fields.referees'),
      className: 'text-center',
      render: (row) => (
        <div className="flex flex-wrap justify-center gap-1">
          {(row.referees ?? []).length === 0 ? (
            <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
          ) : (
            (row.referees ?? []).map((r) => (
              <span key={r.defense_referee_id} className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                <UserCheck className="h-3 w-3" />
                {formatSupervisorName(r.supervisor_teacher) || `#${r.supervisor_teacher_id}`}
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: t('fields.status'),
      className: 'text-center',
      render: (row) => <WorkflowStatusBadge status={row.status} />,
    },
    {
      key: 'suggested_supervisor_verification',
      header: t('fields.suggestedSupervisorVerification'),
      className: 'text-center',
      render: (row) => (
        <span
          className={`badge ${
            row.suggested_supervisor_verification === 'VERIFIED'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
              : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
          }`}
        >
          {verificationLabel(row.suggested_supervisor_verification)}
        </span>
      ),
    },
    {
      key: 'defense_date',
      header: t('fields.defenseDate'),
      className: 'text-center',
      render: (row) => (
        <span className="text-xs text-slate-600 dark:text-neutral-400">{formatDate(row.defense_date)}</span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-20 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Tooltip content={t('forms.print')}>
            <button
              onClick={() => printOfficialForm(row)}
              className="btn-ghost p-2"
              aria-label={t('forms.print')}
            >
              <Printer className="h-4 w-4" />
            </button>
          </Tooltip>
          {canUpdate && (
            <Tooltip content={t('crud.edit')}>
              <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')}>
                <Pencil className="h-4 w-4" />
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
        title={t('pages.verificationForms.title')}
        subtitle={t('pages.verificationForms.subtitle')}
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
            <div className="w-40">
              <Combobox
                options={[
                  { value: '', label: t('fields.status') },
                  { value: 'pending', label: t('fields.statusPending') },
                  { value: 'verified', label: t('fields.statusVerified') },
                  { value: 'rejected', label: t('fields.statusRejected') },
                ]}
                value={crud.filters.status ?? ''}
                onChange={(v) => crud.setFilter('status', v)}
                placeholder={t('fields.status')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.status')}
                searchable={false}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.verificationForms.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="verification-forms"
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
        title={editing ? t('pages.verificationForms.edit') : t('pages.verificationForms.add')}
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
            <Field label={t('fields.studentProgram')} required error={fieldErrors.student_program_id}>
              <Combobox
                options={programs.map((p) => ({
                  value: String(p.student_program_id),
                  label: [p.student?.name, p.student?.registration_number].filter(Boolean).join(' — '),
                }))}
                onSearch={programOptions.search}
                loading={programOptions.loading}
                searchingMessage={t('crud.searching')}
                value={form.student_program_id}
                onChange={(v) => {
                  setForm((f) => ({ ...f, student_program_id: v }))
                  setFieldErrors((fe) => ({ ...fe, student_program_id: undefined }))
                }}
                placeholder={t('fields.selectStudentProgram')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.studentProgram')}
                invalid={Boolean(fieldErrors.student_program_id)}
                disabled={Boolean(editing)}
              />
            </Field>
            <Field label={t('fields.verificationDate')}>
              <DateField
                value={form.verification_date}
                onChange={(v) => setForm((f) => ({ ...f, verification_date: v }))}
              />
            </Field>
            <Field label={t('fields.defenseDate')}>
              <DateField
                value={form.defense_date}
                onChange={(v) => setForm((f) => ({ ...f, defense_date: v }))}
              />
            </Field>
            <Field label={t('fields.status')}>
              <Combobox
                options={[
                  { value: 'pending', label: t('fields.statusPending') },
                  { value: 'verified', label: t('fields.statusVerified') },
                  { value: 'rejected', label: t('fields.statusRejected') },
                ]}
                value={form.status}
                onChange={(v) => setForm((f) => ({ ...f, status: v }))}
                placeholder={t('fields.status')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.status')}
                searchable={false}
              />
            </Field>
            <Field label={t('fields.suggestedSupervisorVerification')}>
              <Combobox
                options={[
                  { value: '', label: t('fields.selectOption') },
                  { value: 'VERIFIED', label: t('fields.verified') || 'VERIFIED' },
                  { value: 'NOT_VERIFIED', label: t('fields.notVerified') || 'NOT_VERIFIED' },
                ]}
                value={form.suggested_supervisor_verification}
                onChange={(v) => setForm((f) => ({ ...f, suggested_supervisor_verification: v }))}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.suggestedSupervisorVerification')}
                searchable={false}
              />
            </Field>
          </div>
          <Field label={t('fields.suggestedTopic')}>
            <input
              className="input"
              value={selectedTopic}
              placeholder={t('fields.topic')}
              disabled
              aria-readonly
            />
          </Field>
          <Field label={t('fields.remarks')}>
            <textarea
              className="input min-h-20 resize-y"
              value={form.remarks}
              onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
            />
          </Field>

          {editing && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <UserCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.referees')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(editing.referees ?? []).length === 0 && (
                  <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
                )}
                {(editing.referees ?? []).map((r) => (
                  <span
                    key={r.defense_referee_id}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                  >
                    {formatSupervisorName(r.supervisor_teacher) || `#${r.supervisor_teacher_id}`}
                    <button
                      type="button"
                      onClick={() => removeReferee(r.defense_referee_id)}
                      disabled={refereeBusy}
                      className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                      aria-label={t('crud.delete')}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              {canAddReferee && (
                <div className="mt-3">
                  <Combobox
                    options={[
                      { value: '', label: `${t('fields.addReferee')}…` },
                      ...availableTeachers.map((x) => ({
                        value: String(x.supervisor_teacher_id),
                        label: formatSupervisorName(x),
                      })),
                    ]}
                    value=""
                    onChange={(v) => {
                      if (v) addReferee(Number(v))
                    }}
                    onSearch={teacherOptions.search}
                    loading={teacherOptions.loading}
                    searchingMessage={t('crud.searching')}
                    placeholder={`${t('fields.addReferee')}…`}
                    searchPlaceholder={t('crud.search')}
                    emptyMessage={t('crud.noResults')}
                    aria-label={t('fields.addReferee')}
                    disabled={refereeBusy}
                  />
                </div>
              )}
            </div>
          )}
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
