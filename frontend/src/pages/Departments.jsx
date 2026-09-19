import { useEffect, useState } from 'react'
import { Building2, Pencil, Plus, Search, Trash2 } from 'lucide-react'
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

export default function Departments() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/departments')
  const [faculties, setFaculties] = useState([])

  useEffect(() => {
    api('/faculties?per_page=100')
      .then((res) => setFaculties(res.data.data ?? []))
      .catch(() => {})
  }, [])

  const [form, setForm] = useState({ faculty_id: '', department_name: '', status: 'active' })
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

  const canCreate = hasPermission('department.create')
  const canUpdate = hasPermission('department.update')
  const canDelete = hasPermission('department.delete')

  function openCreate() {
    setEditing(null)
    setForm({ faculty_id: faculties[0]?.faculty_id ?? '', department_name: '', status: 'active' })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ faculty_id: row.faculty_id, department_name: row.department_name, status: row.status })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function handleSave(e) {
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!editing && !form.faculty_id) {
      setFieldErrors({ faculty_id: t('validation.required') })
      return
    }
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.department_id, { department_name: form.department_name, status: form.status })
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
      await crud.remove(deleting.department_id)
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
      header: t('fields.departmentName'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Building2 className="h-4.5 w-4.5" />
          </span>
          <p className="font-semibold text-slate-900 dark:text-white">{row.department_name}</p>
        </div>
      ),
    },
    {
      key: 'faculty',
      header: t('fields.faculty'),
      className: 'text-center',
      render: (row) => <span className="text-slate-600 dark:text-neutral-400">{row.faculty?.faculty_name ?? '—'}</span>,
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
        title={t('pages.departments.title')}
        subtitle={t('pages.departments.subtitle')}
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
                  { value: '', label: t('fields.faculty') },
                  ...faculties.map((f) => ({
                    value: String(f.faculty_id),
                    label: f.faculty_name,
                  })),
                ]}
                value={crud.filters.faculty_id ?? ''}
                onChange={(v) => crud.setFilter('faculty_id', v)}
                placeholder={t('fields.faculty')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.faculty')}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.departments.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="departments"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        {...bulkDelete(crud, t, toast, 'department_id', canDelete, formatNumber)}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.departments.edit') : t('pages.departments.add')}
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
            <Field label={t('fields.faculty')} required error={fieldErrors.faculty_id}>
              <Combobox
                options={faculties.map((f) => ({
                  value: String(f.faculty_id),
                  label: f.faculty_name,
                }))}
                value={form.faculty_id}
                onChange={(v) => {
                  setForm((f) => ({ ...f, faculty_id: v }))
                  setFieldErrors((fe) => ({ ...fe, faculty_id: undefined }))
                }}
                placeholder={t('fields.selectFaculty')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.faculty')}
                invalid={Boolean(fieldErrors.faculty_id)}
              />
            </Field>
          )}
          <Field label={t('fields.departmentName')} required>
            <input
              className="input"
              value={form.department_name}
              onChange={(e) => setForm((f) => ({ ...f, department_name: e.target.value }))}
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
        hint={t('pages.departments.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
