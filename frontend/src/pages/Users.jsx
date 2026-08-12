import { useEffect, useState } from 'react'
import { KeyRound, Pencil, Plus, Search, Trash2, UserRound, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import { bulkDelete } from '../utils/bulkActions'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import CopyButton from '../components/CopyButton'
import { Field, FormError, PageHeader, StatusBadge } from '../components/ui'

const EMPTY = { username: '', email: '', password: '', status: 'active' }

export default function Users() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/users')
  const [allRoles, setAllRoles] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [assigning, setAssigning] = useState(false)

  const canCreate = hasPermission('user.create')
  const canUpdate = hasPermission('user.update')
  const canDelete = hasPermission('user.delete')

  useEffect(() => {
    api('/roles?per_page=100')
      .then((res) => setAllRoles(res.data.data ?? []))
      .catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ username: row.username, email: row.email ?? '', password: '', status: row.status })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = {
      username: form.username,
      email: form.email || null,
      status: form.status,
    }
    if (form.password) payload.password = form.password
    try {
      if (editing) {
        await crud.update(editing.user_id, payload)
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } else {
        if (!form.password) {
          setFormError(t('pages.users.passwordRequired'))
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
          roles: [],
        })
        setForm((f) => ({ ...f, password: '' }))
      }
    } catch (err) {
      setFormError(err.message)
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
      toast.error(err.message || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function assignRole(roleId) {
    if (!editing) return
    setAssigning(true)
    try {
      await api(`/users/${editing.user_id}/roles`, { method: 'POST', body: { role_id: roleId } })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) => {
        if (!prev) return prev
        const role = allRoles.find((r) => r.role_id === roleId)
        if (!role) return prev
        return { ...prev, roles: [...(prev.roles ?? []), role] }
      })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setAssigning(false)
    }
  }

  async function removeRole(roleId) {
    if (!editing) return
    setAssigning(true)
    try {
      await api(`/users/${editing.user_id}/roles/${roleId}`, { method: 'DELETE' })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) =>
        prev ? { ...prev, roles: (prev.roles ?? []).filter((r) => r.role_id !== roleId) } : prev,
      )
    } catch (err) {
      toast.error(err.message)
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
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <UserRound className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
              <span className="truncate">{row.username}</span>
              <CopyButton value={row.username} />
            </p>
            {row.email && <p className="text-xs text-slate-400 dark:text-neutral-500">{row.email}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'roles',
      header: t('fields.roles'),
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles ?? []).length === 0 ? (
            <span className="text-xs text-slate-400 dark:text-neutral-500">—</span>
          ) : (
            (row.roles ?? []).map((r) => (
              <span
                key={r.role_id}
                className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
              >
                {r.role_name}
              </span>
            ))
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: t('fields.status'),
      render: (row) => <StatusBadge status={row.status} />,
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
                className="input ps-9 py-2 text-sm sm:w-56"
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
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        error={crud.error}
        onRetry={crud.reload}
Users
        {...bulkDelete(crud, t, toast, 'user_id', canDelete, formatNumber)}
      />

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('pages.users.edit') : t('pages.users.add')}
        wide
        footer={
          <>
            <button onClick={() => setModalOpen(false)} disabled={saving} className="btn-ghost">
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
          <Field label={t('fields.password')} required={!editing} hint={editing ? t('fields.passwordHint') : undefined}>
            <input
              type="password"
              className="input"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              minLength={8}
              required={!editing}
              autoComplete="new-password"
            />
          </Field>
          <Field label={t('fields.status')}>
            <select
              className="input"
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="active">{t('fields.active')}</option>
              <option value="inactive">{t('fields.inactive')}</option>
            </select>
          </Field>

          {editing && canUpdate && (
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <KeyRound className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.roles')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(editing.roles ?? []).length === 0 && (
                  <span className="text-xs text-slate-400 dark:text-neutral-500">{t('fields.noRoles')}</span>
                )}
                {(editing.roles ?? []).map((r) => (
                  <span
                    key={r.role_id}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                  >
                    {r.role_name}
                    <button
                      type="button"
                      onClick={() => removeRole(r.role_id)}
                      disabled={assigning}
                      className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                      aria-label={t('crud.delete')}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              {unassignedRoles.length > 0 && (
                <div className="mt-3 flex items-center gap-2">
                  <select
                    className="input py-1.5 text-sm"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) assignRole(Number(e.target.value))
                    }}
                    disabled={assigning}
                  >
                    <option value="">{t('fields.assignRole')}…</option>
                    {unassignedRoles.map((r) => (
                      <option key={r.role_id} value={r.role_id}>
                        {r.role_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
    </div>
  )
}
