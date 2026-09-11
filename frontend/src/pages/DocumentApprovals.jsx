import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Inbox, Pencil, Plus, Search } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader, WorkflowStatusBadge } from '../components/ui'
import { translateError } from '../utils/translateError'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { receiving_document_id: '', library_id: '', librarian_id: '', status: 'pending', approval_date: '', remarks: '' }
const STATUS_OPTIONS = ['pending', 'approved', 'rejected']

export default function DocumentApprovals() {
  const { t , formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/document-approvals')
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const statusParam = searchParams.get('status')
  const { env: documentsEnv } = useOptions('/receiving-documents?per_page=500')
  const documents = documentsEnv?.data?.data ?? []
  const [libraries, setLibraries] = useState([])
  const [librarians, setLibrarians] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canApprove = hasPermission('document.approve')

  useEffect(() => {
    // The libraries index returns a plain array.
    api('/libraries').then((res) => setLibraries(res.data ?? [])).catch(() => {})
  }, [])

  // Apply ?status= from the URL (e.g. when arriving from the approval bell).
  // Keyed on location.key so re-clicking a bell link re-applies the filter.
  useEffect(() => {
    if (statusParam && crud.filters.status !== statusParam) crud.setFilter('status', statusParam)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  async function onLibraryChange(libraryId) {
    setForm((f) => ({ ...f, library_id: libraryId, librarian_id: '' }))
    if (!libraryId) {
      setLibrarians([])
      return
    }
    try {
      const res = await api(`/libraries/${libraryId}/librarians`)
      setLibrarians(res.data ?? [])
    } catch {
      setLibrarians([])
    }
  }

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setLibrarians([])
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      library_id: row.library_id ?? '',
      librarian_id: row.librarian_id ?? '',
      status: row.status ?? 'pending',
      approval_date: row.approval_date ? String(row.approval_date).slice(0, 10) : '',
      remarks: row.remarks ?? '',
    })
    setFormError(null)
    setModalOpen(true)
    // While the approval is pending the library/librarian can be corrected —
    // load the librarians of the assigned library so the pickers work.
    if (row.status === 'pending' && row.library_id) {
      api(`/libraries/${row.library_id}/librarians`)
        .then((res) => setLibrarians(res.data ?? []))
        .catch(() => setLibrarians([]))
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        const payload = {
          status: form.status,
          approval_date: form.approval_date || null,
          remarks: form.remarks || null,
        }
        // The library/librarian assignment is only correctable while the
        // approval is still pending (the backend enforces the same rule).
        if (editing.status === 'pending') {
          payload.library_id = Number(form.library_id)
          payload.librarian_id = Number(form.librarian_id)
        }
        await crud.update(editing.approval_id, payload)
        toast.success(t('crud.updated'))
      } else {
        await crud.create({
          receiving_document_id: Number(form.receiving_document_id),
          library_id: Number(form.library_id),
          librarian_id: Number(form.librarian_id),
          status: form.status,
          approval_date: form.approval_date || null,
          remarks: form.remarks || null,
        })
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
      key: 'student',
      header: t('fields.student'),
      className: 'text-center',
      render: (row) => {
        const s = row.receiving_document?.student_program?.student
        return (
          <div className="flex items-center justify-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <Inbox className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
              <p className="text-xs text-slate-500 dark:text-neutral-500">{s?.registration_number}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'topic',
      header: t('fields.topic'),
      className: 'text-center',
      render: (row) => (
        <span className="block max-w-xs text-sm text-slate-600 dark:text-neutral-300">
          {row.receiving_document?.student_program?.suggested_topic?.topic_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'library',
      header: t('fields.library'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.library?.library_name ?? '—'}</span>,
    },
    {
      key: 'librarian',
      header: t('fields.librarian'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.librarian?.librarian_name ?? '—'}</span>,
    },
    {
      key: 'status',
      header: t('fields.status'),
      className: 'text-center',
      render: (row) => <WorkflowStatusBadge status={row.status} />,
    },
    {
      key: 'approval_date',
      header: t('fields.approvalDate'),
      className: 'text-center',
      render: (row) => (
        <span className="text-xs text-slate-600 dark:text-neutral-400">{formatDate(row.approval_date)}</span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-20 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Tooltip content={t('crud.edit')}>
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.documentApprovals.title')}
        subtitle={t('pages.documentApprovals.subtitle')}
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
              value={crud.filters.status ?? ''}
              onChange={(e) => crud.setFilter('status', e.target.value)}
              aria-label={t('fields.status')}
            >
              <option value="">{t('fields.status')}</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {t(s === 'pending' ? 'fields.statusPending' : s === 'approved' ? 'fields.statusApproved' : 'fields.statusRejected')}
                </option>
              ))}
            </select>
            {canApprove && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.documentApprovals.add')}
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
        title={editing ? t('pages.documentApprovals.edit') : t('pages.documentApprovals.add')}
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

          {!editing && (
            <Field label={t('fields.receivingDocument')} required>
              <select
                className="input"
                value={form.receiving_document_id}
                onChange={(e) => setForm((f) => ({ ...f, receiving_document_id: e.target.value }))}
                required
              >
                <option value="">{t('fields.selectReceivingDocument')}</option>
                {documents.map((d) => (
                  <option key={d.receiving_document_id} value={d.receiving_document_id}>
                    {d.student_program?.student?.name} — {d.student_program?.student?.registration_number}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {/* The library/librarian assignment is fixed once the approval is
              finalized — the pickers are only shown (and changeable) while
              the record is still pending. */}
          {(!editing || editing.status === 'pending') && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('fields.library')} required>
                <select
                  className="input"
                  value={form.library_id}
                  onChange={(e) => onLibraryChange(e.target.value)}
                  required
                >
                  <option value="">{t('fields.selectLibrary')}</option>
                  {libraries.map((l) => (
                    <option key={l.library_id} value={l.library_id}>
                      {l.library_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('fields.librarian')} required>
                <select
                  className="input"
                  value={form.librarian_id}
                  onChange={(e) => setForm((f) => ({ ...f, librarian_id: e.target.value }))}
                  required
                  disabled={!form.library_id}
                >
                  <option value="">
                    {form.library_id ? t('fields.selectLibrarian') : t('pages.documentApprovals.selectLibraryFirst')}
                  </option>
                  {librarians.map((l) => (
                    <option key={l.librarian_id} value={l.librarian_id}>
                      {l.librarian_name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.status')}>
              <select
                className="input"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {t(s === 'pending' ? 'fields.statusPending' : s === 'approved' ? 'fields.statusApproved' : 'fields.statusRejected')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('fields.approvalDate')}>
              <DateField
                value={form.approval_date}
                onChange={(v) => setForm((f) => ({ ...f, approval_date: v }))}
              />
            </Field>
          </div>
          <Field label={t('fields.remarks')}>
            <textarea
              className="input min-h-20 resize-y"
              value={form.remarks}
              onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
