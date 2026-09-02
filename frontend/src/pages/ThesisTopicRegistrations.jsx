import { useState } from 'react'
import { Pencil, Plus, ScrollText, Search, Trash2 } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { Field, FormError, PageHeader } from '../components/ui'

const EMPTY = { thesis_topic: '', remark: 'not_approved' }

export default function ThesisTopicRegistrations() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/thesis-topic-registrations')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('thesis-topic-registration.create')
  const canUpdate = hasPermission('thesis-topic-registration.update')
  const canDelete = hasPermission('thesis-topic-registration.delete')

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      thesis_topic: row.thesis_topic,
      remark: row.remark,
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.thesis_topic_registration_id, { thesis_topic: form.thesis_topic, remark: form.remark })
        toast.success(t('crud.updated'))
      } else {
        await crud.create({ thesis_topic: form.thesis_topic, remark: form.remark })
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
    } catch (err) {
      const msg = err.message
      const translated = msg?.startsWith('errors.') ? t(msg) : msg
      setFormError(translated || msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.thesis_topic_registration_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      const msg = err.message
      const translated = msg?.startsWith('errors.') ? t(msg) : msg
      toast.error(translated || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns = [
    {
      key: 'thesis_topic',
      header: t('fields.thesisTopic'),
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <ScrollText className="h-4.5 w-4.5" />
          </span>
          <p className="truncate font-semibold text-slate-900 dark:text-white">{row.thesis_topic}</p>
        </div>
      ),
    },
    {
      key: 'remark',
      header: t('fields.remark'),
      render: (row) => (
        <span className={`badge ${row.remark === 'approved' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'}`}>
          {row.remark === 'approved' ? t('fields.approved') : t('fields.notApproved')}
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
            <button onClick={() => setDeleting(row)} className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40" aria-label={t('crud.delete')} title={t('crud.delete')}>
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
        title={t('pages.thesisTopicRegistrations.title')}
        subtitle={t('pages.thesisTopicRegistrations.subtitle')}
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
                {t('pages.thesisTopicRegistrations.add')}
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
        {...({ bulkDelete: undefined })}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.thesisTopicRegistrations.edit') : t('pages.thesisTopicRegistrations.add')}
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
          <Field label={t('fields.thesisTopic')} required>
            <input
              className="input"
              value={form.thesis_topic}
              onChange={(e) => setForm((f) => ({ ...f, thesis_topic: e.target.value }))}
              required
              maxLength={300}
            />
          </Field>
          <Field label={t('fields.remark')}>
            <select
              className="input"
              value={form.remark}
              onChange={(e) => setForm((f) => ({ ...f, remark: e.target.value }))}
            >
              <option value="not_approved">{t('fields.notApproved')}</option>
              <option value="approved">{t('fields.approved')}</option>
            </select>
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('crud.confirmDeleteHint')}
      />

      {dirtyCloseDialog}
    </div>
  )
}
