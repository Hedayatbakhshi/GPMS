import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Pencil, Plus, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { degreeLabel } from '../utils/degrees'
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'

const EMPTY = { committee_name: '', department_id: '', degree_id: '', academic_year: '', status: 'active' }
const EMPTY_MEMBER = { supervisor_teacher_id: '', role: '', section: '' }
const EMPTY_OPINION = { supervisor_teacher_id: '', opinion: '', recommendation: '', opinion_date: '' }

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
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/committees')
  const [departments, setDepartments] = useState([])
  const [degrees, setDegrees] = useState([])
  const [teachers, setTeachers] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [members, setMembers] = useState([]) // create-mode rows
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null) // show() payload: members + opinions
  const [memberForm, setMemberForm] = useState(EMPTY_MEMBER)
  const [opinionForm, setOpinionForm] = useState(EMPTY_OPINION)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => {
    detailReqRef.current += 1
    setModalOpen(false)
  })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [nestedBusy, setNestedBusy] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const detailReqRef = useRef(0)

  const canCreate = hasPermission('committee.create')
  const canUpdate = hasPermission('committee.update')
  const canDelete = hasPermission('committee.delete')

  useEffect(() => {
    api('/departments?per_page=500').then((res) => setDepartments(res.data.data ?? [])).catch(() => {})
    api('/degrees?per_page=500').then((res) => setDegrees(res.data.data ?? [])).catch(() => {})
    api('/supervisor-teachers?per_page=500').then((res) => setTeachers(res.data.data ?? [])).catch(() => {})
  }, [])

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
    setOpinionForm(EMPTY_OPINION)
    setFormError(null)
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
    setOpinionForm(EMPTY_OPINION)
    setFormError(null)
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

  // ---- opinions (FR-114) ----

  async function addOpinion(e) {
    e.preventDefault()
    if (!editing || !opinionForm.supervisor_teacher_id) return
    setNestedBusy(true)
    try {
      await api(`/committees/${editing.committee_id}/opinions`, { method: 'POST', body: opinionForm })
      toast.success(t('crud.updated'))
      setOpinionForm(EMPTY_OPINION)
      await loadDetail(editing.committee_id)
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setNestedBusy(false)
    }
  }

  const teacherName = (id) => teachers.find((x) => x.supervisor_teacher_id === id)?.name ?? `#${id}`

  const columns = [
    {
      key: 'name',
      header: t('fields.committeeName'),
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">{row.committee_name}</p>
            <p className="text-xs text-slate-400 dark:text-neutral-500">{row.academic_year || '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'org',
      header: t('fields.department'),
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
      render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{(row.members ?? []).length}</span>,
    },
    {
      key: 'status',
      header: t('fields.status'),
      render: (row) => <CommitteeStatusBadge status={row.status} />,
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
        title={t('pages.committees.title')}
        subtitle={t('pages.committees.subtitle')}
        actions={
          <>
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
            <select
              className="input w-auto py-2 text-sm"
              value={crud.filters.status ?? ''}
              onChange={(e) => crud.setFilter('status', e.target.value)}
              aria-label={t('fields.status')}
            >
              <option value="">{t('fields.status')}</option>
              <option value="active">{t('fields.active')}</option>
              <option value="inactive">{t('fields.inactive')}</option>
            </select>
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
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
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
              <input
                className="input"
                placeholder="2026"
                value={form.academic_year}
                onChange={(e) => setForm((f) => ({ ...f, academic_year: e.target.value }))}
              />
            </Field>
            <Field label={t('fields.department')} required>
              <select
                className="input"
                value={form.department_id}
                onChange={(e) => setForm((f) => ({ ...f, department_id: e.target.value }))}
                required
                disabled={Boolean(editing)}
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
          <Field label={t('fields.status')}>
            <select className="input" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
              <option value="active">{t('fields.active')}</option>
              <option value="inactive">{t('fields.inactive')}</option>
            </select>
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
                      <select
                        className="input min-w-40 flex-1 py-2 text-sm"
                        value={m.supervisor_teacher_id}
                        onChange={(e) =>
                          setMembers((prev) => prev.map((x, j) => (j === i ? { ...x, supervisor_teacher_id: e.target.value } : x)))
                        }
                        aria-label={t('fields.supervisorTeacher')}
                      >
                        <option value="">{t('fields.selectSupervisor')}</option>
                        {teachers
                          .filter(
                            (x) =>
                              String(x.supervisor_teacher_id) === String(m.supervisor_teacher_id) ||
                              !picked.includes(String(x.supervisor_teacher_id)),
                          )
                          .map((x) => (
                            <option key={x.supervisor_teacher_id} value={x.supervisor_teacher_id}>
                              {x.name}
                            </option>
                          ))}
                      </select>
                    <input
                      className="input w-32 py-2 text-sm"
                      placeholder={t('fields.role')}
                      value={m.role}
                      onChange={(e) => setMembers((prev) => prev.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                    />
                    <input
                      className="input w-28 py-2 text-sm"
                      placeholder={t('fields.section')}
                      value={m.section}
                      onChange={(e) => setMembers((prev) => prev.map((x, j) => (j === i ? { ...x, section: e.target.value } : x)))}
                    />
                      <button
                        type="button"
                        onClick={() => setMembers((prev) => prev.filter((_, j) => j !== i))}
                        className="p-1.5 text-rose-500 transition hover:bg-rose-50 rounded-xl dark:hover:bg-rose-950/40"
                        aria-label={t('crud.delete')}
                      >
                        <X className="h-4 w-4" />
                      </button>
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
                  {(detail?.members ?? []).length === 0 && <span className="text-xs text-slate-400 dark:text-neutral-500">—</span>}
                  {(detail?.members ?? []).map((m) => (
                    <span
                      key={m.committee_member_id}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                    >
                      {m.supervisor_teacher?.name ?? `#${m.supervisor_teacher_id}`}
                      {m.role ? <span className="text-brand-500">· {m.role}</span> : null}
                      <button
                        type="button"
                        onClick={() => removeMember(m)}
                        disabled={nestedBusy}
                        className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                        aria-label={t('crud.delete')}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    className="input min-w-40 flex-1 py-2 text-sm"
                    value={memberForm.supervisor_teacher_id}
                    onChange={(e) => setMemberForm((f) => ({ ...f, supervisor_teacher_id: e.target.value }))}
                    aria-label={t('fields.supervisorTeacher')}
                  >
                    <option value="">{t('fields.selectSupervisor')}</option>
                    {teachers.map((x) => (
                      <option key={x.supervisor_teacher_id} value={x.supervisor_teacher_id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input w-32 py-2 text-sm"
                    placeholder={t('fields.role')}
                    value={memberForm.role}
                    onChange={(e) => setMemberForm((f) => ({ ...f, role: e.target.value }))}
                  />
                  <input
                    className="input w-28 py-2 text-sm"
                    placeholder={t('fields.section')}
                    value={memberForm.section}
                    onChange={(e) => setMemberForm((f) => ({ ...f, section: e.target.value }))}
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

              {/* Opinions */}
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                  <MessageSquare className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  {t('fields.opinion')}
                </div>
                <ul className="space-y-2">
                  {(detail?.opinions ?? []).length === 0 && <p className="text-xs text-slate-400 dark:text-neutral-500">—</p>}
                  {(detail?.opinions ?? []).map((o) => (
                    <li key={o.committee_opinion_id} className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm dark:bg-neutral-800/60">
                      <p className="font-semibold text-slate-800 dark:text-neutral-100">{o.supervisor_teacher?.name ?? teacherName(o.supervisor_teacher_id)}</p>
                      {o.opinion && <p className="mt-0.5 text-slate-600 dark:text-neutral-300">{o.opinion}</p>}
                      {o.recommendation && (
                        <p className="mt-0.5 text-xs text-slate-400 dark:text-neutral-500">
                          {t('fields.recommendation')}: {o.recommendation}
                        </p>
                      )}
                      {o.opinion_date && <p className="mt-0.5 text-xs text-slate-400 dark:text-neutral-500">{formatDate(o.opinion_date)}</p>}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <select
                    className="input py-2 text-sm"
                    value={opinionForm.supervisor_teacher_id}
                    onChange={(e) => setOpinionForm((f) => ({ ...f, supervisor_teacher_id: e.target.value }))}
                    aria-label={t('fields.supervisorTeacher')}
                  >
                    <option value="">{t('fields.selectSupervisor')}</option>
                    {teachers.map((x) => (
                      <option key={x.supervisor_teacher_id} value={x.supervisor_teacher_id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  <DateField
                    className="py-2 text-sm"
                    value={opinionForm.opinion_date}
                    onChange={(v) => setOpinionForm((f) => ({ ...f, opinion_date: v }))}
                    placeholder={t('fields.opinionDate')}
                  />
                  <input
                    className="input py-2 text-sm sm:col-span-2"
                    placeholder={t('fields.opinion')}
                    value={opinionForm.opinion}
                    onChange={(e) => setOpinionForm((f) => ({ ...f, opinion: e.target.value }))}
                  />
                  <input
                    className="input py-2 text-sm sm:col-span-2"
                    placeholder={t('fields.recommendation')}
                    value={opinionForm.recommendation}
                    onChange={(e) => setOpinionForm((f) => ({ ...f, recommendation: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={addOpinion}
                    disabled={nestedBusy || !opinionForm.supervisor_teacher_id}
                    className="btn-primary justify-center py-2 text-sm sm:col-span-2"
                  >
                    <MessageSquare className="h-4 w-4" />
                    {nestedBusy ? t('crud.saving') : t('fields.addOpinion')}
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
