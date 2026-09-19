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
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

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
  const [libraries, setLibraries] = useState([])
  const [librarians, setLibrarians] = useState([])
  const [form, setForm] = useState(EMPTY)
  const documentOptions = useAsyncOptions('/receiving-documents', { selectedIds: form.receiving_document_id })
  const documents = documentOptions.items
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
    setFieldErrors({})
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
    setFieldErrors({})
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
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the messages under each field.
    const missing = []
    if (!editing && !form.receiving_document_id) missing.push('receiving_document_id')
    if ((!editing || editing.status === 'pending')) {
      if (!form.library_id) missing.push('library_id')
      if (!form.librarian_id) missing.push('librarian_id')
    }
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((k) => [k, t('validation.required')])))
      setSaving(false)
      return
    }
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
                className="search-input ps-9"
                aria-label={t('crud.search')}
              />
            </div>
            <div className="w-40">
              <Combobox
                options={[
                  { value: '', label: t('fields.status') },
                  ...STATUS_OPTIONS.map((s) => ({
                    value: s,
                    label: t(s === 'pending' ? 'fields.statusPending' : s === 'approved' ? 'fields.statusApproved' : 'fields.statusRejected'),
                  })),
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
        tableId="document-approvals"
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
            <Field label={t('fields.receivingDocument')} required error={fieldErrors.receiving_document_id}>
              <Combobox
                options={documents.map((d) => ({
                  value: String(d.receiving_document_id),
                  label: [d.student_program?.student?.name, d.student_program?.student?.registration_number].filter(Boolean).join(' — '),
                }))}
                onSearch={documentOptions.search}
                loading={documentOptions.loading}
                searchingMessage={t('crud.searching')}
                value={form.receiving_document_id}
                onChange={(v) => {
                  setForm((f) => ({ ...f, receiving_document_id: v }))
                  setFieldErrors((fe) => ({ ...fe, receiving_document_id: undefined }))
                }}
                placeholder={t('fields.selectReceivingDocument')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.receivingDocument')}
                invalid={Boolean(fieldErrors.receiving_document_id)}
              />
            </Field>
          )}

          {/* The library/librarian assignment is fixed once the approval is
              finalized — the pickers are only shown (and changeable) while
              the record is still pending. */}
          {(!editing || editing.status === 'pending') && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('fields.library')} required error={fieldErrors.library_id}>
                <Combobox
                  options={libraries.map((l) => ({
                    value: String(l.library_id),
                    label: l.library_name,
                  }))}
                  value={form.library_id}
                  onChange={(v) => {
                    onLibraryChange(v)
                    setFieldErrors((fe) => ({ ...fe, library_id: undefined }))
                  }}
                  placeholder={t('fields.selectLibrary')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.library')}
                  invalid={Boolean(fieldErrors.library_id)}
                />
              </Field>
              <Field label={t('fields.librarian')} required error={fieldErrors.librarian_id}>
                <Combobox
                  options={librarians.map((l) => ({
                    value: String(l.librarian_id),
                    label: l.librarian_name,
                  }))}
                  value={form.librarian_id}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, librarian_id: v }))
                    setFieldErrors((fe) => ({ ...fe, librarian_id: undefined }))
                  }}
                  placeholder={form.library_id ? t('fields.selectLibrarian') : t('pages.documentApprovals.selectLibraryFirst')}
                  searchPlaceholder={t('crud.search')}
                  emptyMessage={t('crud.noResults')}
                  aria-label={t('fields.librarian')}
                  invalid={Boolean(fieldErrors.librarian_id)}
                  disabled={!form.library_id}
                />
              </Field>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.status')}>
              <Combobox
                options={STATUS_OPTIONS.map((s) => ({
                  value: s,
                  label: t(s === 'pending' ? 'fields.statusPending' : s === 'approved' ? 'fields.statusApproved' : 'fields.statusRejected'),
                }))}
                value={form.status}
                onChange={(v) => setForm((f) => ({ ...f, status: v }))}
                placeholder={t('fields.status')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.status')}
                searchable={false}
              />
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
