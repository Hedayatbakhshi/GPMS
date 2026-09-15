import { useRef, useState, useMemo } from 'react'
import { AlertTriangle, CheckSquare, KeyRound, Pencil, Plus, Search, ShieldCheck, Trash2, XSquare } from 'lucide-react'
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
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { role_name: '', description: '' }

export default function Roles() {
  const { t, formatNumber, tRole, tPerm, tPermDesc, dir } = useLanguage()
  const isRtl = dir === 'rtl'
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/roles')
  const { env: permsEnv, error: permsError } = useOptions('/permissions?per_page=500')
  const allPermissions = permsEnv?.data?.data ?? []
  const permsState = permsEnv ? 'ready' : permsError ? 'error' : 'loading'
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  // Permission ids currently checked for the role being edited.
  const [checkedPerms, setCheckedPerms] = useState(new Set())
  // Snapshot of the role's permissions when the modal opened — the diff
  // against `checkedPerms` is applied to the server only on Save.
  const [originalPermIds, setOriginalPermIds] = useState(new Set())
  // Free-text filter for the permission list inside the edit modal.
  const [permFilter, setPermFilter] = useState('')
  // Guards the async role-detail fetch in openEdit against stale responses.
  const openRoleId = useRef(null)
  const permListRef = useRef(null)

  // Guard against leaving the page with unsaved edits in the modal. Permission
  // toggles are buffered until Save, so treat any change from the snapshot
  // (originalPermIds) as dirty too.
  const permsChanged =
    modalOpen &&
    ([...checkedPerms].some((id) => !originalPermIds.has(id)) ||
      [...originalPermIds].some((id) => !checkedPerms.has(id)))
  const dirty = useDirtyModalForm(form, modalOpen) || permsChanged
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))

  const canCreate = hasPermission('role.create')
  const canUpdate = hasPermission('role.update')
  const canDelete = hasPermission('role.delete')
  const canAssign = hasPermission('role.assign-permission')

  async function openCreate() {
    openRoleId.current = null
    setEditing(null)
    setForm(EMPTY)
    setCheckedPerms(new Set())
    setOriginalPermIds(new Set())
    setPermFilter('')
    setFormError(null)
    setModalOpen(true)
  }

  async function openEdit(row) {
    openRoleId.current = row.role_id
    setEditing(row)
    setForm({ role_name: row.role_name, description: row.description ?? '' })
    setFormError(null)
    setCheckedPerms(new Set())
    setOriginalPermIds(new Set())
    setPermFilter('')
    setModalOpen(true)
    try {
      const res = await api(`/roles/${row.role_id}`)
      if (openRoleId.current !== row.role_id) return // stale response, ignore
      const names = res.data.permissions ?? []
      const ids = new Set(
        allPermissions.filter((p) => names.includes(p.permission_name)).map((p) => p.permission_id),
      )
      setCheckedPerms(ids)
      setOriginalPermIds(new Set(ids))
    } catch {
      // Permission list stays empty; the user can still edit basic fields.
    }
  }

  // Apply the permission diff (original → current) for the given role.
  async function syncPermissions(roleId) {
    if (!canAssign) return
    const toAdd = [...checkedPerms].filter((id) => !originalPermIds.has(id))
    const toRemove = [...originalPermIds].filter((id) => !checkedPerms.has(id))
    await Promise.all([
      ...toAdd.map((id) =>
        api(`/roles/${roleId}/permissions`, { method: 'POST', body: { permission_id: id } }),
      ),
      ...toRemove.map((id) => api(`/roles/${roleId}/permissions/${id}`, { method: 'DELETE' })),
    ])
    setOriginalPermIds(new Set(checkedPerms))
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.role_id, form)
        await syncPermissions(editing.role_id)
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } else {
        const created = await crud.create(form)
        await syncPermissions(created.id)
        await crud.reload()
        toast.success(t('crud.created'))
        setModalOpen(false)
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
      await crud.remove(deleting.role_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t) || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  // Local-only toggle — nothing touches the server until Save.
  function togglePermission(permId) {
    if (!editing || !canAssign || permsState !== 'ready') return
    setCheckedPerms((prev) => {
      const next = new Set(prev)
      if (next.has(permId)) next.delete(permId)
      else next.add(permId)
      return next
    })
  }

  // Descriptions live in the DB in English; system roles get translated via
  // rolesDesc.<name> keys — custom roles fall back to their stored text.
  const roleDescription = (row) => {
    const key = `rolesDesc.${row.role_name}`
    const translated = t(key)
    return translated === key ? row.description : translated
  }

  // Permission filter inside the edit modal. Matches the raw permission code,
  // its translated label, or the description; dots/underscores count as
  // spaces so "user update" also finds `user.update`.
  const permQuery = permFilter.trim().toLowerCase().replace(/[._]+/g, ' ')
  const normalizePermText = (text) => String(text).toLowerCase().replace(/[._]+/g, ' ')
  const filteredPermissions =
    permQuery === ''
      ? allPermissions
      : allPermissions.filter((p) =>
          [p.permission_name, tPerm(p.permission_name), p.description ?? ''].some((text) =>
            normalizePermText(text).includes(permQuery),
          ),
        )

  // Group permissions by module (e.g. "user" from "user.view")
  const permGroups = useMemo(() => {
    const MODULE_LABELS = {
      user: 'fields.groupUser',
      role: 'fields.groupRole',
      permission: 'fields.groupPermission',
      university: 'fields.groupUniversity',
      faculty: 'fields.groupFaculty',
      department: 'fields.groupDepartment',
      degree: 'fields.groupDegree',
      'educational-plan': 'fields.groupEducationalPlan',
      class: 'fields.groupClass',
      semester: 'fields.groupSemester',
      subject: 'fields.groupSubject',
      student: 'fields.groupStudent',
      'student-program': 'fields.groupStudentProgram',
      'supervisor-teacher': 'fields.groupSupervisorTeacher',
      suggestion: 'fields.groupSuggestion',
      committee: 'fields.groupCommittee',
      proposal: 'fields.groupProposal',
      'progress-report': 'fields.groupProgressReport',
      verification: 'fields.groupVerification',
      commitment: 'fields.groupCommitment',
      evaluation: 'fields.groupEvaluation',
      criterion: 'fields.groupCriterion',
      defense: 'fields.groupDefense',
      'receiving-document': 'fields.groupReceivingDocument',
      library: 'fields.groupLibrary',
      librarian: 'fields.groupLibrarian',
      document: 'fields.groupDocument',
      checklist: 'fields.groupChecklist',
      dashboard: 'fields.groupDashboard',
      system: 'fields.groupSystem',
      teacher: 'fields.groupTeacher',
    }
    const map = new Map()
    for (const p of filteredPermissions) {
      const module = p.permission_name.split('.')[0]
      if (!map.has(module)) {
        map.set(module, {
          module,
          labelKey: MODULE_LABELS[module],
          label: MODULE_LABELS[module] ? t(MODULE_LABELS[module]) : module,
          items: [],
        })
      }
      map.get(module).items.push(p)
    }
    // Sort each group: checked first, then by name
    for (const group of map.values()) {
      group.items.sort((a, b) => {
        const aChecked = checkedPerms.has(a.permission_id)
        const bChecked = checkedPerms.has(b.permission_id)
        if (aChecked !== bChecked) return aChecked ? -1 : 1
        return a.permission_name.localeCompare(b.permission_name)
      })
    }
    return Array.from(map.values())
  }, [filteredPermissions, checkedPerms, t])

  const allPermIds = useMemo(() => allPermissions.map((p) => p.permission_id), [allPermissions])
  const allChecked = allPermIds.length > 0 && allPermIds.every((id) => checkedPerms.has(id))

  // Keyboard navigation for the permission list: ArrowUp/Down to move focus,
  // Space/Enter to toggle, Home/End to jump to first/last item.
  function handlePermKeyDown(e) {
    const container = permListRef.current
    if (!container) return
    const checkboxes = Array.from(container.querySelectorAll('input[type="checkbox"]:not([disabled])'))
    if (!checkboxes.length) return
    const idx = checkboxes.indexOf(document.activeElement)
    if (idx === -1 && !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return

    let nextIdx = idx

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (idx >= checkboxes.length - 1) return
      nextIdx = idx + 1
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (idx <= 0) return
      nextIdx = idx - 1
    } else if (e.key === 'Home') {
      e.preventDefault()
      nextIdx = 0
    } else if (e.key === 'End') {
      e.preventDefault()
      nextIdx = checkboxes.length - 1
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      checkboxes[idx]?.click()
      return
    } else {
      return
    }

    const target = checkboxes[nextIdx]
    // Save scroll position before focus — browser auto-scroll fights us.
    const savedScroll = container.scrollTop
    target.focus()
    // Immediately restore, then manually adjust.
    requestAnimationFrame(() => {
      container.scrollTop = savedScroll
      const containerRect = container.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      if (targetRect.top < containerRect.top) {
        container.scrollTop -= containerRect.top - targetRect.top + 8
      } else if (targetRect.bottom > containerRect.bottom) {
        container.scrollTop += targetRect.bottom - containerRect.bottom + 8
      }
    })
  }

  const columns = [
    {
      key: 'role',
      header: t('fields.roleName'),
      className: 'text-start',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 dark:text-white">{tRole(row.role_name)}</p>
            {roleDescription(row) && <p className="truncate text-xs text-slate-500 dark:text-neutral-500">{roleDescription(row)}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'permissions',
      header: t('fields.permissions'),
      className: 'text-center',
      render: (row) => (
        <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
          <KeyRound className="h-3 w-3" />
          {t('fields.permissionsCount').replace('{count}', String(row.permissions_count ?? 0))}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-44 text-end',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {canUpdate && (
            <button onClick={() => openEdit(row)} className="btn-ghost gap-1 px-2 py-1.5 text-xs font-semibold" aria-label={t('crud.edit')}>
              <Pencil className="h-3.5 w-3.5" />
              {t('crud.edit')}
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setDeleting(row)}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40"
              aria-label={t('crud.delete')}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('crud.delete')}
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.roles.title')}
        subtitle={t('pages.roles.subtitle')}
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
                {t('pages.roles.add')}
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
        {...bulkDelete(crud, t, toast, 'role_id', canDelete, formatNumber)}
      />

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.roles.edit') : t('pages.roles.add')}
        wide
        xlWide={Boolean(editing && canAssign)}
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
          {editing && canAssign ? (
            <div className="grid gap-6 lg:grid-cols-5">
              <div className="space-y-4 lg:col-span-2">
                <Field label={t('fields.roleName')} required>
                  <input
                    className="input"
                    value={form.role_name}
                    onChange={(e) => setForm((f) => ({ ...f, role_name: e.target.value }))}
                    required
                  />
                </Field>
                <Field label={t('fields.description')}>
                  <textarea
                    className="input min-h-32 resize-y"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </Field>
              </div>
              <div className="self-start rounded-2xl border border-slate-200 lg:col-span-3 dark:border-neutral-700">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-neutral-700">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                  <ShieldCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  {t('fields.permissions')}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 dark:text-neutral-500">
                    {t('fields.permissionsCount').replace('{count}', String(checkedPerms.size))}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckedPerms(allChecked ? new Set() : new Set(allPermIds))}
                    className="flex items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-400/25 dark:text-brand-400 dark:hover:text-brand-300"
                  >
                    {allChecked ? <XSquare className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
                    {allChecked ? t('crud.deselectAll') : t('crud.selectAll')}
                  </button>
                </div>
              </div>

              {permsState === 'loading' && (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-500">{t('common.loading')}</p>
              )}
              {permsState === 'error' && (
                <div className="m-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t('common.error')}</span>
                </div>
              )}
              {permsState === 'ready' && (
                <>
                  {/* Search */}
                  <div className="sticky top-0 z-10 border-b border-slate-100 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
                    <div className="relative">
                      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={permFilter}
                        onChange={(e) => setPermFilter(e.target.value)}
                        placeholder={t('fields.searchPermissions')}
                        aria-label={t('fields.searchPermissions')}
                        className="search-input ps-9"
                      />
                    </div>
                  </div>

                  {/* Permission groups */}
                  <div
                    ref={permListRef}
                    onKeyDown={handlePermKeyDown}
                    className="max-h-[50vh] overflow-y-auto overscroll-contain p-2"
                    tabIndex={-1}
                  >
                    {permGroups.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-500">
                        {t('fields.noPermissionsMatch')}
                      </p>
                    ) : (
                      permGroups.map((group) => {
                        const groupChecked = group.items.every((p) => checkedPerms.has(p.permission_id))
                        const groupPartial = !groupChecked && group.items.some((p) => checkedPerms.has(p.permission_id))
                        const checkedCount = group.items.filter((p) => checkedPerms.has(p.permission_id)).length

                        return (
                          <div key={group.module} className="mb-2">
                            {/* Group header — sticky */}
                            <div className="sticky top-0 z-[1] flex items-center gap-2 bg-white/80 px-2 py-1.5 backdrop-blur-sm dark:bg-neutral-900/80">
                              <button
                                type="button"
                                onClick={() => {
                                  const ids = group.items.map((p) => p.permission_id)
                                  setCheckedPerms((prev) => {
                                    const next = new Set(prev)
                                    for (const id of ids) {
                                      if (groupChecked) next.delete(id)
                                      else next.add(id)
                                    }
                                    return next
                                  })
                                }}
                                className="flex items-center gap-2 rounded-md text-xs font-semibold text-slate-700 transition hover:text-slate-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-400/25 dark:text-neutral-300 dark:hover:text-white"
                              >
                                <span
                                  className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                                    groupChecked
                                      ? 'border-brand-500 bg-brand-500 text-white'
                                      : groupPartial
                                        ? 'border-brand-500 bg-brand-500/20 text-brand-500'
                                        : 'border-slate-300 bg-white dark:border-neutral-600 dark:bg-neutral-800'
                                  }`}
                                >
                                  {groupChecked && <CheckSquare className="h-3 w-3" />}
                                  {groupPartial && !groupChecked && <span className="h-1.5 w-1.5 rounded-sm bg-brand-500" />}
                                </span>
                                {group.label}
                              </button>
                              <span className="text-[11px] text-slate-400 dark:text-neutral-500">
                                {checkedCount}/{group.items.length}
                              </span>
                            </div>

                            {/* Group items */}
                            <div className="space-y-0.5 ps-6">
                              {group.items.map((p) => {
                                const checked = checkedPerms.has(p.permission_id)
                                return (
                                <label
                                  key={p.permission_id}
                                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-sm transition ${
                                    checked
                                      ? 'bg-brand-50/80 dark:bg-brand-950/30'
                                      : 'hover:bg-slate-50 dark:hover:bg-neutral-800/50'
                                  }`}
                                >
                                  <span className="min-w-0">
                                    <span className="block font-medium text-slate-800 dark:text-neutral-200">
                                      {tPerm(p.permission_name)}
                                    </span>
                                    {p.description && (
                                      <span className="block text-xs text-slate-500 dark:text-neutral-500">
                                        {tPermDesc(p.permission_name)}
                                      </span>
                                    )}
                                  </span>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => togglePermission(p.permission_id)}
                                    tabIndex={0}
                                    className="peer sr-only"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                                      checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-neutral-600'
                                    } peer-focus-visible:ring-1 peer-focus-visible:ring-brand-400/25 peer-focus-visible:ring-offset-0`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                                        checked ? (isRtl ? '-translate-x-4' : 'translate-x-4') : 'translate-x-0'
                                      }`}
                                    />
                                  </span>
                                </label>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </>
              )}
            </div>
            </div>
          ) : (
            <>
              <Field label={t('fields.roleName')} required>
                <input
                  className="input"
                  value={form.role_name}
                  onChange={(e) => setForm((f) => ({ ...f, role_name: e.target.value }))}
                  required
                />
              </Field>
              <Field label={t('fields.description')}>
                <textarea
                  className="input min-h-20 resize-y"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </Field>
              {editing && !canAssign && (
                <p className="text-xs text-slate-500 dark:text-neutral-500">
                  {t('fields.permissionsCount').replace('{count}', String(checkedPerms.size))}
                </p>
              )}
            </>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.roles.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
