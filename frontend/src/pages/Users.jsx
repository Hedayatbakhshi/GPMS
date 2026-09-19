import { useEffect, useState } from 'react'
import { Building2, KeyRound, LogOut, Pencil, Plus, Power, Search, Trash2, UserRound, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useAsyncOptions } from '../hooks/useAsyncOptions'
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
import CopyButton from '../components/CopyButton'
import { Field, FormError, PageHeader, StatusBadge } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { formatSupervisorName } from '../utils/formatters'

const EMPTY = {
  username: '',
  email: '',
  password: '',
  status: 'active',
  role_ids: [],
  supervisor_teacher_id: '',
}

// SEC-019: a supervisor-teacher account only sees the Student Programs of the
// supervisor record it is linked to, so the account form has to carry that
// link. The API reports the scope as a permission, while a brand-new account
// can only be judged by the role it is about to receive.
const TEACHER_SCOPE_PERMISSION = 'teacher.assigned-only'
const TEACHER_ROLE_NAME = 'Supervisor Teacher'

export default function Users() {
  const { t, tRole, formatNumber } = useLanguage()
  const { user: me, hasPermission, refreshUser } = useAuth()
  const toast = useToast()

  const crud = useCrud('/users')
  const [allRoles, setAllRoles] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [passwordError, setPasswordError] = useState(null)
  const [teacherError, setTeacherError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  // Admin force-sign-out (revoke every token the account holds).
  const [signingOut, setSigningOut] = useState(null)
  const [signOutBusy, setSignOutBusy] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [orgLevel, setOrgLevel] = useState('university')
  const [orgValue, setOrgValue] = useState('')
  const [orgOptions, setOrgOptions] = useState([])
  const [orgBusy, setOrgBusy] = useState(false)
  const [orgError, setOrgError] = useState(null)

  const canCreate = hasPermission('user.create')
  const canUpdate = hasPermission('user.update')
  const canDelete = hasPermission('user.delete')
  const canViewTeachers = hasPermission('supervisor-teacher.view')

  const teacherRoleId = (allRoles ?? []).find((r) => r.role_name === TEACHER_ROLE_NAME)?.role_id
  const editIsTeacherScoped = Boolean(editing) && (editing?.permissions ?? []).includes(TEACHER_SCOPE_PERMISSION)
  const createNeedsTeacherLink = !editing && (form.role_ids ?? []).includes(teacherRoleId)
  const showTeacherLink = canViewTeachers && (createNeedsTeacherLink || editIsTeacherScoped)
  // One account per supervisor record (uq_supervisors_user), so an already
  // linked record only stays offered to the account that currently holds it.
  // Server-searched teacher list; the linked/selected record is seeded so its
  // label renders even when it isn't on the current result page.
  const teacherSearch = useAsyncOptions('/supervisor-teachers', {
    selectedIds: [form.supervisor_teacher_id, editing?.supervisor_teacher?.supervisor_teacher_id],
    enabled: canViewTeachers,
  })
  const teacherOptions = teacherSearch.items
  const teacherLinkOptions = teacherOptions
    .filter((x) => !x.user_id || Number(x.user_id) === Number(editing?.user_id))
    .map((x) => ({ value: String(x.supervisor_teacher_id), label: formatSupervisorName(x) }))

  // Linking/unlinking a user changes `user_id` on the teacher record (a write
  // to /users, not /supervisor-teachers), so refresh the list explicitly.
  function loadTeacherOptions() {
    if (canViewTeachers) teacherSearch.reload()
  }

  // When the edited record IS the signed-in user, the header / account menu /
  // permission gates read the AuthContext snapshot — resync it from the API
  // so the change shows up without logging out and back in.
  async function resyncIfSelf(rowId) {
    if (Number(rowId) !== Number(me?.user_id ?? me?.id)) return
    try {
      await refreshUser()
    } catch {
      // The write already succeeded; a failed resync just leaves the old snapshot.
    }
  }

  // Organizational levels a scope row can target, with the permission
  // required to view that level's list and the id/name columns used by the
  // corresponding API response.
  const ORG_LEVELS = [
    { level: 'university', perm: 'university.view', idKey: 'university_id', nameKey: 'university_name' },
    { level: 'faculty', perm: 'faculty.view', idKey: 'faculty_id', nameKey: 'faculty_name' },
    { level: 'department', perm: 'department.view', idKey: 'department_id', nameKey: 'department_name' },
  ]
  const ORG_PATHS = {
    university: '/universities?per_page=100',
    faculty: '/faculties?per_page=100',
    department: '/departments?per_page=100',
  }

  function orgName(org) {
    if (org?.university) return org.university.university_name
    if (org?.faculty) return org.faculty.faculty_name
    if (org?.department) return org.department.department_name
    return '—'
  }

  function loadOrgOptions(level) {
    const path = ORG_PATHS[level]
    if (!path) return
    api(path)
      .then((res) => setOrgOptions(res.data.data ?? []))
      .catch(() => setOrgOptions([]))
  }

  function onOrgLevelChange(level) {
    setOrgLevel(level)
    setOrgValue('')
    setOrgOptions([])
    loadOrgOptions(level)
  }

  // Best-effort refresh of the fetched slices of the edited account (org
  // scope, permissions, supervisor link): the write that triggered it already
  // happened, so a failure here (e.g. removing the only shared org row makes
  // the actor fall out of the target's scope) must not surface as an error
  // for an operation that actually succeeded — the modal just keeps its
  // current values.
  async function refreshDetails(userId = editing?.user_id) {
    if (!userId) return
    try {
      const res = await api(`/users/${userId}`)
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              organizations: res.data.organizations ?? prev.organizations ?? [],
              permissions: res.data.permissions ?? prev.permissions ?? [],
              supervisor_teacher: res.data.supervisor_teacher ?? null,
            }
          : prev,
      )
    } catch {
      /* scope edit succeeded; the follow-up fetch is optional */
    }
  }

  async function assignOrganization() {
    if (!editing || !orgValue) return
    setOrgBusy(true)
    setOrgError(null)
    try {
      const level = ORG_LEVELS.find((l) => l.level === orgLevel)
      await api(`/users/${editing.user_id}/organizations`, {
        method: 'POST',
        body: level ? { [level.idKey]: Number(orgValue) } : {},
      })
      toast.success(t('crud.updated'))
      await refreshDetails()
      await resyncIfSelf(editing.user_id)
      setOrgValue('')
    } catch (err) {
      setOrgError(translateError(err, t))
    } finally {
      setOrgBusy(false)
    }
  }

  async function removeOrganization(org) {
    if (!editing) return
    setOrgBusy(true)
    setOrgError(null)
    try {
      await api(`/users/${editing.user_id}/organizations/${org.user_organization_id}`, { method: 'DELETE' })
      toast.success(t('crud.updated'))
      // Drop the removed scope row locally so the label disappears right
      // away — the follow-up fetch may legitimately fail (removing the only
      // shared row puts the user out of the actor's scope), but the delete
      // itself already succeeded.
      setEditing((prev) =>
        prev
          ? { ...prev, organizations: (prev.organizations ?? []).filter((o) => o.user_organization_id !== org.user_organization_id) }
          : prev,
      )
      await refreshDetails()
      await resyncIfSelf(editing.user_id)
    } catch (err) {
      setOrgError(translateError(err, t))
    } finally {
      setOrgBusy(false)
    }
  }

  useEffect(() => {
    api('/roles?per_page=100')
      .then((res) => setAllRoles(res.data.data ?? []))
      .catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setPasswordError(null)
    setTeacherError(null)
    setOrgError(null)
    setOrgValue('')
    setOrgOptions([])
    loadOrgOptions(orgLevel)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      username: row.username,
      email: row.email ?? '',
      password: '',
      status: row.status,
      supervisor_teacher_id: row.supervisor_teacher ? String(row.supervisor_teacher.supervisor_teacher_id) : '',
    })
    setFormError(null)
    setPasswordError(null)
    setTeacherError(null)
    setOrgError(null)
    setModalOpen(true)
    // Fetch full details so the organizational scope section can render the
    // user's current assignments, and the teacher link section can tell
    // whether this account actually holds the assigned-students scope.
    refreshDetails(row.user_id)
    setOrgOptions([])
    loadOrgOptions(orgLevel)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    setTeacherError(null)
    const payload = {
      username: form.username,
      email: form.email || null,
      status: form.status,
    }
    if (form.password) payload.password = form.password
    // A new user can be created together with their organizational scope
    // (university, faculty or department), so admins can register users
    // inside their own university in one step. The API expects the level's
    // id key (university_id / faculty_id / department_id), not the level
    // slug — otherwise the scope is silently dropped.
    if (!editing && orgValue) {
      const level = ORG_LEVELS.find((l) => l.level === orgLevel)
      if (level) payload[level.idKey] = Number(orgValue)
    }
    // Assign roles at creation time so the creator can't forget them.
    if (!editing && (form.role_ids ?? []).length > 0) payload.role_ids = form.role_ids
    // SEC-019: a teacher-scoped account is required to carry the supervisor
    // link (the API rejects it otherwise); without the link the account would
    // see no student programs at all.
    if (createNeedsTeacherLink || editIsTeacherScoped) {
      if (!form.supervisor_teacher_id) {
        setTeacherError(t('errors.supervisor_teacher_link_required_for_supervisor_teacher_accounts'))
        setSaving(false)
        return
      }
      payload.supervisor_teacher_id = Number(form.supervisor_teacher_id)
    }
    try {
      if (editing) {
        await crud.update(editing.user_id, payload)
        await resyncIfSelf(editing.user_id)
        toast.success(t('crud.updated'))
        loadTeacherOptions()
        setModalOpen(false)
      } else {
        if (!form.password) {
          setPasswordError(t('pages.users.passwordRequired'))
          return
        }
        const created = await crud.create(payload)
        toast.success(t('crud.created'))
        // Switch to edit mode so roles can be assigned right away.
        setEditing({
          user_id: created.id,
          username: form.username,
          email: form.email || '',
          status: form.status,
          roles: allRoles.filter((r) => (form.role_ids ?? []).includes(r.role_id)),
          permissions: (form.role_ids ?? []).includes(teacherRoleId) ? [TEACHER_SCOPE_PERMISSION] : [],
          supervisor_teacher: payload.supervisor_teacher_id
            ? (teacherOptions ?? []).find(
                (x) => Number(x.supervisor_teacher_id) === Number(payload.supervisor_teacher_id),
              )
            : null,
        })
        setForm((f) => ({ ...f, password: '' }))
        setOrgValue('')
        loadTeacherOptions()
      }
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
      await crud.remove(deleting.user_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t) || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  // One-click enable/disable. Only a status flip is sent; the backend logs
  // it as a distinct user.disable / user.enable audit event. You can't
  // disable your own account (you'd lock yourself out).
  // Force-sign-out: DELETE /users/{id}/tokens revokes every Sanctum token
  // the account holds. The kicked-out browser learns of it on its next
  // request — the 401 clears its session and the login page explains why.
  async function handleForceSignOut() {
    if (!signingOut) return
    setSignOutBusy(true)
    try {
      const res = await api(`/users/${signingOut.user_id}/tokens`, { method: 'DELETE' })
      const revoked = res?.data?.revoked ?? 0
      toast.success(revoked === 1 ? t('pages.users.forceSignOutDoneOne') : t('pages.users.forceSignOutDone'))
      setSigningOut(null)
    } catch (err) {
      toast.error(translateError(err, t))
      setSigningOut(null)
    } finally {
      setSignOutBusy(false)
    }
  }

  async function handleToggleStatus(row) {
    const next = row.status === 'active' ? 'inactive' : 'active'
    try {
      await crud.update(row.user_id, { status: next })
      toast.success(next === 'inactive' ? t('crud.disabled') : t('crud.enabled'))
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  async function assignRole(roleId) {
    if (!editing) return
    // SEC-019: the supervisor role carries the assigned-students scope, which
    // is empty until the account is linked to a supervisor record — the API
    // rejects the role on its own, so send the link along with it.
    const grantsTeacherScope = roleId === teacherRoleId
    if (grantsTeacherScope && !form.supervisor_teacher_id) {
      setTeacherError(t('errors.supervisor_teacher_link_required_for_supervisor_teacher_accounts'))
      return
    }
    setAssigning(true)
    setTeacherError(null)
    try {
      await api(`/users/${editing.user_id}/roles`, {
        method: 'POST',
        body: grantsTeacherScope
          ? { role_id: roleId, supervisor_teacher_id: Number(form.supervisor_teacher_id) }
          : { role_id: roleId },
      })
      toast.success(t('crud.updated'))
      await crud.reload()
      await resyncIfSelf(editing.user_id)
      setEditing((prev) => {
        if (!prev) return prev
        const role = allRoles.find((r) => r.role_id === roleId)
        if (!role) return prev
        return { ...prev, roles: [...(prev.roles ?? []), role] }
      })
      await refreshDetails()
      loadTeacherOptions()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setAssigning(false)
    }
  }

  async function removeRole(roleId) {
    if (!editing) return
    setAssigning(true)
    setTeacherError(null)
    try {
      await api(`/users/${editing.user_id}/roles/${roleId}`, { method: 'DELETE' })
      toast.success(t('crud.updated'))
      await crud.reload()
      await resyncIfSelf(editing.user_id)
      setEditing((prev) =>
        prev ? { ...prev, roles: (prev.roles ?? []).filter((r) => r.role_id !== roleId) } : prev,
      )
      // Dropping the teacher role also releases the link server-side (the
      // record must stay free for whichever account takes the role next).
      if (roleId === teacherRoleId) {
        setForm((f) => ({ ...f, supervisor_teacher_id: '' }))
      }
      await refreshDetails()
      loadTeacherOptions()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setAssigning(false)
    }
  }

  const unassignedRoles = (allRoles ?? []).filter(
    (r) => !(editing?.roles ?? []).some((x) => x.role_id === r.role_id),
  )

  const columns = [
    {
      key: 'user',
      header: t('fields.username'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <UserRound className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
              <span className="truncate">{row.username}</span>
              <CopyButton value={row.username} />
            </p>
            {row.email && <p className="text-xs text-slate-500 dark:text-neutral-500">{row.email}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'roles',
      header: t('fields.roles'),
      className: 'text-center',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles ?? []).length === 0 ? (
            <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
          ) : (
            (row.roles ?? []).map((r) => (
              <span
                key={r.role_id}
                className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
              >
                {tRole(r.role_name)}
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'organization',
      header: t('fields.organization'),
      className: 'text-center',
      render: (row) => {
        const org = row.organizations?.[0]
        if (!org) return <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
        const name =
          org.university?.university_name ?? org.faculty?.faculty_name ?? org.department?.department_name
        return <span className="text-sm text-slate-600 dark:text-neutral-300">{name}</span>
      },
    },
    {
      key: 'supervisor_teacher',
      header: t('fields.supervisorTeacher'),
      className: 'text-center',
      render: (row) =>
        row.supervisor_teacher ? (
          <span className="text-sm text-slate-600 dark:text-neutral-300">{formatSupervisorName(row.supervisor_teacher)}</span>
        ) : (
          <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
        ),
    },
    {
      key: 'status',
      header: t('fields.status'),
      className: 'text-center',
      render: (row) => <StatusBadge status={row.status} />,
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
          {canUpdate && row.username !== me?.username && (
            <Tooltip content={row.status === 'active' ? t('crud.disable') : t('crud.enable')}>
              <button
                onClick={() => handleToggleStatus(row)}
                className={`p-2 rounded-lg transition ${
                  row.status === 'active'
                    ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                    : 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                }`}
                aria-label={row.status === 'active' ? t('crud.disable') : t('crud.enable')}
              >
                <Power className="h-4 w-4" />
              </button>
            </Tooltip>
          )}
          {canUpdate && row.username !== me?.username && (
            <Tooltip content={t('pages.users.forceSignOut')}>
              <button
                onClick={() => setSigningOut(row)}
                className="p-2 text-indigo-500 transition hover:bg-indigo-50 rounded-lg dark:hover:bg-indigo-950/40"
                aria-label={t('pages.users.forceSignOut')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </Tooltip>
          )}
          {canDelete && row.username !== me?.username && (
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

  // SEC-019: the supervisor record this account logs in as — the link the
  // assigned-students scope resolves through. Required whenever the account
  // holds the teacher scope (an unlinked teacher account sees no students).
  const teacherLinkField = showTeacherLink && (
    <Field
      label={t('fields.supervisorTeacher')}
      required
      hint={t('pages.users.teacherLinkHint')}
      error={teacherError}
    >
      <Combobox
        options={teacherLinkOptions}
        onSearch={teacherSearch.search}
        loading={teacherSearch.loading}
        searchingMessage={t('crud.searching')}
        value={form.supervisor_teacher_id}
        onChange={(v) => {
          setTeacherError(null)
          setForm((f) => ({ ...f, supervisor_teacher_id: v }))
        }}
        placeholder={t('fields.selectOption')}
        searchPlaceholder={t('crud.search')}
        emptyMessage={t('crud.noResults')}
        aria-label={t('fields.supervisorTeacher')}
      />
    </Field>
  )

  return (
    <div>
      <PageHeader
        title={t('pages.users.title')}
        subtitle={t('pages.users.subtitle')}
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
                {t('pages.users.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="users"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        filtered={crud.hasQuery}
        emptyAction={
          crud.hasQuery
            ? { label: t('crud.clearSearch'), onClick: crud.clearQuery }
            : canCreate
              ? { label: t('pages.users.addFirst'), icon: Plus, onClick: openCreate }
              : undefined
        }
        {...bulkDelete(crud, t, toast, 'user_id', canDelete, formatNumber)}
      />

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.users.edit') : t('pages.users.add')}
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
            <Field label={t('fields.username')} required>
              <input
                className="input"
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                required
              />
            </Field>
            <Field label={t('fields.email')}>
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </Field>
          </div>
          <Field
            label={t('fields.password')}
            required={!editing}
            hint={editing ? t('fields.passwordHint') : undefined}
            error={passwordError}
          >
            <input
              type="password"
              className="input"
              value={form.password}
              onChange={(e) => {
                setPasswordError(null)
                setForm((f) => ({ ...f, password: e.target.value }))
              }}
              minLength={8}
              required={!editing}
              autoComplete="new-password"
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

          {!editing && ORG_LEVELS.some((l) => hasPermission(l.perm)) && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <Building2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                {t('fields.organizationScope')}
              </div>
              <p className="mb-3 text-xs text-slate-500 dark:text-neutral-500">{t('pages.users.scopeHint')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-40">
                  <Combobox
                    options={ORG_LEVELS.filter((l) => hasPermission(l.perm)).map((l) => ({
                      value: l.level,
                      label: t(`fields.${l.level}`),
                    }))}
                    value={orgLevel}
                    onChange={onOrgLevelChange}
                    placeholder={t('fields.selectOption')}
                    searchPlaceholder={t('crud.search')}
                    emptyMessage={t('crud.noResults')}
                    searchable={false}
                  />
                </div>
                <div className="w-48">
                  <Combobox
                    options={orgOptions.map((o) => {
                      const level = ORG_LEVELS.find((l) => l.level === orgLevel)
                      return { value: String(o[level?.idKey]), label: o[level?.nameKey] }
                    })}
                    value={orgValue}
                    onChange={setOrgValue}
                    placeholder={`${t('fields.selectOption')}…`}
                    searchPlaceholder={t('crud.search')}
                    emptyMessage={t('crud.noResults')}
                  />
                </div>
              </div>
            </div>
          )}

          {!editing && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <KeyRound className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.roles')}
              </div>
              <p className="mb-3 text-xs text-slate-500 dark:text-neutral-500">{t('pages.users.rolesHint')}</p>
              {(allRoles ?? []).length === 0 ? (
                <span className="text-xs text-slate-500 dark:text-neutral-500">{t('fields.noRoles')}</span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {allRoles.map((r) => {
                    const checked = (form.role_ids ?? []).includes(r.role_id)
                    return (
                      <button
                        key={r.role_id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            role_ids: checked
                              ? f.role_ids.filter((id) => id !== r.role_id)
                              : [...f.role_ids, r.role_id],
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                          checked
                            ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                            : 'border-slate-200 bg-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-200'
                        }`}
                      >
                        {tRole(r.role_name)}
                      </button>
                    )
                  })}
                </div>
              )}
              {teacherLinkField && <div className="mt-3">{teacherLinkField}</div>}
            </div>
          )}

          {editing && canUpdate && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              {ORG_LEVELS.some((l) => hasPermission(l.perm)) && (
                <div className="mb-3">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    <Building2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    {t('fields.organizationScope')}
                  </div>
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {(editing.organizations ?? []).length === 0 && (
                      <span className="text-xs text-slate-500 dark:text-neutral-500">{t('fields.noScope')}</span>
                    )}
                    {(editing.organizations ?? []).map((org) => (
                      <span
                        key={org.user_organization_id}
                        className="inline-flex items-center gap-1 rounded-full bg-sky-50 py-1 pe-1.5 ps-3 text-xs font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                      >
                        {orgName(org)}
                        <Tooltip content={t('crud.delete')}>
                          <button
                            type="button"
                            onClick={() => removeOrganization(org)}
                            disabled={orgBusy}
                            className="rounded-full p-0.5 transition hover:bg-sky-100 dark:hover:bg-sky-900"
                            aria-label={t('crud.delete')}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Tooltip>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-40">
                      <Combobox
                        options={ORG_LEVELS.filter((l) => hasPermission(l.perm)).map((l) => ({
                          value: l.level,
                          label: t(`fields.${l.level}`),
                        }))}
                        value={orgLevel}
                        onChange={onOrgLevelChange}
                        placeholder={t('fields.selectOption')}
                        searchPlaceholder={t('crud.search')}
                        emptyMessage={t('crud.noResults')}
                        searchable={false}
                        disabled={orgBusy}
                      />
                    </div>
                    <div className="w-48">
                      <Combobox
                        options={orgOptions.map((o) => {
                          const level = ORG_LEVELS.find((l) => l.level === orgLevel)
                          return { value: String(o[level?.idKey]), label: o[level?.nameKey] }
                        })}
                        value={orgValue}
                        onChange={setOrgValue}
                        placeholder={`${t('fields.selectOption')}…`}
                        searchPlaceholder={t('crud.search')}
                        emptyMessage={t('crud.noResults')}
                        disabled={orgBusy}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={assignOrganization}
                      disabled={orgBusy || !orgValue}
                      className="btn-primary text-sm"
                    >
                      <Plus className="h-4 w-4" />
                      {t('fields.assignScope')}
                    </button>
                  </div>
                  {orgError && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{orgError}</p>}
                </div>
              )}
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <KeyRound className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.roles')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(editing.roles ?? []).length === 0 && (
                  <span className="text-xs text-slate-500 dark:text-neutral-500">{t('fields.noRoles')}</span>
                )}
                {(editing.roles ?? []).map((r) => (
                  <span
                    key={r.role_id}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                  >
                    {tRole(r.role_name)}
                    <Tooltip content={t('crud.delete')}>
                      <button
                        type="button"
                        onClick={() => removeRole(r.role_id)}
                        disabled={assigning}
                        className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                        aria-label={t('crud.delete')}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Tooltip>
                  </span>
                ))}
              </div>
              {unassignedRoles.length > 0 && (
                <div className="mt-3 flex items-center gap-2">
                  <div className="w-48">
                    <Combobox
                      options={[
                        { value: '', label: `${t('fields.assignRole')}…` },
                        ...unassignedRoles.map((r) => ({ value: String(r.role_id), label: tRole(r.role_name) })),
                      ]}
                      value=""
                      onChange={(v) => {
                        if (v) assignRole(Number(v))
                      }}
                      placeholder={`${t('fields.assignRole')}…`}
                      searchPlaceholder={t('crud.search')}
                      emptyMessage={t('crud.noResults')}
                      disabled={assigning}
                    />
                  </div>
                </div>
              )}
              {teacherLinkField && <div className="mt-3">{teacherLinkField}</div>}
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.users.deleteHint')}
      />

      <ConfirmDialog
        open={Boolean(signingOut)}
        onClose={() => setSigningOut(null)}
        onConfirm={handleForceSignOut}
        busy={signOutBusy}
        title={t('pages.users.forceSignOut')}
        message={t('pages.users.forceSignOutConfirm')}
        confirmLabel={t('pages.users.forceSignOut')}
        busyLabel={t('pages.users.forceSignOut')}
        hint={t('pages.users.forceSignOutHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
