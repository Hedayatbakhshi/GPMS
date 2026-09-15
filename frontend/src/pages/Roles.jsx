import { useRef, useState } from 'react'
import { AlertTriangle, KeyRound, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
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
  const { t, formatNumber, tRole, tPerm, tPermDesc } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/roles')
  const { env: permsEnv, error: permsError } = useOptions('/permissions?per_page=500')
  const allPermissions = permsEnv?.data?.data ?? []
  const permsState = permsEnv ? 'ready' : permsError ? 'error' : 'loading'
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  // Permission ids currently checked for the role being edited.
  const [checkedPerms, setCheckedPerms] = useState(new Set())
  // Free-text filter for the permission list inside the edit modal.
  const [permFilter, setPermFilter] = useState('')
  const [permBusy, setPermBusy] = useState(null)
  // Guards the async role-detail fetch in openEdit against stale responses.
  const openRoleId = useRef(null)

  const canCreate = hasPermission('role.create')
  const canUpdate = hasPermission('role.update')
  const canDelete = hasPermission('role.delete')
  const canAssign = hasPermission('role.assign-permission')

  async function openCreate() {
    openRoleId.current = null
    setEditing(null)
    setForm(EMPTY)
    setCheckedPerms(new Set())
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
    } catch {
      // Permission list stays empty; the user can still edit basic fields.
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.role_id, form)
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } else {
        const created = await crud.create(form)
        await crud.reload()
        toast.success(t('crud.created'))
        // Switch to edit mode so permissions can be attached immediately.
        setEditing({ role_id: created.id, role_name: form.role_name, description: form.description })
        setCheckedPerms(new Set())
      }
      // Permission toggles are applied live; nothing further to save.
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

  async function togglePermission(permId) {
    if (!editing || !canAssign || permsState !== 'ready') return
    const has = checkedPerms.has(permId)
    setPermBusy(permId)
    try {
      if (has) {
        await api(`/roles/${editing.role_id}/permissions/${permId}`, { method: 'DELETE' })
      } else {
        await api(`/roles/${editing.role_id}/permissions`, {
          method: 'POST',
          body: { permission_id: permId },
        })
      }
      setCheckedPerms((prev) => {
        const next = new Set(prev)
        if (has) next.delete(permId)
        else next.add(permId)
        return next
      })
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setPermBusy(null)
    }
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

          {editing && canAssign && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                  <ShieldCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  {t('fields.permissions')}
                </div>
                <span className="text-xs text-slate-500 dark:text-neutral-500">
                  {t('fields.permissionsCount').replace('{count}', String(checkedPerms.size))}
                </span>
              </div>
              {permsState === 'loading' && (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-500">{t('common.loading')}</p>
              )}
              {permsState === 'error' && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t('common.error')}</span>
                </div>
              )}
              {permsState === 'ready' && (
                <>
                  <div className="relative mb-3">
                    <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={permFilter}
                      onChange={(e) => setPermFilter(e.target.value)}
                      placeholder={t('fields.searchPermissions')}
                      aria-label={t('fields.searchPermissions')}
                      className="input ps-9"
                    />
                  </div>
                  {filteredPermissions.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-500">
                      {t('fields.noPermissionsMatch')}
                    </p>
                  ) : (
                    <div className="grid max-h-64 gap-1 overflow-y-auto pe-1 sm:grid-cols-2">
                      {filteredPermissions.map((p) => (
                        <label
                          key={p.permission_id}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition ${
                            checkedPerms.has(p.permission_id)
                              ? 'border-brand-300 bg-brand-50 dark:border-brand-800 dark:bg-brand-950/40'
                              : 'border-slate-200 hover:bg-slate-50 dark:border-neutral-700 dark:hover:bg-neutral-800/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checkedPerms.has(p.permission_id)}
                            disabled={permBusy === p.permission_id}
                            onChange={() => togglePermission(p.permission_id)}
                            className="h-4 w-4 accent-brand-600"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-slate-800 dark:text-neutral-200">
                              {tPerm(p.permission_name)}
                            </span>
                            {p.description && (
                              <span className="block truncate text-xs text-slate-500 dark:text-neutral-500">
                                {tPermDesc(p.permission_name)}
                              </span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </>
              )}
              <p className="mt-3 text-xs text-slate-500 dark:text-neutral-500">
                {permBusy ? t('common.loading') : ''}
              </p>
            </div>
          )}
          {editing && !canAssign && (
            <p className="text-xs text-slate-500 dark:text-neutral-500">
              {t('fields.permissionsCount').replace('{count}', String(checkedPerms.size))}
            </p>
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
