import { useState } from 'react'
import { BookOpen, Pencil, Plus, Users } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { educational_plan_id: '', class_name: '', year: '' }

export default function Classes() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/classes')
  const { env: plansEnv } = useOptions('/educational-plans?per_page=500')
  const plans = plansEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('class.create')
  const canUpdate = hasPermission('class.update')

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ educational_plan_id: row.educational_plan_id, class_name: row.class_name, year: String(row.year ?? 1) })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = { class_name: form.class_name, educational_plan_id: Number(form.educational_plan_id), year: Number(form.year) }
    try {
      if (editing) {
        await crud.update(editing.class_id, { class_name: form.class_name, year: Number(form.year) })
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

  const columns = [
    {
      key: 'name',
      header: t('fields.className'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <Users className="h-4.5 w-4.5" />
          </span>
          <p className="font-semibold text-slate-900 dark:text-white">{row.class_name}</p>
        </div>
      ),
    },
    {
      key: 'year',
      header: t('fields.year'),
      className: 'text-center',
      render: (row) => (
        <span className="badge bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
          {Number(row.year) === 2 ? t('fields.secondYear') : t('fields.firstYear')}
        </span>
      ),
    },
    {
      key: 'plan',
      header: t('fields.educationalPlan'),
      className: 'text-center',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-neutral-300">
          <BookOpen className="h-3.5 w-3.5 text-slate-400" />
          {row.educational_plan?.plan_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-20 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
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
        title={t('pages.classes.title')}
        subtitle={t('pages.classes.subtitle')}
        actions={
          <>
            <select
              className="input w-auto py-2 text-sm"
              value={crud.filters.educational_plan_id ?? ''}
              onChange={(e) => crud.setFilter('educational_plan_id', e.target.value)}
              aria-label={t('fields.educationalPlan')}
            >
              <option value="">{t('fields.educationalPlan')}</option>
              {plans.map((p) => (
                <option key={p.educational_plan_id} value={p.educational_plan_id}>
                  {p.plan_name}
                </option>
              ))}
            </select>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.classes.add')}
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
        title={editing ? t('pages.classes.edit') : t('pages.classes.add')}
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
          <Field label={t('fields.educationalPlan')} required>
            <select
              className="input"
              value={form.educational_plan_id}
              onChange={(e) => setForm((f) => ({ ...f, educational_plan_id: e.target.value }))}
              required
              disabled={Boolean(editing)}
            >
              <option value="">{t('fields.selectPlan')}</option>
              {plans.map((p) => (
                <option key={p.educational_plan_id} value={p.educational_plan_id}>
                  {p.plan_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('fields.className')} required>
            <input
              className="input"
              value={form.class_name}
              onChange={(e) => setForm((f) => ({ ...f, class_name: e.target.value }))}
              required
            />
          </Field>
          <Field label={t('fields.year')} required>
            <select
              className="input"
              value={form.year}
              onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
              required
            >
              <option value="">{t('fields.selectYear')}</option>
              <option value="1">{t('fields.firstYear')}</option>
              <option value="2">{t('fields.secondYear')}</option>
            </select>
          </Field>
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
