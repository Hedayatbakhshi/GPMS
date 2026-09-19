import { useEffect, useMemo, useState } from 'react'
import { Lightbulb, Pencil, Plus, PlusCircle, Printer, Search, Trash2, X } from 'lucide-react'
import { api } from '../api/client'
import { buildSuggestionFormPdfHtml } from '../utils/suggestionFormPrint'
import { openPrintWindow } from '../utils/officialForms'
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
import ConfirmDialog from '../components/ConfirmDialog'
import { Field, FormError, PageHeader, WORKFLOW_STATUS_OPTIONS, WorkflowStatusBadge } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { useAsyncOptions } from '../hooks/useAsyncOptions'
import { formatSupervisorName } from '../utils/formatters'
import { findTakenTopic, buildTakenTopics } from '../utils/topicMatch'

const EMPTY = {
  student_program_id: '',
  registration_date: '',
  student_verification: '',
  research_type: '',
  status: 'draft',
  topics: [{ topic_name: '' }],
  supervisors: [],
}

// Student-verification outcomes (stored as raw enum values).
const VERIFICATION_OPTIONS = [
  ['VERIFIED', 'fields.verified'],
  ['NOT_VERIFIED', 'fields.notVerified'],
]

// Statuses that can be moved through by hand.
const MANUAL_STATUS_OPTIONS = [
  ['draft', 'fields.statusDraft'],
  ['submitted', 'fields.statusSubmitted'],
  ['under_review', 'fields.statusUnderReview'],
]

export default function SuggestionForms() {
  const { t , formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/suggestion-forms')
  const [form, setForm] = useState(EMPTY)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  // Every supervisor row shares one searched list; the ids already chosen are
  // seeded so their labels survive whatever the other rows search for.
  const supervisorOptions = useAsyncOptions('/supervisor-teachers', {
    selectedIds: form.supervisors.map((s) => s.supervisor_teacher_id),
  })
  const supervisors = supervisorOptions.items
  const [editing, setEditing] = useState(null)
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
  // Approved (registered) topics across scoped suggestion forms, used to
  // warn while typing that a topic already belongs to someone.
  const [takenTopics, setTakenTopics] = useState([])

  // Load the taken-topics reference when the form modal opens.
  useEffect(() => {
    if (!modalOpen) return
    let cancelled = false
    api('/suggestion-forms?per_page=500')
      .then((res) => {
        if (cancelled) return
        setTakenTopics(buildTakenTopics(res?.data?.data ?? []))
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [modalOpen])

  const canCreate = hasPermission('suggestion.create')
  const canUpdate = hasPermission('suggestion.update')
  const canDelete = hasPermission('suggestion.update')

  // Rows and the printable form carry the teacher record embedded
  // (`suggested_supervisors[].supervisor_teacher`); the searched list is only
  // a fallback for records loaded before that relation was included.
  const supervisorName = useMemo(() => {
    const m = new Map()
    supervisors.forEach((s) => {
      m.set(s.supervisor_teacher_id, formatSupervisorName(s))
    })
    return m
  }, [supervisors])
  const suggestedSupervisorLabel = (s) =>
    (s.supervisor_teacher ? formatSupervisorName(s.supervisor_teacher) : '') ||
    supervisorName.get(s.supervisor_teacher_id) ||
    `#${s.supervisor_teacher_id}`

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
      registration_date: row.registration_date ?? '',
      student_verification: row.student_verification ?? '',
      research_type: row.research_type ?? '',
      status: row.status,
      topics: (row.topics ?? []).length ? row.topics.map((tp) => ({ topic_name: tp.topic_name })) : [{ topic_name: '' }],
      supervisors: (row.suggested_supervisors ?? row.suggestedSupervisors ?? []).map((s) => ({
        supervisor_teacher_id: s.supervisor_teacher_id,
      })),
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
    const topics = form.topics.filter((tp) => tp.topic_name.trim())
    if (topics.length === 0) {
      setFormError(t('pages.suggestionForms.topicRequired'))
      setSaving(false)
      return
    }
    const payload = {
      student_program_id: Number(form.student_program_id),
      registration_date: form.registration_date || null,
      student_verification: form.student_verification || null,
      research_type: form.research_type || null,
      status: form.status,
      topics,
    }
    // Backend store validation requires min:1 — omit the key when empty so
    // the 'nullable' rule applies.
    const supervisors = form.supervisors.filter((s) => s.supervisor_teacher_id).map((s) => ({
      supervisor_teacher_id: Number(s.supervisor_teacher_id),
    }))
    if (supervisors.length > 0) payload.supervisors = supervisors
    try {
      if (editing) {
        await crud.update(editing.suggestion_form_id, payload)
        toast.success(t('crud.updated'))
      } else {
        await crud.create(payload)
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
    } catch (err) {
      const msg = err.message
      const translated = msg?.startsWith('errors.') ? t(msg) : msg
      setFormError(translated || msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.suggestion_form_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      const msg = err.message
      const translated = msg?.startsWith('errors.') ? t(msg) : msg
      toast.error(translated || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function printSuggestionForm(row) {
    try {
      const res = await api(`/suggestion-forms/${row.suggestion_form_id}`)
      const ok = openPrintWindow(buildSuggestionFormPdfHtml(res.data, supervisorName))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      const msg = err.message
      toast.error(msg?.startsWith('errors.') ? t(msg) : msg)
    }
  }

  const columns = [
    {
      key: 'student',
      header: t('fields.student'),
      className: 'text-center',
      render: (row) => {
        const sp = row.student_program
        return (
          <div className="flex items-center justify-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <Lightbulb className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{sp?.student?.name ?? '—'}</p>
              <p className="text-xs text-slate-500 dark:text-neutral-500">{sp?.student?.registration_number}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'topics',
      header: t('fields.topics'),
      className: 'text-center',
      render: (row) => (
        <div className="mx-auto flex max-w-xs flex-wrap items-center justify-center gap-1">
          {(row.topics ?? []).length === 0 ? (
            <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
          ) : (
            (row.topics ?? []).map((tp, i) => (
              <span
                key={i}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-neutral-800 dark:text-neutral-300"
              >
                {tp.topic_name}
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'supervisors',
      header: t('fields.suggestedSupervisors'),
      className: 'text-center',
      render: (row) => {
        const list = row.suggested_supervisors ?? row.suggestedSupervisors ?? []
        return (
          <div className="flex flex-wrap justify-center gap-1">
            {list.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
            ) : (
              list.map((s, i) => (
                <span key={i} className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  {suggestedSupervisorLabel(s)}
                </span>
              ))
            )}
          </div>
        )
      },
    },
    {
      key: 'status',
      header: t('fields.status'),
      className: 'text-center',
      render: (row) => <WorkflowStatusBadge status={row.status} />,
    },
    {
      key: 'verification',
      header: t('fields.studentVerification'),
      className: 'text-center',
      render: (row) => {
        const v = row.student_verification
        if (!v) return <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
        const verified = v === 'VERIFIED'
        return (
          <span
            className={`badge ${
              verified
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${verified ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            {t(verified ? 'fields.verified' : 'fields.notVerified')}
          </span>
        )
      },
    },
    {
      key: 'date',
      header: t('fields.registrationDate'),
      className: 'text-center',
      render: (row) => (
        <span className="text-xs text-slate-600 dark:text-neutral-400">{formatDate(row.registration_date)}</span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-28 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Tooltip content="Print form">
            <button
              onClick={() => printSuggestionForm(row)}
              className="btn-ghost p-2"
              aria-label="Print"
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
          {canDelete && (
            <Tooltip content={t('crud.delete')}>
              <button
                onClick={() => setDeleting(row)}
                className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-[11px] dark:hover:bg-rose-950/40"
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
        title={t('pages.suggestionForms.title')}
        subtitle={t('pages.suggestionForms.subtitle')}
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
                  { value: '', label: t('fields.status') },
                  ...WORKFLOW_STATUS_OPTIONS.map(([val, key]) => ({ value: val, label: t(key) })),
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
                {t('pages.suggestionForms.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="suggestion-forms"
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
        title={editing ? t('pages.suggestionForms.edit') : t('pages.suggestionForms.add')}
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
            <Field label={t('fields.status')}>
              <Combobox
                options={MANUAL_STATUS_OPTIONS.map(([val, key]) => ({ value: val, label: t(key) }))}
                value={form.status}
                onChange={(v) => setForm((f) => ({ ...f, status: v }))}
                placeholder={t('fields.status')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.status')}
                searchable={false}
              />
            </Field>
          </div>
          <Field label={t('fields.registrationDate')}>
            <DateField
              value={form.registration_date}
              onChange={(v) => setForm((f) => ({ ...f, registration_date: v }))}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.studentVerification')}>
              <Combobox
                options={[
                  { value: '', label: t('fields.selectOption') },
                  ...VERIFICATION_OPTIONS.map(([val, key]) => ({ value: val, label: t(key) })),
                ]}
                value={form.student_verification}
                onChange={(v) => setForm((f) => ({ ...f, student_verification: v }))}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.studentVerification')}
                searchable={false}
              />
            </Field>
            <Field label={t('fields.researchType')}>
              <Combobox
                options={[
                  { value: '', label: t('fields.selectOption') },
                  { value: 'کاربردی', label: t('fields.researchType.karborodi') },
                  { value: 'تحلیلی', label: t('fields.researchType.tahlili') },
                  { value: 'تجربی', label: t('fields.researchType.tajrobi') },
                  { value: 'کمی', label: t('fields.researchType.kami') },
                  { value: 'کمی و توصیفی', label: t('fields.researchType.kamiTawseifi') },
                  { value: 'کیفی', label: t('fields.researchType.kayfi') },
                  { value: 'کمی و کیفی', label: t('fields.researchType.kamiKayfi') },
                ]}
                value={form.research_type}
                onChange={(v) => setForm((f) => ({ ...f, research_type: v }))}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.researchType')}
                searchable={false}
              />
            </Field>
          </div>

          {/* Topics */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label">{t('fields.topics')} *</span>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, topics: [...f.topics, { topic_name: '' }] }))}
                className="btn-ghost px-2 py-1 text-xs"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                {t('fields.addTopic')}
              </button>
            </div>
            <div className="space-y-2">
              {form.topics.map((tp, i) => {
                const taken = findTakenTopic(tp.topic_name, takenTopics, editing?.suggestion_form_id)
                return (
                  <div key={i} className="flex flex-col gap-1.5">
                    <div className="flex gap-2">
                      <input
                        className="input"
                        value={tp.topic_name}
                        placeholder={t('fields.topic')}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            topics: f.topics.map((x, j) => (j === i ? { ...x, topic_name: e.target.value } : x)),
                          }))
                        }
                      />
                      {form.topics.length > 1 && (
                        <Tooltip content={t('crud.delete')}>
                          <button
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, topics: f.topics.filter((_, j) => j !== i) }))}
                            className="shrink-0 self-center p-1.5 text-rose-500 hover:bg-rose-50 rounded-[11px] dark:hover:bg-rose-950/40"
                            aria-label={t('crud.delete')}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                    {taken && (
                      <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        {taken.kind === 'exact' ? t('pages.suggestionForms.topicTakenExact') : t('pages.suggestionForms.topicTakenSimilar')}{' '}
                        <span className="font-bold">{taken.entry.owner}</span>
                        {taken.entry.reg && <span> ({taken.entry.reg})</span>}
                        {t('pages.suggestionForms.topicTakenSuffix')}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Supervisors */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label">{t('fields.suggestedSupervisors')}</span>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, supervisors: [...f.supervisors, { supervisor_teacher_id: '' }] }))}
                className="btn-ghost px-2 py-1 text-xs"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                {t('fields.addSupervisor')}
              </button>
            </div>
            <div className="space-y-2">
              {form.supervisors.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <Combobox
                      options={[
                        { value: '', label: t('fields.selectSupervisor') },
                        ...supervisors
                          .filter(
                            (x) =>
                              String(x.supervisor_teacher_id) === String(s.supervisor_teacher_id) ||
                              !form.supervisors.some(
                                (other, j) => j !== i && String(other.supervisor_teacher_id) === String(x.supervisor_teacher_id),
                              ),
                          )
                          .map((x) => ({ value: String(x.supervisor_teacher_id), label: formatSupervisorName(x) })),
                      ]}
                      onSearch={supervisorOptions.search}
                      loading={supervisorOptions.loading}
                      searchingMessage={t('crud.searching')}
                      value={s.supervisor_teacher_id}
                      onChange={(v) =>
                        setForm((f) => ({
                          ...f,
                          supervisors: f.supervisors.map((x, j) =>
                            j === i ? { ...x, supervisor_teacher_id: v } : x,
                          ),
                        }))
                      }
                      placeholder={t('fields.selectSupervisor')}
                      searchPlaceholder={t('crud.search')}
                      emptyMessage={t('crud.noResults')}
                      aria-label={t('fields.supervisorTeacher')}
                    />
                  </div>
                  <Tooltip content={t('crud.delete')}>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, supervisors: f.supervisors.filter((_, j) => j !== i) }))}
                      className="shrink-0 self-center p-1.5 text-rose-500 hover:bg-rose-50 rounded-[11px] dark:hover:bg-rose-950/40"
                      aria-label={t('crud.delete')}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Tooltip>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.suggestionForms.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
