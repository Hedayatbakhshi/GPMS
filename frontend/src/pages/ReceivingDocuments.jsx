import { useState } from 'react'
import { FileUp, Inbox, Pencil, Plus, Search, Printer } from 'lucide-react'
import { apiOptions, apiUpload, downloadFile } from '../api/client'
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
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'
import { buildReceivingDocumentPrintHtml, openPrintWindow } from '../utils/receivingDocumentsPrint'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { student_program_id: '', teacher_id: '', file: null, received_date: '', remarks: '' }

export default function ReceivingDocuments() {
  const { t , formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/receiving-documents')
  const { env: programsEnv } = useOptions('/student-programs?lite=1&per_page=500')
  const { env: teachersEnv } = useOptions('/supervisor-teachers?per_page=500')
  const programs = programsEnv?.data?.data ?? []
  const teachers = teachersEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('receiving-document.create')
  const canUpdate = hasPermission('receiving-document.update')
  const canView = hasPermission('receiving-document.view')

  async function handleDownload(row) {
    try {
      const original = String(row.file_path).split('/').pop()
      await downloadFile(`/receiving-documents/${row.receiving_document_id}/download`, original || `receiving-document-${row.receiving_document_id}`)
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  async function printDocument(row) {
    try {
      const res = await apiOptions(`/receiving-documents/${row.receiving_document_id}`)
      const html = buildReceivingDocumentPrintHtml(res.data)
      const ok = openPrintWindow(html)
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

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
      teacher_id: row.teacher_id ?? '',
      file: null,
      received_date: row.received_date ? String(row.received_date).slice(0, 10) : '',
      remarks: row.remarks ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  // موضوع پیشنهادی comes from the student program (FK) — shown read-only.
  const selectedProgram = programs.find((p) => String(p.student_program_id) === String(form.student_program_id))
  const selectedTopic = selectedProgram?.suggested_topic?.topic_name ?? ''

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.receiving_document_id, {
          teacher_id: form.teacher_id ? Number(form.teacher_id) : null,
          received_date: form.received_date || null,
          remarks: form.remarks || null,
        })
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } else {
        const fd = new FormData()
        fd.append('student_program_id', String(form.student_program_id))
        if (form.teacher_id) fd.append('teacher_id', String(form.teacher_id))
        if (form.received_date) fd.append('received_date', form.received_date)
        if (form.remarks) fd.append('remarks', form.remarks)
        if (form.file) fd.append('file', form.file)
        await apiUpload('/receiving-documents', fd)
        toast.success(t('crud.created'))
        await crud.reload()
        setModalOpen(false)
      }
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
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
              <Inbox className="h-4.5 w-4.5" />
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
      key: 'teacher',
      header: t('fields.supervisorTeacher'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.teacher?.name ?? '—'}</span>,
    },
    {
      key: 'file',
      header: t('fields.file'),
      className: 'text-center',
      render: (row) =>
        row.file_path ? (
          <button
            type="button"
            onClick={() => handleDownload(row)}
            disabled={!canView}
            className="badge cursor-pointer bg-brand-50 text-brand-700 transition hover:bg-brand-100 disabled:cursor-default disabled:opacity-60 dark:bg-brand-950/60 dark:text-brand-300 dark:hover:bg-brand-950/80"
          >
            <FileUp className="h-3 w-3" />
            {String(row.file_path).split('/').pop()} ↓
          </button>
        ) : (
          <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
        ),
    },
    {
      key: 'date',
      header: t('fields.receivedDate'),
      className: 'text-center',
      render: (row) => (
        <span className="text-xs text-slate-600 dark:text-neutral-400">
          {formatDate(row.received_date)}
        </span>
      ),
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
          {canView && (
            <Tooltip content={t('crud.print')}>
              <button onClick={() => printDocument(row)} className="btn-ghost p-2" aria-label={t('crud.print')}>
                <Printer className="h-4 w-4" />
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
        title={t('pages.receivingDocuments.title')}
        subtitle={t('pages.receivingDocuments.subtitle')}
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
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.receivingDocuments.add')}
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
        title={editing ? t('pages.receivingDocuments.edit') : t('pages.receivingDocuments.add')}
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
            <Field label={t('fields.supervisorTeacher')}>
              <select
                className="input"
                value={form.teacher_id}
                onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))}
              >
                <option value="">{t('fields.selectSupervisor')}</option>
                {teachers.map((x) => (
                  <option key={x.supervisor_teacher_id} value={x.supervisor_teacher_id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('fields.receivedDate')}>
              <DateField
                value={form.received_date}
                onChange={(v) => setForm((f) => ({ ...f, received_date: v }))}
              />
            </Field>
            {!editing && (
              <Field label={t('fields.file')}>
                <input
                  type="file"
                  accept="application/pdf,.doc,.docx"
                  className="input py-1.5 text-sm"
                  onChange={(e) => setForm((f) => ({ ...f, file: e.target.files?.[0] ?? null }))}
                />
              </Field>
            )}
          </div>
          <Field label={t('fields.suggestedTopic')}>
            <input className="input" value={selectedTopic} disabled aria-readonly />
          </Field>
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
