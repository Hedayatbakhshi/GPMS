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
import DateField from '../components/DateField'
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'

const EMPTY = {
  suggestion_form_id: '',
  committee_id: '',
  approved_topic_id: '',
  approved_supervisor_id: '',
  decision_date: '',
  remarks: '',
  chairman_verification: '',
  verification: '',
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
  const [deleting, setDeleting] = useState(null)

  // Related data for dropdowns
  const [suggestionForms, setSuggestionForms] = useState([])
  const [committees, setCommittees] = useState([])
  const [topics, setTopics] = useState([])
  const [supervisors, setSupervisors] = useState([])

  const canCreate = hasPermission('committee.update')
  const canUpdate = hasPermission('committee.update')
  const canDelete = hasPermission('committee.update')

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))

  useEffect(() => {
    api('/suggestion-forms?per_page=500').then((res) => setSuggestionForms(res.data.data ?? [])).catch(() => {})
    api('/committees?per_page=500').then((res) => setCommittees(res.data.data ?? [])).catch(() => {})
  }, [])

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
      verification: row.verification ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        suggestion_form_id: form.suggestion_form_id,
        committee_id: form.committee_id,
        approved_topic_id: form.approved_topic_id || null,
        approved_supervisor_id: form.approved_supervisor_id || null,
        decision_date: form.decision_date || null,
        remarks: form.remarks || null,
        chairman_verification: form.chairman_verification || null,
        verification: form.verification || null,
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
      render: (row) => row.committee?.committee_name ?? '—',
    },
    {
      key: 'approved_topic',
      header: t('fields.topic'),
      render: (row) => row.approved_topic?.topic_name ?? '—',
    },
    {
      key: 'approved_supervisor',
      header: t('fields.supervisorTeacher'),
      render: (row) => row.approved_supervisor?.supervisor_teacher?.name ?? '—',
    },
    {
      key: 'chairman_verification',
      header: t('fields.chairmanVerification'),
      render: (row) => (
        <span className={`badge ${row.chairman_verification === 'VERIFIED'
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
          : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
        }`}>{verificationLabel(row.chairman_verification)}</span>
      ),
    },
    {
      key: 'verification',
      header: t('fields.verification'),
      render: (row) => (
        <span className={`badge ${row.verification === 'VERIFIED'
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
          : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
        }`}>{verificationLabel(row.verification)}</span>
      ),
    },
    {
      key: 'decision_date',
      header: t('fields.decisionDate'),
      render: (row) => formatDate(row.decision_date) ?? '—',
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-28 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          {canUpdate && (
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setDeleting(row)}
              className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
              aria-label={t('crud.delete')}
              title={t('crud.delete')}
            >
              <Trash2 className="h-4 w-4" />
            </button>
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
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        onPageChange={crud.goToPage}
        loading={crud.loading}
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
            <Field label={t('fields.suggestionForm')} required>
              <select
                className="input"
                value={form.suggestion_form_id}
                onChange={(e) => setForm((f) => ({ ...f, suggestion_form_id: e.target.value }))}
                required
              >
                <option value="">{t('fields.selectOption')}</option>
                {suggestionForms.map((sf) => (
                  <option key={sf.suggestion_form_id} value={sf.suggestion_form_id}>
                    {sf.student_program?.student?.name ?? sf.suggestion_form_id}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t('fields.committee')} required>
              <select
                className="input"
                value={form.committee_id}
                onChange={(e) => setForm((f) => ({ ...f, committee_id: e.target.value }))}
                required
              >
                <option value="">{t('fields.selectOption')}</option>
                {committees.map((c) => (
                  <option key={c.committee_id} value={c.committee_id}>
                    {c.committee_name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t('fields.topic')}>
              <select
                className="input"
                value={form.approved_topic_id}
                onChange={(e) => setForm((f) => ({ ...f, approved_topic_id: e.target.value }))}
              >
                <option value="">{t('fields.selectOption')}</option>
                {topics.map((t) => (
                  <option key={t.suggested_topic_id} value={t.suggested_topic_id}>
                    {t.topic_name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t('fields.supervisorTeacher')}>
              <select
                className="input"
                value={form.approved_supervisor_id}
                onChange={(e) => setForm((f) => ({ ...f, approved_supervisor_id: e.target.value }))}
              >
                <option value="">{t('fields.selectOption')}</option>
                {supervisors.map((s) => (
                  <option key={s.suggested_supervisor_id} value={s.suggested_supervisor_id}>
                    {s.supervisor_teacher?.name ?? s.suggested_supervisor_id}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t('fields.decisionDate')}>
              <DateField
                value={form.decision_date}
                onChange={(val) => setForm((f) => ({ ...f, decision_date: val }))}
              />
            </Field>

            <Field label={t('fields.chairmanVerification')}>
              <select
                className="input"
                value={form.chairman_verification}
                onChange={(e) => setForm((f) => ({ ...f, chairman_verification: e.target.value }))}
              >
                <option value="">{t('fields.selectOption')}</option>
                <option value="VERIFIED">{t('fields.verified') || 'VERIFIED'}</option>
                <option value="NOT_VERIFIED">{t('fields.notVerified') || 'NOT_VERIFIED'}</option>
              </select>
            </Field>

            <Field label={t('fields.verification')}>
              <select
                className="input"
                value={form.verification}
                onChange={(e) => setForm((f) => ({ ...f, verification: e.target.value }))}
              >
                <option value="">{t('fields.selectOption')}</option>
                <option value="VERIFIED">{t('fields.verified') || 'VERIFIED'}</option>
                <option value="NOT_VERIFIED">{t('fields.notVerified') || 'NOT_VERIFIED'}</option>
              </select>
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
