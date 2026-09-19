import { useEffect, useState } from 'react'
import { Landmark, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import { bulkDelete } from '../utils/bulkActions'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader, StatusBadge } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'

export default function Faculties() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/faculties')
  const [universities, setUniversities] = useState([])

  useEffect(() => {
    api('/universities?per_page=100')
      .then((res) => setUniversities(res.data.data ?? []))
      .catch(() => {})
  }, [])

  const [form, setForm] = useState({ university_id: '', faculty_name: '', status: 'active' })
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

  const canCreate = hasPermission('faculty.create')
  const canUpdate = hasPermission('faculty.update')
  const canDelete = hasPermission('faculty.delete')

  function openCreate() {
    setEditing(null)
    setForm({ university_id: universities[0]?.university_id ?? '', faculty_name: '', status: 'active' })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ university_id: row.university_id, faculty_name: row.faculty_name, status: row.status })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function handleSave(e) {
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!editing && !form.university_id) {
      setFieldErrors({ university_id: t('validation.required') })
      return
    }
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.faculty_id, { faculty_name: form.faculty_name, status: form.status })
        toast.success(t('crud.updated'))
      } else {
        await crud.create(form)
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
      await crud.remove(deleting.faculty_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t) || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: t('fields.facultyName'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
            <Landmark className="h-4.5 w-4.5" />
          </span>
          <p className="font-semibold text-slate-900 dark:text-white">{row.faculty_name}</p>
        </div>
      ),
    },
    {
      key: 'university',
      header: t('fields.university'),
      className: 'text-center',
      render: (row) => <span className="text-slate-600 dark:text-neutral-400">{row.university?.university_name ?? '—'}</span>,
    },
    { key: 'status', header: t('fields.status'), className: 'text-center', render: (row) => <StatusBadge status={row.status} /> },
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
                className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40"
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
        title={t('pages.faculties.title')}
        subtitle={t('pages.faculties.subtitle')}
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
                  { value: '', label: t('fields.university') },
                  ...universities.map((u) => ({
                    value: String(u.university_id),
                    label: u.university_name,
                  })),
                ]}
                value={crud.filters.university_id ?? ''}
                onChange={(v) => crud.setFilter('university_id', v)}
                placeholder={t('fields.university')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.university')}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.faculties.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="faculties"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        {...bulkDelete(crud, t, toast, 'faculty_id', canDelete, formatNumber)}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.faculties.edit') : t('pages.faculties.add')}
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
          {!editing && (
            <Field label={t('fields.university')} required error={fieldErrors.university_id}>
              <Combobox
                options={universities.map((u) => ({
                  value: String(u.university_id),
                  label: u.university_name,
                }))}
                value={form.university_id}
                onChange={(v) => {
                  setForm((f) => ({ ...f, university_id: v }))
                  setFieldErrors((fe) => ({ ...fe, university_id: undefined }))
                }}
                placeholder={t('fields.selectUniversity')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.university')}
                invalid={Boolean(fieldErrors.university_id)}
              />
            </Field>
          )}
          <Field label={t('fields.facultyName')} required>
            <input
              className="input"
              value={form.faculty_name}
              onChange={(e) => setForm((f) => ({ ...f, faculty_name: e.target.value }))}
              required
            />
          </Field>
          <Field label={t('fields.status')}>
            <Combobox
              options={[
                { value: 'active', label: t('fields.active') },
                { value: 'inactive', label: t('fields.inactive') },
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
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.faculties.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
