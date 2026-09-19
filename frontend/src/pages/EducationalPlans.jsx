import { useState } from 'react'
import { BookOpen, Pencil, Plus, Search } from 'lucide-react'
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
import { Combobox } from '../components/ui/combobox'
import { degreeLabel } from '../utils/degrees'
import { translateError } from '../utils/translateError'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { department_id: '', degree_id: '', plan_name: '', approval_date: '' }

export default function EducationalPlans() {
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/educational-plans')
  const { env: departmentsEnv } = useOptions('/departments?per_page=500')
  const { env: degreesEnv } = useOptions('/degrees?per_page=500')
  const departments = departmentsEnv?.data?.data ?? []
  const degrees = degreesEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for the comboboxes: the trigger is a button, so the
  // browser's native `required` validation can't fire for them.
  const [fieldErrors, setFieldErrors] = useState({})

  const canCreate = hasPermission('educational-plan.create')
  const canUpdate = hasPermission('educational-plan.update')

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
      department_id: row.department_id,
      degree_id: row.degree_id,
      plan_name: row.plan_name,
      approval_date: row.approval_date ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = {
      department_id: Number(form.department_id),
      degree_id: Number(form.degree_id),
      plan_name: form.plan_name,
      approval_date: form.approval_date || null,
    }
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate them here and surface the message under the field.
    const missing = ['department_id', 'degree_id'].filter((k) => !form[k])
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, t('validation.required')])))
      return
    }
    try {
      if (editing) {
        // Update endpoint only accepts plan_name / approval_date.
        await crud.update(editing.educational_plan_id, { plan_name: form.plan_name, approval_date: payload.approval_date })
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
      key: 'plan',
      header: t('fields.planName'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <BookOpen className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">{row.plan_name}</p>
            {row.approval_date && (
              <p className="text-xs text-slate-500 dark:text-neutral-500">
                {t('fields.approvalDate')}: {formatDate(row.approval_date)}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      header: t('fields.department'),
      className: 'text-center',
      render: (row) => <span className="text-slate-600 dark:text-neutral-400">{row.department?.department_name ?? '—'}</span>,
    },
    {
      key: 'degree',
      header: t('fields.degree'),
      className: 'text-center',
      render: (row) => <span className="text-slate-600 dark:text-neutral-400">{degreeLabel(row.degree, t)}</span>,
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
        title={t('pages.educationalPlans.title')}
        subtitle={t('pages.educationalPlans.subtitle')}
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
                  { value: '', label: t('fields.department') },
                  ...departments.map((d) => ({
                    value: String(d.department_id),
                    label: d.department_name,
                  })),
                ]}
                value={crud.filters.department_id ?? ''}
                onChange={(v) => crud.setFilter('department_id', v)}
                placeholder={t('fields.department')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.department')}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.educationalPlans.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="educational-plans"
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
        title={editing ? t('pages.educationalPlans.edit') : t('pages.educationalPlans.add')}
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
          <Field label={t('fields.planName')} required>
            <input
              className="input"
              value={form.plan_name}
              onChange={(e) => setForm((f) => ({ ...f, plan_name: e.target.value }))}
              required
            />
          </Field>
          {!editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('fields.department')} required error={fieldErrors.department_id}>
                <Combobox
                  options={departments.map((d) => ({
                    value: String(d.department_id),
                    label: d.department_name,
                  }))}
                  value={form.department_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, department_id: v }))
                    setFieldErrors((fe) => ({ ...fe, department_id: undefined }))
                  }}
                  placeholder={t('fields.selectDepartment')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.department')}
                />
              </Field>
              <Field label={t('fields.degree')} required error={fieldErrors.degree_id}>
                <Combobox
                  options={degrees.map((d) => ({
                    value: String(d.degree_id),
                    label: degreeLabel(d, t),
                  }))}
                  value={form.degree_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, degree_id: v }))
                    setFieldErrors((fe) => ({ ...fe, degree_id: undefined }))
                  }}
                  placeholder={t('fields.selectDegree')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.degree')}
                  searchable={false}
                />
              </Field>
            </div>
          )}
          {editing && (
            <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
              {t('fields.department')}: {editing.department?.department_name ?? '—'} · {t('fields.degree')}: {degreeLabel(editing.degree, t)}
            </p>
          )}
          <Field label={t('fields.approvalDate')}>
            <DateField
              value={form.approval_date}
              onChange={(v) => setForm((f) => ({ ...f, approval_date: v }))}
            />
          </Field>
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
