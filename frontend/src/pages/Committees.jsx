import { useRef, useState } from 'react'
import { Pencil, Plus, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { degreeLabel } from '../utils/degrees'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import YearField from '../components/YearField'
import { useOptions } from '../hooks/useOptions'
import { useAsyncOptions } from '../hooks/useAsyncOptions'
import { formatSupervisorName } from '../utils/formatters'

const EMPTY = { committee_name: '', department_id: '', degree_id: '', academic_year: '', status: 'active' }
const EMPTY_MEMBER = { supervisor_teacher_id: '', role: '' }

function CommitteeStatusBadge({ status }) {
  const { t } = useLanguage()
  const active = status === 'active'
  return (
    <span
      className={`badge ${
        active
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
          : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {active ? t('fields.active') : t('fields.inactive')}
    </span>
  )
}

export default function Committees() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/committees')
  const { env: departmentsEnv } = useOptions('/departments?per_page=500')
  const { env: degreesEnv } = useOptions('/degrees?per_page=500')
  const departments = departmentsEnv?.data?.data ?? []
  const degrees = degreesEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [members, setMembers] = useState([]) // create-mode rows
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null) // show() payload: members
  const [memberForm, setMemberForm] = useState(EMPTY_MEMBER)
  // One searched teacher list shared by every member row; chosen ids are
  // seeded so their labels survive whatever another row searches for.
  const teacherOptions = useAsyncOptions('/supervisor-teachers', {
    selectedIds: [...members.map((m) => m.supervisor_teacher_id), memberForm.supervisor_teacher_id],
  })
  const teachers = teacherOptions.items
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => {
    detailReqRef.current += 1
    setModalOpen(false)
  })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  const [nestedBusy, setNestedBusy] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const detailReqRef = useRef(0)

  const canCreate = hasPermission('committee.create')
  const canUpdate = hasPermission('committee.update')
  const canDelete = hasPermission('committee.delete')

  async function loadDetail(committeeId, reqId = detailReqRef.current) {
    const res = await api(`/committees/${committeeId}`)
    if (reqId !== detailReqRef.current) return
    setDetail(res.data)
    return res.data
  }

  function openCreate() {
    detailReqRef.current += 1
    setEditing(null)
    setForm(EMPTY)
    setMembers([])
    setDetail(null)
    setMemberForm(EMPTY_MEMBER)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function openEdit(row) {
    const reqId = ++detailReqRef.current
    setEditing(row)
    setForm({
      committee_name: row.committee_name,
      department_id: row.department_id,
      degree_id: row.degree_id ?? '',
      academic_year: row.academic_year ?? '',
      status: row.status ?? 'active',
    })
    setDetail(null)
    setMemberForm(EMPTY_MEMBER)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
    try {
      await loadDetail(row.committee_id, reqId)
    } catch (err) {
      if (reqId === detailReqRef.current) setFormError(translateError(err, t))
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the messages under each field.
    const missing = ['department_id', 'degree_id'].filter((k) => !form[k])
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, t('validation.required')])))
      setSaving(false)
      return
    }
    const base = {
      committee_name: form.committee_name,
      department_id: Number(form.department_id),
      degree_id: Number(form.degree_id),
      academic_year: form.academic_year || null,
      status: form.status,
    }
    try {
      if (editing) {
        await crud.update(editing.committee_id, base)
        toast.success(t('crud.updated'))
      } else {
        const validMembers = members.filter((m) => m.supervisor_teacher_id)
        await crud.create({ ...base, members: validMembers })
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
      await crud.remove(deleting.committee_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  // ---- members (FR-112..113) ----

  async function addMember(e) {
    e.preventDefault()
    if (!editing || !memberForm.supervisor_teacher_id) return
    setNestedBusy(true)
    try {
      await api(`/committees/${editing.committee_id}/members`, { method: 'POST', body: memberForm })
      toast.success(t('crud.updated'))
      setMemberForm(EMPTY_MEMBER)
      await loadDetail(editing.committee_id)
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setNestedBusy(false)
    }
  }

  async function removeMember(member) {
    if (!editing) return
    setNestedBusy(true)
    try {
      await api(`/committees/${editing.committee_id}/members/${member.committee_member_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      await loadDetail(editing.committee_id)
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setNestedBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: t('fields.committeeName'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">{row.committee_name}</p>
            <p className="text-xs text-slate-500 dark:text-neutral-500">{row.academic_year || '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'org',
      header: t('fields.department'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-300">
          {row.department?.department_name ?? '—'}
          <span className="text-xs text-slate-400"> · {row.degree ? degreeLabel(row.degree, t) : ''}</span>
        </span>
      ),
    },
    {
      key: 'members',
      header: t('fields.members'),
      className: 'text-center',
      render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{(row.members ?? []).length}</span>,
    },
    {
      key: 'status',
      header: t('fields.status'),
      className: 'text-center',
      render: (row) => <CommitteeStatusBadge status={row.status} />,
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
        title={t('pages.committees.title')}
        subtitle={t('pages.committees.subtitle')}
        actions={
          <>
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
            <div className="w-36">
              <Combobox
                options={[
                  { value: '', label: t('fields.status') },
                  { value: 'active', label: t('fields.active') },
                  { value: 'inactive', label: t('fields.inactive') },
                ]}
                value={crud.filters.status ?? ''}
                onChange={(v) => crud.setFilter('status', v)}
                placeholder={t('fields.status')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.status')}
                searchable={false}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.committees.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="committees"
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
        title={editing ? t('pages.committees.edit') : t('pages.committees.add')}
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
            <Field label={t('fields.committeeName')} required>
              <input
                className="input"
                value={form.committee_name}
                onChange={(e) => setForm((f) => ({ ...f, committee_name: e.target.value }))}
                required
              />
            </Field>
            <Field label={t('fields.academicYear')}>
              <YearField
                value={form.academic_year}
                onChange={(val) => setForm((f) => ({ ...f, academic_year: val }))}
                min={1990}
                max={2100}
                label={t('fields.year')}
                westernDigits
              />
            </Field>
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
                disabled={Boolean(editing)}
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
                invalid={Boolean(fieldErrors.degree_id)}
              />
            </Field>
          </div>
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

          {!editing && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <UserPlus className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.members')}
              </div>
              <div className="space-y-2">
                {members.map((m, i) => {
                  const picked = members.map((x) => String(x.supervisor_teacher_id)).filter(Boolean)
                  return (
                    <div key={i} className="flex flex-wrap items-center gap-2">
                      <div className="min-w-40 flex-1">
                        <Combobox
                          options={[
                            { value: '', label: t('fields.selectSupervisor') },
                            ...teachers
                              .filter(
                                (x) =>
                                  String(x.supervisor_teacher_id) === String(m.supervisor_teacher_id) ||
                                  !picked.includes(String(x.supervisor_teacher_id)),
                              )
                              .map((x) => ({ value: String(x.supervisor_teacher_id), label: formatSupervisorName(x) })),
                          ]}
                          onSearch={teacherOptions.search}
                          loading={teacherOptions.loading}
                          searchingMessage={t('crud.searching')}
                          value={m.supervisor_teacher_id}
                          onChange={(v) =>
                            setMembers((prev) => prev.map((x, j) => (j === i ? { ...x, supervisor_teacher_id: v } : x)))
                          }
                          placeholder={t('fields.selectSupervisor')}
                          searchPlaceholder={t('crud.search')}
                          emptyMessage={t('crud.noResults')}
                          aria-label={t('fields.supervisorTeacher')}
                        />
                      </div>
                    <input
                      className="input w-32 text-sm"
                      placeholder={t('fields.role')}
                      value={m.role}
                      onChange={(e) => setMembers((prev) => prev.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                    />
                      <Tooltip content={t('crud.delete')}>
                        <button
                          type="button"
                          onClick={() => setMembers((prev) => prev.filter((_, j) => j !== i))}
                          className="p-1.5 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
                          aria-label={t('crud.delete')}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </Tooltip>
                    </div>
                  )
                })}
                <button
                  type="button"
                  onClick={() => setMembers((prev) => [...prev, { ...EMPTY_MEMBER }])}
                  className="btn-ghost py-2 text-sm"
                >
                  <Plus className="h-4 w-4" />
                  {t('fields.addMember')}
                </button>
              </div>
            </div>
          )}

          {editing && (
            <>
              {/* Members */}
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                  <UserPlus className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  {t('fields.members')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(detail?.members ?? []).length === 0 && <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>}
                  {(detail?.members ?? []).map((m) => (
                    <span
                      key={m.committee_member_id}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                    >
                      {formatSupervisorName(m.supervisor_teacher) || `#${m.supervisor_teacher_id}`}
                      {m.role ? <span className="text-brand-500">· {m.role}</span> : null}
                      <Tooltip content={t('crud.delete')}>
                        <button
                          type="button"
                          onClick={() => removeMember(m)}
                          disabled={nestedBusy}
                          className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                          aria-label={t('crud.delete')}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Tooltip>
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="min-w-40 flex-1">
                    <Combobox
                      options={[
                        { value: '', label: t('fields.selectSupervisor') },
                        ...teachers.map((x) => ({ value: String(x.supervisor_teacher_id), label: formatSupervisorName(x) })),
                      ]}
                      onSearch={teacherOptions.search}
                      loading={teacherOptions.loading}
                      searchingMessage={t('crud.searching')}
                      value={memberForm.supervisor_teacher_id}
                      onChange={(v) => setMemberForm((f) => ({ ...f, supervisor_teacher_id: v }))}
                      placeholder={t('fields.selectSupervisor')}
                      searchPlaceholder={t('crud.search')}
                      emptyMessage={t('crud.noResults')}
                      aria-label={t('fields.supervisorTeacher')}
                    />
                  </div>
                  <input
                    className="input w-32 text-sm"
                    placeholder={t('fields.role')}
                    value={memberForm.role}
                    onChange={(e) => setMemberForm((f) => ({ ...f, role: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={addMember}
                    disabled={nestedBusy || !memberForm.supervisor_teacher_id}
                    className="btn-primary py-2 text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    {t('fields.addMember')}
                  </button>
                </div>
              </div>
            </>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.committees.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
