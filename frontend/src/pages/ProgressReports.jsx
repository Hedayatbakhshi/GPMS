import { useEffect, useState } from 'react'
import { Pencil, Plus, Printer, Search, TrendingUp } from 'lucide-react'
import { api, apiOptions } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader, WorkflowStatusBadge } from '../components/ui'
import { buildProgressReportFormHtml, openPrintWindow } from '../utils/officialForms'
import { translateError } from '../utils/translateError'

const APPROVAL_STATUS = ['pending', 'approved', 'rejected']

const EMPTY = { student_program_id: '', report_date: '', research_type: '', supervisor_opinion: '', approval_status: 'pending', remarks: '' }

export default function ProgressReports() {
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/progress-reports')
  const [programs, setPrograms] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('progress-report.create')
  const canUpdate = hasPermission('progress-report.update')

  useEffect(() => {
    apiOptions('/student-programs?lite=1&per_page=500').then((res) => setPrograms(res.data.data ?? [])).catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      student_program_id: row.student_program_id,
      report_date: row.report_date ? String(row.report_date).slice(0, 10) : '',
      research_type: row.research_type ?? '',
      supervisor_opinion: row.supervisor_opinion ?? '',
      approval_status: row.approval_status ?? 'pending',
      remarks: row.remarks ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = {
      student_program_id: Number(form.student_program_id),
      report_date: form.report_date,
      research_type: form.research_type || null,
      supervisor_opinion: form.supervisor_opinion || null,
      remarks: form.remarks || null,
    }
    try {
      if (editing) {
        await crud.update(editing.progress_report_id, {
          ...payload,
          approval_status: form.approval_status,
        })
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

  // موضوع پیشنهادی comes from the student program (FK) — shown read-only.
  const selectedProgram = programs.find((p) => String(p.student_program_id) === String(form.student_program_id))
  const selectedTopic = selectedProgram?.suggested_topic?.topic_name ?? ''

  async function printOfficialForm(row) {
    try {
      const res = await api(`/progress-reports/${row.progress_report_id}`)
      const ok = openPrintWindow(buildProgressReportFormHtml(res.data, t, document.documentElement.dir, formatDate))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  const statusLabel = {
    pending: t('fields.statusPending'),
    approved: t('fields.statusApproved'),
    rejected: t('fields.statusRejected'),
  }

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
              <TrendingUp className="h-4.5 w-4.5" />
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
      key: 'date',
      header: t('fields.reportDate'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-300">
          {formatDate(row.report_date)}
        </span>
      ),
    },
    {
      key: 'opinion',
      header: t('fields.supervisorOpinion'),
      className: 'text-center',
      render: (row) => (
        <span className="block max-w-xs truncate text-sm text-slate-600 dark:text-neutral-400">
          {row.supervisor_opinion || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('fields.approvalStatus'),
      className: 'text-center',
      render: (row) => <WorkflowStatusBadge status={row.approval_status} />,
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-24 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <button
            onClick={() => printOfficialForm(row)}
            className="btn-ghost p-2"
            aria-label={t('forms.print')}
            title={t('forms.print')}
          >
            <Printer className="h-4 w-4" />
          </button>
          {canUpdate && (
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.progressReports.title')}
        subtitle={t('pages.progressReports.subtitle')}
        actions={
          <>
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
            <select
              className="input w-auto py-2 text-sm"
              value={crud.filters.approval_status ?? ''}
              onChange={(e) => crud.setFilter('approval_status', e.target.value)}
              aria-label={t('fields.approvalStatus')}
            >
              <option value="">{t('fields.approvalStatus')}</option>
              {APPROVAL_STATUS.map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s]}
                </option>
              ))}
            </select>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.progressReports.add')}
              </button>
            )}
          </>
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

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.progressReports.edit') : t('pages.progressReports.add')}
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
            <Field label={t('fields.studentProgram')} required>
              <select
                className="input"
                value={form.student_program_id}
                onChange={(e) => setForm((f) => ({ ...f, student_program_id: e.target.value }))}
                required
                disabled={Boolean(editing)}
              >
                <option value="">{t('fields.selectStudentProgram')}</option>
                {programs.map((p) => (
                  <option key={p.student_program_id} value={p.student_program_id}>
                    {p.student?.name} — {p.student?.registration_number}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('fields.reportDate')} required>
              <DateField
                value={form.report_date}
                onChange={(v) => setForm((f) => ({ ...f, report_date: v }))}
                required
              />
            </Field>
          </div>
          <Field label={t('fields.suggestedTopic')}>
            <input className="input" value={selectedTopic} disabled aria-readonly />
          </Field>
          <Field label={t('fields.researchType')}>
            <select
              className="input"
              value={form.research_type}
              onChange={(e) => setForm((f) => ({ ...f, research_type: e.target.value }))}
            >
              <option value="">{t('fields.selectOption')}</option>
              <option value="بنیادی">{t('fields.researchType.bonyadi')}</option>
              <option value="کاربردی">{t('fields.researchType.karborodi')}</option>
              <option value="توسعه یی">{t('fields.researchType.toseeiyi')}</option>
            </select>
          </Field>
          <Field label={t('fields.supervisorOpinion')}>
            <textarea
              className="input min-h-20 resize-y"
              value={form.supervisor_opinion}
              onChange={(e) => setForm((f) => ({ ...f, supervisor_opinion: e.target.value }))}
            />
          </Field>
          {editing && (
            <Field label={t('fields.approvalStatus')}>
              <select
                className="input"
                value={form.approval_status}
                onChange={(e) => setForm((f) => ({ ...f, approval_status: e.target.value }))}
              >
                {APPROVAL_STATUS.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel[s]}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t('fields.remarks')}>
            <textarea
              className="input min-h-20 resize-y"
              value={form.remarks}
              onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
