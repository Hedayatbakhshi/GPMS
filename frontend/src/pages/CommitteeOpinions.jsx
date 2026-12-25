import { useEffect, useState } from 'react'
import { CalendarDays, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import DateField from '../components/DateField'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { useOptions } from '../hooks/useOptions'
import { useAsyncOptions } from '../hooks/useAsyncOptions'
import { formatSupervisorName } from '../utils/formatters'
import { degreeLabel } from '../utils/degrees'

function committeeLabel(committee, t) {
  if (!committee) return '—'
  return [
    committee.committee_name,
    committee.department?.department_name,
    committee.degree ? degreeLabel(committee.degree, t) : null,
    committee.academic_year,
  ].filter(Boolean).join(' — ')
}

const EMPTY = {
  suggestion_form_id: '',
  committee_id: '',
  approved_topic_id: '',
  approved_supervisor_id: '',
  decision_date: '',
  remarks: '',
  chairman_verification: '',
}

export default function CommitteeOpinions() {
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/committee-decisions')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  const [deleting, setDeleting] = useState(null)

  // Related data for dropdowns
  const suggestionFormOptions = useAsyncOptions('/suggestion-forms', { selectedIds: form.suggestion_form_id })
  const suggestionForms = suggestionFormOptions.items
  const { env: committeesEnv } = useOptions('/committees?per_page=500')
  const committees = committeesEnv?.data?.data ?? []
  const [topics, setTopics] = useState([])
  const [supervisors, setSupervisors] = useState([])

  const canCreate = hasPermission('committee.update')
  const canUpdate = hasPermission('committee.update')
  const canDelete = hasPermission('committee.update')

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))

  // When suggestion_form_id changes, load topics and supervisors for that form
  useEffect(() => {
    if (!form.suggestion_form_id) {
      setTopics([])
      setSupervisors([])
      return
    }
    api(`/suggestion-forms/${form.suggestion_form_id}`).then((res) => {
      setTopics(res.data.topics ?? [])
      setSupervisors(res.data.suggested_supervisors ?? [])
    }).catch(() => {})
  }, [form.suggestion_form_id])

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
      suggestion_form_id: row.suggestion_form_id ?? '',
      committee_id: row.committee_id ?? '',
      approved_topic_id: row.approved_topic_id ?? '',
      approved_supervisor_id: row.approved_supervisor_id ?? '',
      decision_date: row.decision_date ?? '',
      remarks: row.remarks ?? '',
      chairman_verification: row.chairman_verification ?? '',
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
    const missing = ['suggestion_form_id', 'committee_id'].filter((k) => !form[k])
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, t('validation.required')])))
      setSaving(false)
      return
    }
    try {
      const payload = {
        suggestion_form_id: form.suggestion_form_id,
        committee_id: form.committee_id,
        approved_topic_id: form.approved_topic_id || null,
        approved_supervisor_id: form.approved_supervisor_id || null,
        decision_date: form.decision_date || null,
        remarks: form.remarks || null,
        chairman_verification: form.chairman_verification || null,
      }
      if (editing) {
        await api(`/committee-decisions/${editing.committee_decision_id}`, { method: 'PUT', body: payload })
        toast.success(t('crud.updated'))
      } else {
        await api('/committee-decisions', { method: 'POST', body: payload })
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
      await crud.reload()
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    try {
      await api(`/committee-decisions/${deleting.committee_decision_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      setDeleting(null)
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  const verificationLabel = (v) => {
    if (v === 'VERIFIED') return t('fields.verified') || 'VERIFIED'
    if (v === 'NOT_VERIFIED') return t('fields.notVerified') || 'NOT_VERIFIED'
    return '—'
  }

  const columns = [
    {
      key: 'suggestion_form',
      header: t('fields.suggestionForm'),
      className: 'text-center',
      render: (row) => {
        const sp = row.suggestion_form?.student_program
        const student = sp?.student
        return (
          <div>
            <p className="font-medium text-slate-900 dark:text-white">{student?.name ?? '—'}</p>
            <p className="text-xs text-slate-400">{student?.registration_number ?? ''}</p>
          </div>
        )
      },
    },
    {
      key: 'committee',
      header: t('fields.committee'),
      className: 'text-center',
      render: (row) => {
        const c = row.committee
        if (!c) return '—'
        const context = [
          c.department?.department_name,
          c.degree ? degreeLabel(c.degree, t) : null,
          c.academic_year,
        ].filter(Boolean).join(' · ')
        return (
          <div>
            <p className="font-medium text-slate-900 dark:text-white">{c.committee_name}</p>
            {context && <p className="text-xs text-slate-400">{context}</p>}
          </div>
        )
      },
    },
    {
      key: 'approved_topic',
      header: t('fields.topic'),
      className: 'text-center',
      render: (row) => row.approved_topic?.topic_name ?? '—',
    },
    {
      key: 'approved_supervisor',
      header: t('fields.supervisorTeacher'),
      className: 'text-center',
      render: (row) => formatSupervisorName(row.approved_supervisor?.supervisor_teacher) || '—',
    },
    {
      key: 'chairman_verification',
      header: t('fields.chairmanVerification'),
      className: 'text-center',
      render: (row) => (
        <span className={`badge ${row.chairman_verification === 'VERIFIED'
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
          : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
        }`}>{verificationLabel(row.chairman_verification)}</span>
      ),
    },
    {
      key: 'decision_date',
      header: t('fields.decisionDate'),
      className: 'text-center',
      render: (row) => formatDate(row.decision_date) ?? '—',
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
    <>
      <PageHeader
        title={t('pages.committeeOpinions.title')}
        subtitle={t('pages.committeeOpinions.subtitle')}
        actions={canCreate ? (
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t('pages.committeeOpinions.add')}
          </button>
        ) : undefined}
      />

      <DataTable
        tableId="committee-opinions"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        onPageChange={crud.goToPage}
        loading={crud.loading}
        refreshing={crud.refreshing}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.committeeOpinions.edit') : t('pages.committeeOpinions.add')}
        wide
        footer={
          <>
            <button className="btn btn-secondary" onClick={requestClose}>{t('crud.cancel')}</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? t('crud.saving') : t('crud.save')}
            </button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormError message={formError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label={t('fields.suggestionForm')} required error={fieldErrors.suggestion_form_id}>
                <Combobox
                  options={suggestionForms.map((sf) => ({
                    value: String(sf.suggestion_form_id),
                    label: sf.student_program?.student?.name ?? String(sf.suggestion_form_id),
                  }))}
                  onSearch={suggestionFormOptions.search}
                  loading={suggestionFormOptions.loading}
                  searchingMessage={t('crud.searching')}
                  value={form.suggestion_form_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, suggestion_form_id: v }))
                    setFieldErrors((fe) => ({ ...fe, suggestion_form_id: undefined }))
                  }}
                  placeholder={t('fields.selectOption')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.suggestionForm')}
                  invalid={Boolean(fieldErrors.suggestion_form_id)}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field label={t('fields.committee')} required error={fieldErrors.committee_id}>
                <Combobox
                  options={committees.map((c) => ({
                    value: String(c.committee_id),
                    label: committeeLabel(c, t),
                  }))}
                  value={form.committee_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, committee_id: v }))
                    setFieldErrors((fe) => ({ ...fe, committee_id: undefined }))
                  }}
                  placeholder={t('fields.selectOption')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.committee')}
                  invalid={Boolean(fieldErrors.committee_id)}
                />
              </Field>
            </div>

            <Field label={t('fields.topic')}>
              <Combobox
                options={[
                  { value: '', label: t('fields.selectOption') },
                  ...topics.map((tp) => ({
                    value: String(tp.suggested_topic_id),
                    label: tp.topic_name,
                  })),
                ]}
                value={form.approved_topic_id}
                onChange={(v) => setForm((f) => ({ ...f, approved_topic_id: v }))}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.topic')}
              />
            </Field>

            <Field label={t('fields.supervisorTeacher')}>
              <Combobox
                options={[
                  { value: '', label: t('fields.selectOption') },
                  ...supervisors.map((s) => ({
                    value: String(s.suggested_supervisor_id),
                    label: formatSupervisorName(s.supervisor_teacher) || String(s.suggested_supervisor_id),
                  })),
                ]}
                value={form.approved_supervisor_id}
                onChange={(v) => setForm((f) => ({ ...f, approved_supervisor_id: v }))}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.supervisorTeacher')}
              />
            </Field>

            <Field label={t('fields.decisionDate')}>
              <DateField
                value={form.decision_date}
                onChange={(val) => setForm((f) => ({ ...f, decision_date: val }))}
              />
            </Field>

            <Field label={t('fields.chairmanVerification')}>
              <Combobox
                options={[
                  { value: '', label: t('fields.selectOption') },
                  { value: 'VERIFIED', label: t('fields.verified') || 'VERIFIED' },
                  { value: 'NOT_VERIFIED', label: t('fields.notVerified') || 'NOT_VERIFIED' },
                ]}
                value={form.chairman_verification}
                onChange={(v) => setForm((f) => ({ ...f, chairman_verification: v }))}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.chairmanVerification')}
                searchable={false}
              />
            </Field>
          </div>

          <Field label={t('fields.remarks')}>
            <textarea
              className="input"
              rows={3}
              value={form.remarks}
              onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>

      {dirtyCloseDialog}

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title={t('crud.confirmDelete')}
      />
    </>
  )
}
