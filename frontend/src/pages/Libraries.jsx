import { useEffect, useMemo, useRef, useState } from 'react'
import { Library, Pencil, Plus, Search, Trash2, UserRound, X } from 'lucide-react'
import { api } from '../api/client'
import { createSessionCache } from '../utils/sessionCache'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import DataTable from '../components/DataTable'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { toWesternDigits } from '../utils/validation'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { library_name: '', library_type: 'faculty', faculty_id: '', university_id: '' }
const EMPTY_LIBRARIAN = { librarian_name: '', phone: '' }

// /libraries responses are cached for the session, stale-while-revalidate
// style — returning to the page paints the last-known rows instantly while
// the mount effect refreshes them in the background (same behaviour the
// CRUD tables got from useCrud). The libraries index returns a plain
// (non-paginated) array, so the cache stores the rows array directly. The
// entry is mirrored to sessionStorage so it survives a page reload.
const LIBRARY_URL = '/libraries'
const LIBRARY_CACHE_MAX = 10
const _libraryCache = createSessionCache({ namespace: 'libraries', maxEntries: LIBRARY_CACHE_MAX })

function rememberLibraries(url, rows) {
  _libraryCache.set(url, rows)
}

export default function Libraries() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  // Seed the first paint from the session cache so returning to the page
  // shows the last-known rows with no loading flash; a truly first visit
  // (nothing cached) keeps the loading state until the fetch lands.
  const initialRows = _libraryCache.get(LIBRARY_URL)
  const [rows, setRows] = useState(() => initialRows ?? [])
  const [loading, setLoading] = useState(() => !initialRows)
  const [error, setError] = useState(null)
  const [typeFilter, setTypeFilter] = useState('')
  const [search, setSearch] = useState('')
  const { env: universitiesEnv } = useOptions('/universities?per_page=100')
  const { env: facultiesEnv } = useOptions('/faculties?per_page=100')
  const universities = universitiesEnv?.data?.data ?? []
  const faculties = facultiesEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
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
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [librarians, setLibrarians] = useState([])
  const [librarianForm, setLibrarianForm] = useState(EMPTY_LIBRARIAN)
  const [librarianBusy, setLibrarianBusy] = useState(false)
  const detailReqRef = useRef(0)

  const canCreate = hasPermission('library.create')
  const canUpdate = hasPermission('library.update')
  const canDelete = hasPermission('library.delete')

  async function load() {
    // Cached rows (any age) paint instantly — this is a background refresh;
    // a truly new request (first visit) shows the loading state until it lands.
    const cached = _libraryCache.get(LIBRARY_URL)
    if (cached) {
      setRows(cached)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const res = await api(LIBRARY_URL)
      const next = res.data ?? []
      rememberLibraries(LIBRARY_URL, next)
      setRows(next)
    } catch (err) {
      // Stale rows are better than an error flash when we already have
      // something cached to show.
      if (!cached) setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (typeFilter && r.library_type !== typeFilter) return false
      if (q && !r.library_name.toLowerCase().includes(q)) return false
      return true
    })
  }, [rows, typeFilter, search])

  async function loadLibrarians(libraryId, reqId = detailReqRef.current) {
    const res = await api(`/libraries/${libraryId}`)
    if (reqId !== detailReqRef.current) return
    setLibrarians(res.data.librarians ?? [])
  }

  function openCreate() {
    detailReqRef.current += 1
    setEditing(null)
    setForm(EMPTY)
    setLibrarians([])
    setLibrarianForm(EMPTY_LIBRARIAN)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function openEdit(row) {
    const reqId = ++detailReqRef.current
    setEditing(row)
    setForm({
      library_name: row.library_name,
      library_type: row.library_type,
      faculty_id: row.faculty_id ?? '',
      university_id: row.university_id ?? '',
    })
    setLibrarians([])
    setLibrarianForm(EMPTY_LIBRARIAN)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
    try {
      await loadLibrarians(row.library_id, reqId)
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
    const ownerKey = form.library_type === 'faculty' ? 'faculty_id' : 'university_id'
    const missing = ['library_type', ownerKey].filter((k) => !form[k])
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, t('validation.required')])))
      setSaving(false)
      return
    }
    const payload = {
      library_name: form.library_name,
      library_type: form.library_type,
      faculty_id: form.library_type === 'faculty' && form.faculty_id ? Number(form.faculty_id) : null,
      university_id: form.library_type === 'university' && form.university_id ? Number(form.university_id) : null,
    }
    try {
      if (editing) {
        await api(`/libraries/${editing.library_id}`, { method: 'PUT', body: payload })
        toast.success(t('crud.updated'))
      } else {
        await api('/libraries', { method: 'POST', body: payload })
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
      await load()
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
      await api(`/libraries/${deleting.library_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      setDeleting(null)
      await load()
    } catch (err) {
      toast.error(translateError(err, t))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  // ---- librarians (FR-173..177) ----

  async function addLibrarian(e) {
    e.preventDefault()
    if (!editing || !librarianForm.librarian_name.trim()) return
    setLibrarianBusy(true)
    try {
      await api(`/libraries/${editing.library_id}/librarians`, { method: 'POST', body: librarianForm })
      toast.success(t('crud.updated'))
      setLibrarianForm(EMPTY_LIBRARIAN)
      await loadLibrarians(editing.library_id)
      await load()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setLibrarianBusy(false)
    }
  }

  async function removeLibrarian(librarian) {
    if (!editing) return
    setLibrarianBusy(true)
    try {
      await api(`/libraries/${editing.library_id}/librarians/${librarian.librarian_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      await loadLibrarians(editing.library_id)
      await load()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setLibrarianBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: t('fields.libraryName'),
      className: 'text-center',
      render: (row) => (
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <Library className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">{row.library_name}</p>
            <p className="text-xs text-slate-500 dark:text-neutral-500">
              {row.faculty_id ? `${row.faculty?.faculty_name ?? `#${row.faculty_id}`}${row.faculty?.department ? ` · ${row.faculty.department.department_name}` : ''}` : row.university?.university_name ?? `#${row.university_id}`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('fields.libraryType'),
      className: 'text-center',
      render: (row) => (
        <span
          className={`badge ${
            row.library_type === 'university'
              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
          }`}
        >
          {row.library_type === 'university' ? t('fields.typeUniversity') : t('fields.typeFaculty')}
        </span>
      ),
    },
    {
      key: 'librarians',
      header: t('fields.librarians'),
      className: 'text-center',
      render: (row) => <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{row.librarians_count ?? 0}</span>,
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
        title={t('pages.libraries.title')}
        subtitle={t('pages.libraries.subtitle')}
        actions={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('crud.search')}
                className="input ps-9 py-2 text-sm sm:w-48"
                aria-label={t('crud.search')}
              />
            </div>
            <div className="w-40">
              <Combobox
                options={[
                  { value: '', label: t('fields.libraryType') },
                  { value: 'faculty', label: t('fields.typeFaculty') },
                  { value: 'university', label: t('fields.typeUniversity') },
                ]}
                value={typeFilter}
                onChange={setTypeFilter}
                placeholder={t('fields.libraryType')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.libraryType')}
                searchable={false}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.libraries.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey="library_id"
        tableId="libraries"
        loading={loading}
        error={error}
        onRetry={load}
        meta={{
          total: filtered.length,
          current_page: 1,
          last_page: 1,
          from: filtered.length ? 1 : null,
          to: filtered.length,
        }}
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.libraries.edit') : t('pages.libraries.add')}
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
            <Field label={t('fields.libraryName')} required>
              <input
                className="input"
                value={form.library_name}
                onChange={(e) => setForm((f) => ({ ...f, library_name: e.target.value }))}
                required
              />
            </Field>
            <Field label={t('fields.libraryType')} required error={fieldErrors.library_type}>
              <Combobox
                options={[
                  { value: 'faculty', label: t('fields.typeFaculty') },
                  { value: 'university', label: t('fields.typeUniversity') },
                ]}
                value={form.library_type}
                onChange={(v) => {
                  setForm((f) => ({ ...f, library_type: v }))
                  setFieldErrors((fe) => ({ ...fe, library_type: undefined }))
                }}
                placeholder={t('fields.selectOption')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.libraryType')}
                searchable={false}
                invalid={Boolean(fieldErrors.library_type)}
              />
            </Field>
            {form.library_type === 'faculty' ? (
              <Field label={t('fields.faculty')} required error={fieldErrors.faculty_id}>
                <Combobox
                  options={faculties.map((x) => ({
                    value: String(x.faculty_id),
                    label: x.faculty_name,
                  }))}
                  value={form.faculty_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, faculty_id: v }))
                    setFieldErrors((fe) => ({ ...fe, faculty_id: undefined }))
                  }}
                  placeholder={t('fields.selectFaculty')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.faculty')}
                  invalid={Boolean(fieldErrors.faculty_id)}
                />
              </Field>
            ) : (
              <Field label={t('fields.university')} required error={fieldErrors.university_id}>
                <Combobox
                  options={universities.map((x) => ({
                    value: String(x.university_id),
                    label: x.university_name,
                  }))}
                  value={form.university_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, university_id: v }))
                    setFieldErrors((fe) => ({ ...fe, university_id: undefined }))
                  }}
                  placeholder={t('fields.selectUniversity')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.university')}
                  invalid={Boolean(fieldErrors.university_id)}
                />
              </Field>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-neutral-500">{t('pages.libraries.orgLevelHint')}</p>

          {editing && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <UserRound className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.librarians')}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {librarians.length === 0 && (
                  <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>
                )}
                {librarians.map((l) => (
                  <span
                    key={l.librarian_id}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                  >
                    {l.librarian_name}
                    {l.phone ? <span className="text-brand-500">· {l.phone}</span> : null}
                    <Tooltip content={t('crud.delete')}>
                      <button
                        type="button"
                        onClick={() => removeLibrarian(l)}
                        disabled={librarianBusy}
                        className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                        aria-label={t('crud.delete')}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Tooltip>
                  </span>
                ))}
              </div>

              {canUpdate && (
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                  <div className="mb-3 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    {t('fields.addLibrarian')}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      className="input py-2 text-sm"
                      placeholder={t('fields.librarianName')}
                      value={librarianForm.librarian_name}
                      onChange={(e) => setLibrarianForm((f) => ({ ...f, librarian_name: e.target.value }))}
                    />
                    <input
                      className="input py-2 text-sm"
                      dir="ltr"
                      inputMode="tel"
                      placeholder={t('fields.phone')}
                      value={librarianForm.phone}
                      onChange={(e) => setLibrarianForm((f) => ({ ...f, phone: toWesternDigits(e.target.value) }))}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addLibrarian}
                    disabled={librarianBusy || !librarianForm.librarian_name.trim()}
                    className="btn-primary mt-3 py-2 text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    {librarianBusy ? t('crud.saving') : t('fields.addLibrarian')}
                  </button>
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
        hint={t('pages.libraries.deleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}

// Library rows are user/org-scoped — when the session ends (logout / 401 /
// expiry) the sessionCache manager clears every cache instance centrally.
