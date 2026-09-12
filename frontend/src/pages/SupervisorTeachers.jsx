import { useState } from 'react'
import { Pencil, Plus, Search, Trash2, UserCog } from 'lucide-react'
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
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { toWesternDigits } from '../utils/validation'
import { useOptions } from '../hooks/useOptions'

const EMPTY = {
  department_id: '',
  name: '',
  last_name: '',
  gender: '',
  academic_degree: '',
  specialization: '',
  academic_rank: '',
  contact_information: '',
}
const ACADEMIC_RANKS = ['pohanyar', 'pohandoy', 'pohanwal', 'pohand']
const GENDERS = { MALE: 'fields.genderMale', FEMALE: 'fields.genderFemale' }
const ACADEMIC_DEGREES = { MASTER: 'fields.levelMasters', PHD: 'fields.levelPhd' }

const rankLabel = (rank, t) =>
  t(
    rank === 'pohandoy'
      ? 'fields.rankPohandoy'
      : rank === 'pohanwal'
        ? 'fields.rankPohanwal'
        : rank === 'pohand'
          ? 'fields.rankPohand'
          : 'fields.rankPohanyar',
  )

const genderLabel = (gender, t) => t(GENDERS[gender] ?? gender)
const academicDegreeLabel = (degree, t) => t(ACADEMIC_DEGREES[degree] ?? degree)

export default function SupervisorTeachers() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/supervisor-teachers')
  const { env: departmentsEnv } = useOptions('/departments?per_page=500')
  const departments = departmentsEnv?.data?.data ?? []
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

  const canCreate = hasPermission('supervisor-teacher.create')
  const canUpdate = hasPermission('supervisor-teacher.update')
  const canDelete = hasPermission('supervisor-teacher.delete')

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
      name: row.name,
      last_name: row.last_name ?? '',
      gender: row.gender ?? '',
      academic_degree: row.academic_degree ?? '',
      specialization: row.specialization ?? '',
      academic_rank: row.academic_rank ?? '',
      contact_information: row.contact_information ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!editing && !form.department_id) {
      setFieldErrors({ department_id: t('validation.required') })
      setSaving(false)
      return
    }
    const payload = {
      department_id: Number(form.department_id),
      name: form.name,
      last_name: form.last_name || null,
      gender: form.gender || null,
      academic_degree: form.academic_degree || null,
      specialization: form.specialization || null,
      academic_rank: form.academic_rank || null,
      contact_information: form.contact_information || null,
    }
    try {
      if (editing) {
        // Update endpoint does not accept department changes.
        await crud.update(editing.supervisor_teacher_id, {
          name: form.name,
          last_name: payload.last_name,
          gender: payload.gender,
          academic_degree: payload.academic_degree,
          specialization: payload.specialization,
          academic_rank: payload.academic_rank,
          contact_information: payload.contact_information,
        })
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
      await crud.remove(deleting.supervisor_teacher_id)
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
      header: t('fields.name'),
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <UserCog className="h-4.5 w-4.5" />
          </span>
          <div className="flex-1 text-center">
            <p className="font-semibold text-slate-900 dark:text-white">{row.name}</p>
            {row.academic_rank && <p className="text-xs text-slate-500 dark:text-neutral-500">{rankLabel(row.academic_rank, t)}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'last_name',
      header: t('fields.lastName'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.last_name ?? '—'}</span>,
    },
    {
      key: 'department',
      header: t('fields.department'),
      className: 'text-center',
      render: (row) => <span className="text-slate-600 dark:text-neutral-400">{row.department?.department_name ?? '—'}</span>,
    },
    {
      key: 'gender',
      header: t('fields.gender'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-400">
          {row.gender ? genderLabel(row.gender, t) : '—'}
        </span>
      ),
    },
    {
      key: 'academic_degree',
      header: t('fields.academicDegree'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-400">
          {row.academic_degree ? academicDegreeLabel(row.academic_degree, t) : '—'}
        </span>
      ),
    },
    {
      key: 'specialization',
      header: t('fields.specialization'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.specialization ?? '—'}</span>,
    },
    {
      key: 'contact',
      header: t('fields.contactInformation'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.contact_information ?? '—'}</span>,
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
        title={t('pages.supervisorTeachers.title')}
        subtitle={t('pages.supervisorTeachers.subtitle')}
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
                {t('pages.supervisorTeachers.add')}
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
        {...bulkDelete(crud, t, toast, 'supervisor_teacher_id', canDelete, formatNumber)}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.supervisorTeachers.edit') : t('pages.supervisorTeachers.add')}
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
          <Field label={t('fields.name')} required>
            <input
              className="input"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </Field>
          <Field label={t('fields.lastName')}>
            <input
              className="input"
              value={form.last_name}
              onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
            />
          </Field>
          <Field label={t('fields.gender')}>
            <Combobox
              options={[
                { value: '', label: t('fields.selectGender') },
                ...Object.entries(GENDERS).map(([value, key]) => ({ value, label: t(key) })),
              ]}
              value={form.gender}
              onChange={(v) => setForm((f) => ({ ...f, gender: v }))}
              placeholder={t('fields.selectGender')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('fields.gender')}
              searchable={false}
            />
          </Field>
          <Field label={t('fields.academicDegree')}>
            <Combobox
              options={[
                { value: '', label: t('fields.selectOption') },
                ...Object.entries(ACADEMIC_DEGREES).map(([value, key]) => ({ value, label: t(key) })),
              ]}
              value={form.academic_degree}
              onChange={(v) => setForm((f) => ({ ...f, academic_degree: v }))}
              placeholder={t('fields.selectOption')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('fields.academicDegree')}
              searchable={false}
            />
          </Field>
          <Field label={t('fields.specialization')}>
            <input
              className="input"
              value={form.specialization}
              onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))}
            />
          </Field>
          {!editing && (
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
                invalid={Boolean(fieldErrors.department_id)}
              />
            </Field>
          )}
          {editing && (
            <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
              {t('fields.department')}: {editing.department?.department_name}
            </p>
          )}
          <Field label={t('fields.academicRank')}>
            <Combobox
              options={[
                { value: '', label: t('fields.selectAcademicRank') },
                ...ACADEMIC_RANKS.map((r) => ({ value: r, label: rankLabel(r, t) })),
              ]}
              value={form.academic_rank}
              onChange={(v) => setForm((f) => ({ ...f, academic_rank: v }))}
              placeholder={t('fields.selectAcademicRank')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('fields.academicRank')}
              searchable={false}
            />
          </Field>
          <Field label={t('fields.contactInformation')}>
            <input
              className="input"
              dir="ltr"
              inputMode="tel"
              value={form.contact_information}
              onChange={(e) => setForm((f) => ({ ...f, contact_information: toWesternDigits(e.target.value) }))}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.supervisorTeachers.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
