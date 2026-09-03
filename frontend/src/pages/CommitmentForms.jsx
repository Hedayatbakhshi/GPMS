import { useEffect, useState } from 'react'
import { BadgeCheck, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import ConfirmDialog from '../components/ConfirmDialog'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader } from '../components/ui'
import { openPrintWindow } from '../utils/officialForms'
import { buildCommitmentFormHtml } from '../utils/commitmentFormPrint'
import { translateError } from '../utils/translateError'

const EMPTY = { student_program_id: '', father_name: '', job_title: '', workplace: '', ministry: '', verified: false }

export default function CommitmentForms() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/commitment-forms')
  const [programs, setPrograms] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('commitment.create')
  const canUpdate = hasPermission('commitment.update')

  useEffect(() => {
    api('/student-programs?per_page=500')
      .then((res) => setPrograms(res.data.data ?? []))
      .catch(() => {})
  }, [])

  // The pledge details are read-only and always come from the linked student
  // record — the form filler only picks the student program.
  const selectedProgram = programs.find((p) => String(p.student_program_id) === String(form.student_program_id))
  const selectedStudent = selectedProgram?.student
  const readOnly = {
    father_name: selectedStudent?.father_name ?? '',
    job_title: selectedStudent?.job_title ?? '',
    workplace: selectedStudent?.workplace ?? '',
    ministry: selectedStudent?.ministry ?? '',
  }
  const showValue = (v) => (v && v.trim() ? v : '—')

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
      father_name: row.father_name ?? '',
      job_title: row.job_title ?? '',
      workplace: row.workplace ?? '',
      ministry: row.ministry ?? '',
      verified: Boolean(row.verified),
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
      father_name: form.father_name || null,
      job_title: form.job_title || null,
      workplace: form.workplace || null,
      ministry: form.ministry || null,
      verified: Boolean(form.verified),
    }
    try {
      if (editing) {
        await crud.update(editing.commitment_form_id, payload)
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
      await crud.remove(deleting.commitment_form_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setDeleteBusy(false)
    }
  }

  // Print the official تعهد نامه document for this record.
  async function printForm(row) {
    try {
      const res = await api(`/commitment-forms/${row.commitment_form_id}`)
      const ok = openPrintWindow(buildCommitmentFormHtml(res.data, t, document.documentElement.dir))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(translateError(err, t))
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
              <BadgeCheck className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
              <p className="text-xs text-slate-400 dark:text-neutral-500">{s?.registration_number}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'degree',
      header: t('fields.degree'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.student_program?.degree?.degree_name ?? '—'}</span>,
    },
    {
      key: 'father',
      header: t('fields.fatherName'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.father_name ?? '—'}</span>,
    },
    {
      key: 'verified',
      header: t('pages.commitmentForms.verified'),
      className: 'text-center',
      render: (row) => (
        <span
          className={`badge ${
            row.verified
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
              : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${row.verified ? 'bg-emerald-500' : 'bg-slate-400'}`} />
          {row.verified ? t('pages.commitmentForms.verified') : t('pages.commitmentForms.notVerified')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-24 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <button
            onClick={() => printForm(row)}
            className="btn-ghost p-2"
            aria-label={t('forms.print')}
            title={t('forms.print')}
          >
            <Printer className="h-4 w-4" />
          </button>
          {canUpdate && (
            <>
              <button
                onClick={() => openEdit(row)}
                className="btn-ghost p-2"
                aria-label={t('crud.edit')}
                title={t('crud.edit')}
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => setDeleting(row)}
                className="btn-ghost p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                aria-label={t('crud.delete')}
                title={t('crud.delete')}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.commitmentForms.title')}
        subtitle={t('pages.commitmentForms.subtitle')}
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
              value={crud.filters.verified ?? ''}
              onChange={(e) => crud.setFilter('verified', e.target.value)}
              aria-label={t('pages.commitmentForms.verified')}
            >
              <option value="">{t('pages.commitmentForms.verified')}</option>
              <option value="1">{t('pages.commitmentForms.verified')}</option>
              <option value="0">{t('pages.commitmentForms.notVerified')}</option>
            </select>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.commitmentForms.add')}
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
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        rowKey="commitment_form_id"
        tableId="commitment-forms"
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.commitmentForms.edit') : t('pages.commitmentForms.add')}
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
            <Field label={t('fields.degree')}>
              <input
                className="input"
                value={selectedProgram?.degree?.degree_name ?? editing?.student_program?.degree?.degree_name ?? ''}
                disabled
                aria-readonly
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.fatherName')}>
              <input className="input" value={showValue(readOnly.father_name)} disabled aria-readonly />
            </Field>
            <Field label={t('fields.jobTitle')}>
              <input className="input" value={showValue(readOnly.job_title)} disabled aria-readonly />
            </Field>
            <Field label={t('fields.workplace')}>
              <input className="input" value={showValue(readOnly.workplace)} disabled aria-readonly />
            </Field>
            <Field label={t('fields.ministry')}>
              <input className="input" value={showValue(readOnly.ministry)} disabled aria-readonly />
            </Field>
          </div>
          <Field label={t('pages.commitmentForms.verified')}>
            <select
              className="input"
              value={form.verified ? '1' : '0'}
              onChange={(e) => setForm((f) => ({ ...f, verified: e.target.value === '1' }))}
            >
              <option value="0">{t('pages.commitmentForms.notVerified')}</option>
              <option value="1">{t('pages.commitmentForms.verified')}</option>
            </select>
          </Field>
          <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            {t('pages.commitmentForms.snapshotHint')}
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.commitmentForms.deleteHint')}
      />

      {dirtyCloseDialog}
    </div>
  )
}
