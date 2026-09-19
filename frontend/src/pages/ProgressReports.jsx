import { useState } from 'react'
import { Pencil, Plus, Printer, Search, TrendingUp } from 'lucide-react'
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
import { buildProgressReportFormHtml, openPrintWindow } from '../utils/officialForms'
import { translateError } from '../utils/translateError'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

const APPROVAL_STATUS = ['pending', 'approved', 'rejected']

const EMPTY = { student_program_id: '', report_date: '', supervisor_opinion: '', approval_status: 'pending', remarks: '' }

export default function ProgressReports() {
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/progress-reports')
  const [form, setForm] = useState(EMPTY)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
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

  const canCreate = hasPermission('progress-report.create')
  const canUpdate = hasPermission('progress-report.update')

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
      report_date: row.report_date ? String(row.report_date).slice(0, 10) : '',
      supervisor_opinion: row.supervisor_opinion ?? '',
      approval_status: row.approval_status ?? 'pending',
      remarks: row.remarks ?? '',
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
      report_date: form.report_date,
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
        <span className="mx-auto block max-w-xs text-sm text-slate-600 dark:text-neutral-300">
          {row.student_program?.suggested_topic?.topic_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'research_type',
      header: t('fields.researchType'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-400">{row.research_type ?? '—'}</span>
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
        <span className="mx-auto block max-w-xs truncate text-sm text-slate-600 dark:text-neutral-400">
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
                className="search-input ps-9"
                aria-label={t('crud.search')}
              />
            </div>
            <div className="w-44">
              <Combobox
                options={[
                  { value: '', label: t('fields.approvalStatus') },
                  ...APPROVAL_STATUS.map((s) => ({ value: s, label: statusLabel[s] })),
                ]}
                value={crud.filters.approval_status ?? ''}
                onChange={(v) => crud.setFilter('approval_status', v)}
                placeholder={t('fields.approvalStatus')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.approvalStatus')}
                searchable={false}
              />
            </div>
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
        tableId="progress-reports"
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
            <Field label={t('fields.reportDate')} required>
              <DateField
                value={form.report_date}
                onChange={(v) => setForm((f) => ({ ...f, report_date: v }))}
                required
              />
            </Field>
          </div>
          <Field label={t('fields.supervisorOpinion')}>
            <textarea
              className="input min-h-20 resize-y"
              value={form.supervisor_opinion}
              onChange={(e) => setForm((f) => ({ ...f, supervisor_opinion: e.target.value }))}
            />
          </Field>
          {editing && (
            <Field label={t('fields.approvalStatus')}>
              <Combobox
                options={APPROVAL_STATUS.map((s) => ({ value: s, label: statusLabel[s] }))}
                value={form.approval_status}
                onChange={(v) => setForm((f) => ({ ...f, approval_status: v }))}
                placeholder={t('fields.approvalStatus')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.approvalStatus')}
                searchable={false}
              />
            </Field>
          )}
          <Field label={t('forms.progressReport.summaryTitle')}>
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
