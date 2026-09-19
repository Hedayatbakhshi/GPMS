import { useState } from 'react'
import { GraduationCap, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import { bulkDelete } from '../utils/bulkActions'
import { degreeLabel } from '../utils/degrees'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'

const EMPTY = { level: '', description: '' }

export default function Degrees() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/degrees')
  const [form, setForm] = useState(EMPTY)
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

  const canCreate = hasPermission('degree.create')
  const canUpdate = hasPermission('degree.update')
  const canDelete = hasPermission('degree.delete')

  // Names are stored canonically in the DB; show them localized.
  const degreeName = (row) => degreeLabel(row, t)

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ level: row.level ?? 'masters', description: row.description ?? '' })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!form.level) {
      setFieldErrors({ level: t('validation.required') })
      setSaving(false)
      return
    }
    try {
      if (editing) {
        await crud.update(editing.degree_id, form)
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
      await crud.remove(deleting.degree_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: t('fields.degree'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <GraduationCap className="h-4.5 w-4.5" />
          </span>
          <p className="font-semibold text-slate-900 dark:text-white">{degreeName(row)}</p>
        </div>
      ),
    },
    {
      key: 'description',
      header: t('fields.description'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.description || '—'}</span>,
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
    <div>
      <PageHeader
        title={t('pages.degrees.title')}
        subtitle={t('pages.degrees.subtitle')}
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
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.degrees.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="degrees"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        {...bulkDelete(crud, t, toast, 'degree_id', canDelete, formatNumber)}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.degrees.edit') : t('pages.degrees.add')}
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
          <Field label={t('fields.degree')} required error={fieldErrors.level}>
            <Combobox
              options={[
                { value: 'masters', label: t('fields.levelMasters') },
                { value: 'phd', label: t('fields.levelPhd') },
              ]}
              value={form.level}
              onChange={(v) => {
                setForm((f) => ({ ...f, level: v }))
                setFieldErrors((fe) => ({ ...fe, level: undefined }))
              }}
              placeholder={t('fields.selectDegree')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('fields.degree')}
              searchable={false}
              disabled={Boolean(editing) && !canUpdate}
            />
          </Field>
          <Field label={t('fields.description')}>
            <textarea
              className="input min-h-20 resize-y"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.degrees.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
