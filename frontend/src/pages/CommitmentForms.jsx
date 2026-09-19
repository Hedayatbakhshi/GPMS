import { useState } from 'react'
import { BadgeCheck, Pencil, Plus, Printer, Search, Settings2, Trash2, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import ConfirmDialog from '../components/ConfirmDialog'
import DataTable from '../components/DataTable'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { openPrintWindow } from '../utils/officialForms'
import { buildCommitmentFormHtml, commitmentDocumentDefaults } from '../utils/commitmentFormPrint'
import { translateError } from '../utils/translateError'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

const EMPTY = { student_program_id: '', father_name: '', job_title: '', workplace: '', ministry: '', verified: false }

export default function CommitmentForms() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/commitment-forms')
  const [form, setForm] = useState(EMPTY)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})

  const canCreate = hasPermission('commitment.create')
  const canUpdate = hasPermission('commitment.update')
  const canManage = hasPermission('commitment.manage')

  // Manage Commitments — the editable تعهد نامه print document template.
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsForm, setSettingsForm] = useState(commitmentDocumentDefaults())
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsError, setSettingsError] = useState(null)

  async function openSettings() {
    setSettingsError(null)
    setSettingsForm(commitmentDocumentDefaults())
    setSettingsOpen(true)
    try {
      const res = await api('/commitment-documents')
      const saved = res.data ?? {}
      if (saved && typeof saved === 'object' && Object.keys(saved).length) {
        // Merge the saved row over the defaults, but never let a null DB
        // field wipe out the default text (e.g. clauses: null).
        setSettingsForm((prev) => {
          const merged = { ...prev, ...saved }
          if (!Array.isArray(merged.clauses) || merged.clauses.length === 0) merged.clauses = prev.clauses
          for (const key of ['title', 'ending', 'sig_line_1', 'sig_line_2', 'sig_date', 'note_title', 'note_body']) {
            if (merged[key] == null || String(merged[key]).trim() === '') merged[key] = prev[key]
          }
          return merged
        })
      }
    } catch {
      // defaults stay — editing is still possible
    }
  }

  function setClause(index, value) {
    setSettingsForm((f) => {
      const clauses = [...f.clauses]
      clauses[index] = value
      return { ...f, clauses }
    })
  }

  function addClause() {
    setSettingsForm((f) => ({ ...f, clauses: [...(f.clauses ?? []), ''] }))
  }

  function removeClause(index) {
    setSettingsForm((f) => ({ ...f, clauses: (f.clauses ?? []).filter((_, i) => i !== index) }))
  }

  async function saveSettings(e) {
    e.preventDefault()
    setSettingsSaving(true)
    setSettingsError(null)
    try {
      await api('/commitment-documents', {
        method: 'PUT',
        body: {
          title: settingsForm.title?.trim() || null,
          clauses: (settingsForm.clauses ?? []).filter((c) => (c ?? '').trim() !== ''),
          ending: settingsForm.ending?.trim() || null,
          sig_line_1: settingsForm.sig_line_1?.trim() || null,
          sig_line_2: settingsForm.sig_line_2?.trim() || null,
          sig_date: settingsForm.sig_date?.trim() || null,
          note_title: settingsForm.note_title?.trim() || null,
          note_body: settingsForm.note_body?.trim() || null,
        },
      })
      toast.success(t('crud.updated'))
      setSettingsOpen(false)
    } catch (err) {
      setSettingsError(translateError(err, t))
    } finally {
      setSettingsSaving(false)
    }
  }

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
    setFieldErrors({})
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
      const [res, doc] = await Promise.all([
        api(`/commitment-forms/${row.commitment_form_id}`),
        api('/commitment-documents').catch(() => ({ data: null })),
      ])
      const ok = openPrintWindow(buildCommitmentFormHtml(res.data, doc?.data, t, document.documentElement.dir))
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
              <p className="text-xs text-slate-500 dark:text-neutral-500">{s?.registration_number}</p>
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
          <Tooltip content={t('forms.print')}>
            <button
              onClick={() => printForm(row)}
              className="btn-ghost p-2"
              aria-label={t('forms.print')}
            >
              <Printer className="h-4 w-4" />
            </button>
          </Tooltip>
          {canUpdate && (
            <>
              <Tooltip content={t('crud.edit')}>
                <button
                  onClick={() => openEdit(row)}
                  className="btn-ghost p-2"
                  aria-label={t('crud.edit')}
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </Tooltip>
              <Tooltip content={t('crud.delete')}>
                <button
                  onClick={() => setDeleting(row)}
                  className="btn-ghost p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  aria-label={t('crud.delete')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Tooltip>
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
                className="search-input ps-9"
                aria-label={t('crud.search')}
              />
            </div>
            <div className="w-40">
              <Combobox
                options={[
                  { value: '', label: t('pages.commitmentForms.verified') },
                  { value: '1', label: t('pages.commitmentForms.verified') },
                  { value: '0', label: t('pages.commitmentForms.notVerified') },
                ]}
                value={crud.filters.verified ?? ''}
                onChange={(v) => crud.setFilter('verified', v)}
                placeholder={t('pages.commitmentForms.verified')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('pages.commitmentForms.verified')}
                searchable={false}
              />
            </div>
            {canManage && (
              <button onClick={openSettings} className="btn-primary">
                <Settings2 className="h-4 w-4" />
                {t('pages.commitmentForms.manage')}
              </button>
            )}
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
        refreshing={crud.refreshing}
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
            <Combobox
              options={[
                { value: '0', label: t('pages.commitmentForms.notVerified') },
                { value: '1', label: t('pages.commitmentForms.verified') },
              ]}
              value={form.verified ? '1' : '0'}
              onChange={(v) => setForm((f) => ({ ...f, verified: v === '1' }))}
              placeholder={t('pages.commitmentForms.verified')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('pages.commitmentForms.verified')}
              searchable={false}
            />
          </Field>
          <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            {t('pages.commitmentForms.snapshotHint')}
          </p>
        </form>
      </Modal>

      <Modal
        open={settingsOpen}
        onClose={() => !settingsSaving && setSettingsOpen(false)}
        title={t('pages.commitmentForms.manageTitle')}
        wide
        footer={
          <>
            <button onClick={() => setSettingsOpen(false)} disabled={settingsSaving} className="btn-ghost">
              {t('crud.cancel')}
            </button>
            <button onClick={saveSettings} disabled={settingsSaving} className="btn-primary">
              {settingsSaving ? t('crud.saving') : t('crud.save')}
            </button>
          </>
        }
      >
        <form onSubmit={saveSettings} className="space-y-4">
          <FormError message={settingsError} />
          <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            {t('pages.commitmentForms.manageHint')}
          </p>
          <Field label={t('pages.commitmentForms.documentTitle')}>
            <input
              className="input"
              value={settingsForm.title ?? ''}
              onChange={(e) => setSettingsForm((f) => ({ ...f, title: e.target.value }))}
            />
          </Field>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-neutral-200">
                {t('pages.commitmentForms.conditions')}
              </span>
              <Tooltip content={t('pages.commitmentForms.addCondition')}>
                <button type="button" onClick={addClause} disabled={!Array.isArray(settingsForm.clauses)} className="btn-ghost p-1.5" aria-label={t('pages.commitmentForms.addCondition')}>
                  <Plus className="h-4 w-4" />
                </button>
              </Tooltip>
            </div>
            {(settingsForm.clauses ?? []).map((clause, i) => (
              <div key={i} className="flex items-start gap-2">
                <textarea
                  className="input min-h-16 flex-1"
                  rows={2}
                  value={clause ?? ''}
                  onChange={(e) => setClause(i, e.target.value)}
                  placeholder={`${t('pages.commitmentForms.condition')} ${i + 1}`}
                />
                <Tooltip content={t('pages.commitmentForms.removeCondition')}>
                  <button
                    type="button"
                    onClick={() => removeClause(i)}
                    className="btn-ghost p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    aria-label={t('pages.commitmentForms.removeCondition')}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Tooltip>
              </div>
            ))}
          </div>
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
