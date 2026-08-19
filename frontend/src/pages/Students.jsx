import { useEffect, useRef, useState } from 'react'
import { Pencil, Plus, Search, Trash2, UserRound } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import useUnsavedChangesGuard, { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import { bulkDelete } from '../utils/bulkActions'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import CopyButton from '../components/CopyButton'
import { Field, FormError, PageHeader } from '../components/ui'

const EMPTY = { registration_number: '', name: '', father_name: '', last_name: '', contact_information: '', email: '' }

export default function Students() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/students')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const nameInputRef = useRef(null)

  // Focus the Name field when the modal opens so the user can start typing
  // immediately (the registration number is auto-generated, not typed).
  useEffect(() => {
    if (modalOpen) {
      nameInputRef.current?.focus()
    }
  }, [modalOpen])

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(dirty)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const canCreate = hasPermission('student.create')
  const canUpdate = hasPermission('student.update')
  const canDelete = hasPermission('student.delete')

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      registration_number: row.registration_number,
      name: row.name,
      father_name: row.father_name ?? '',
      last_name: row.last_name ?? '',
      contact_information: row.contact_information ?? '',
      email: row.email ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = { name: form.name, father_name: form.father_name || null, last_name: form.last_name || null, contact_information: form.contact_information || null, email: form.email || null }
    try {
      if (editing) {
        await crud.update(editing.student_id, payload)
        toast.success(t('crud.updated'))
      } else {
        await crud.create(payload)
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.student_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(err.message || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: t('fields.name'),
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <UserRound className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">{row.name}</p>
            {(row.father_name || row.last_name) && (
              <p className="text-xs text-slate-400 dark:text-neutral-500">
                {[row.father_name, row.last_name].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'registration_number',
      header: t('fields.registrationNumber'),
      render: (row) => (
        <span className="inline-flex items-center gap-1">
          <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
            {row.registration_number}
          </code>
          <CopyButton value={row.registration_number} />
        </span>
      ),
    },
    {
      key: 'contact',
      header: t('fields.contactInformation'),
      render: (row) => (
        <span className="text-sm text-slate-500 dark:text-neutral-400">
          {row.email || row.contact_information || '—'}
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
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setDeleting(row)}
              className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-xl dark:hover:bg-rose-950/40"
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
    <div>
      <PageHeader
        title={t('pages.students.title')}
        subtitle={t('pages.students.subtitle')}
        actions={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={crud.search}
                onChange={(e) => crud.setSearch(e.target.value)}
                placeholder={t('crud.search')}
                className="input ps-9 py-2 text-sm sm:w-56"
                aria-label={t('crud.search')}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.students.add')}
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
Students
        {...bulkDelete(crud, t, toast, 'student_id', canDelete, formatNumber)}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('pages.students.edit') : t('pages.students.add')}
        wide
        footer={
          <>
            <button onClick={() => setModalOpen(false)} disabled={saving} className="btn-ghost">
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
            <Field label={t('fields.registrationNumber')}>
              <div
                className="flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                aria-label={t('fields.registrationNumber')}
              >
                {editing ? form.registration_number : t('pages.students.autoNumberPlaceholder')}
              </div>
            </Field>
            <Field label={t('fields.name')} required>
              <input
                ref={nameInputRef}
                className="input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </Field>
            <Field label={t('fields.fatherName')}>
              <input
                className="input"
                value={form.father_name}
                onChange={(e) => setForm((f) => ({ ...f, father_name: e.target.value }))}
              />
            </Field>
            <Field label={t('fields.lastName')}>
              <input
                className="input"
                value={form.last_name}
                onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
              />
            </Field>
            <Field label={t('fields.contactInformation')}>
              <input
                className="input"
                value={form.contact_information}
                onChange={(e) => setForm((f) => ({ ...f, contact_information: e.target.value }))}
              />
            </Field>
            <Field label={t('fields.email')}>
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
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
        hint={t('pages.students.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {unsavedDialog}
    </div>
  )
}
