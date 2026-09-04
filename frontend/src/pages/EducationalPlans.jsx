import { useEffect, useState } from 'react'
import { BookOpen, Pencil, Plus, Search } from 'lucide-react'
import { apiOptions } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader } from '../components/ui'
import { degreeLabel } from '../utils/degrees'
import { translateError } from '../utils/translateError'

const EMPTY = { department_id: '', degree_id: '', plan_name: '', approval_date: '' }

export default function EducationalPlans() {
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/educational-plans')
  const [departments, setDepartments] = useState([])
  const [degrees, setDegrees] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('educational-plan.create')
  const canUpdate = hasPermission('educational-plan.update')

  useEffect(() => {
    apiOptions('/departments?per_page=500').then((res) => setDepartments(res.data.data ?? [])).catch(() => {})
    apiOptions('/degrees?per_page=500').then((res) => setDegrees(res.data.data ?? [])).catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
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
              <p className="text-xs text-slate-400 dark:text-neutral-500">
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
      render: (row) => <span className="text-slate-500 dark:text-neutral-400">{row.department?.department_name ?? '—'}</span>,
    },
    {
      key: 'degree',
      header: t('fields.degree'),
      className: 'text-center',
      render: (row) => <span className="text-slate-500 dark:text-neutral-400">{degreeLabel(row.degree, t)}</span>,
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-20 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          {canUpdate && (
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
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
                className="input ps-9 py-2 text-sm sm:w-48"
                aria-label={t('crud.search')}
              />
            </div>
            <select
              className="input w-auto py-2 text-sm"
              value={crud.filters.department_id ?? ''}
              onChange={(e) => crud.setFilter('department_id', e.target.value)}
              aria-label={t('fields.department')}
            >
              <option value="">{t('fields.department')}</option>
              {departments.map((d) => (
                <option key={d.department_id} value={d.department_id}>
                  {d.department_name}
                </option>
              ))}
            </select>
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
              <Field label={t('fields.department')} required>
                <select
                  className="input"
                  value={form.department_id}
                  onChange={(e) => setForm((f) => ({ ...f, department_id: e.target.value }))}
                  required
                >
                  <option value="">{t('fields.selectDepartment')}</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('fields.degree')} required>
                <select
                  className="input"
                  value={form.degree_id}
                  onChange={(e) => setForm((f) => ({ ...f, degree_id: e.target.value }))}
                  required
                >
                  <option value="">{t('fields.selectDegree')}</option>
                  {degrees.map((d) => (
                    <option key={d.degree_id} value={d.degree_id}>
                      {degreeLabel(d, t)}
                    </option>
                  ))}
                </select>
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
