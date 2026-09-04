import { useEffect, useMemo, useRef, useState } from 'react'
import { Library, Pencil, Plus, Search, Trash2, UserRound, X } from 'lucide-react'
import { api, apiOptions, SESSION_CLEAR_EVENT } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'

const EMPTY = { library_name: '', library_type: 'faculty', faculty_id: '', university_id: '' }
const EMPTY_LIBRARIAN = { librarian_name: '', phone: '', signature: '' }

// /libraries responses are cached for the session, stale-while-revalidate
// style — returning to the page paints the last-known rows instantly while
// the mount effect refreshes them in the background (same behaviour the
// CRUD tables got from useCrud). The libraries index returns a plain
// (non-paginated) array, so the cache stores the rows array directly.
const LIBRARY_URL = '/libraries'
const LIBRARY_CACHE_MAX = 10
const _libraryCache = new Map()

function rememberLibraries(url, rows) {
  _libraryCache.set(url, { rows, ts: Date.now() })
  if (_libraryCache.size > LIBRARY_CACHE_MAX) {
    const oldest = _libraryCache.keys().next().value
    if (oldest !== undefined) _libraryCache.delete(oldest)
  }
}

export default function Libraries() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  // Seed the first paint from the session cache so returning to the page
  // shows the last-known rows with no loading flash; a truly first visit
  // (nothing cached) keeps the loading state until the fetch lands.
  const initialRows = _libraryCache.get(LIBRARY_URL)?.rows
  const [rows, setRows] = useState(() => initialRows ?? [])
  const [loading, setLoading] = useState(() => !initialRows)
  const [error, setError] = useState(null)
  const [typeFilter, setTypeFilter] = useState('')
  const [search, setSearch] = useState('')
  const [universities, setUniversities] = useState([])
  const [faculties, setFaculties] = useState([])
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
      setRows(cached.rows)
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
    apiOptions('/universities?per_page=100').then((res) => setUniversities(res.data.data ?? [])).catch(() => {})
    apiOptions('/faculties?per_page=100').then((res) => setFaculties(res.data.data ?? [])).catch(() => {})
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
            <p className="text-xs text-slate-400 dark:text-neutral-500">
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
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => setDeleting(row)}
              className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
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
            <select
              className="input w-auto py-2 text-sm"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label={t('fields.libraryType')}
            >
              <option value="">{t('fields.libraryType')}</option>
              <option value="faculty">{t('fields.typeFaculty')}</option>
              <option value="university">{t('fields.typeUniversity')}</option>
            </select>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.libraries.add')}
              </button>
            )}
          </>
        }
      />

      {loading ? (
        <p className="text-sm text-slate-400 dark:text-neutral-500">{t('common.loading')}</p>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
          <button onClick={load} className="ms-3 underline">
            {t('common.retry')}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center dark:border-neutral-700">
          <p className="text-sm text-slate-400 dark:text-neutral-500">{t('crud.noResults')}</p>
          <p className="mt-1 text-xs text-slate-400 dark:text-neutral-500">{t('crud.noResultsHint')}</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-center text-sm">
            <thead className="bg-[#EEF2FF] text-xs uppercase tracking-wide text-slate-500 dark:bg-neutral-900 dark:text-neutral-400">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className={`px-4 py-3 font-semibold ${c.className ?? ''}`}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
              {filtered.map((row) => (
                <tr key={row.library_id} className="transition hover:bg-slate-50 dark:hover:bg-neutral-900">
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-3 align-middle ${c.className ?? ''}`}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
            <Field label={t('fields.libraryType')} required>
              <select
                className="input"
                value={form.library_type}
                onChange={(e) => setForm((f) => ({ ...f, library_type: e.target.value }))}
              >
                <option value="faculty">{t('fields.typeFaculty')}</option>
                <option value="university">{t('fields.typeUniversity')}</option>
              </select>
            </Field>
            {form.library_type === 'faculty' ? (
              <Field label={t('fields.faculty')} required>
                <select
                  className="input"
                  value={form.faculty_id}
                  onChange={(e) => setForm((f) => ({ ...f, faculty_id: e.target.value }))}
                  required
                >
                  <option value="">{t('fields.selectFaculty')}</option>
                  {faculties.map((x) => (
                    <option key={x.faculty_id} value={x.faculty_id}>
                      {x.faculty_name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label={t('fields.university')} required>
                <select
                  className="input"
                  value={form.university_id}
                  onChange={(e) => setForm((f) => ({ ...f, university_id: e.target.value }))}
                  required
                >
                  <option value="">{t('fields.selectUniversity')}</option>
                  {universities.map((x) => (
                    <option key={x.university_id} value={x.university_id}>
                      {x.university_name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          <p className="text-xs text-slate-400 dark:text-neutral-500">{t('pages.libraries.orgLevelHint')}</p>

          {editing && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                <UserRound className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                {t('fields.librarians')}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {librarians.length === 0 && (
                  <span className="text-xs text-slate-400 dark:text-neutral-500">—</span>
                )}
                {librarians.map((l) => (
                  <span
                    key={l.librarian_id}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pe-1.5 ps-3 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                  >
                    {l.librarian_name}
                    {l.phone ? <span className="text-brand-500">· {l.phone}</span> : null}
                    <button
                      type="button"
                      onClick={() => removeLibrarian(l)}
                      disabled={librarianBusy}
                      className="rounded-full p-0.5 transition hover:bg-brand-100 dark:hover:bg-brand-900"
                      aria-label={t('crud.delete')}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>

              {canUpdate && (
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                  <div className="mb-3 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    {t('fields.addLibrarian')}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      className="input py-2 text-sm"
                      placeholder={t('fields.librarianName')}
                      value={librarianForm.librarian_name}
                      onChange={(e) => setLibrarianForm((f) => ({ ...f, librarian_name: e.target.value }))}
                    />
                    <input
                      className="input py-2 text-sm"
                      placeholder={t('fields.phone')}
                      value={librarianForm.phone}
                      onChange={(e) => setLibrarianForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                    <input
                      className="input py-2 text-sm"
                      placeholder={t('fields.signature')}
                      value={librarianForm.signature}
                      onChange={(e) => setLibrarianForm((f) => ({ ...f, signature: e.target.value }))}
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

// Library rows are user/org-scoped — clear the cache when the session ends so
// a different account signing in never sees the previous user's rows.
if (typeof window !== 'undefined') {
  window.addEventListener(SESSION_CLEAR_EVENT, () => {
    _libraryCache.clear()
  })
}
