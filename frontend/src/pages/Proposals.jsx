import { useState } from 'react'
import { Download, Eye, FileText, FileUp, Loader2, Pencil, Plus, Search, Upload } from 'lucide-react'
import { apiUpload, downloadFile, fetchFile } from '../api/client'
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
import FileInput from '../components/FileInput'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { buildPdfFileTitle } from '../utils/pdfFileTitle'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

const EMPTY = { student_program_id: '', title: '', pdf: null, word: null, registration_date: '' }

// The proposal's topic comes from the committee-approved topic on the
// student program's committee decision (decision_id FK). Only programs
// whose topic is already approved may submit a proposal (decision first).
// API relations serialize in snake_case (committee_decision → approved_topic).
const approvedTopicOf = (p) => p?.committee_decision?.approved_topic?.topic_name ?? ''

// For proposal rows the topic also comes from the decision join; the stored
// title is only a fallback for legacy rows created before decisions existed.
const proposalTopicOf = (row) => row?.committee_decision?.approved_topic?.topic_name ?? row?.title ?? ''

function fileLabel(path) {
  if (!path) return null
  const parts = String(path).split('/')
  return parts[parts.length - 1]
}

/**
 * Name the file gets when it is saved to disk:
 * «<ID> <Name> <YYYY-MM-DD> - <Form>.<ext>» — the same scheme the printable
 * forms use for «Save as PDF» (see utils/pdfFileTitle.js). The stored upload
 * name stays visible in the row/preview, but never lands in Downloads.
 */
export function savedFileName(row, type, formTitle) {
  const s = row?.student_program?.student
  return (
    buildPdfFileTitle({
      // The student's ID: the registrar's شماره ثبت when one exists,
      // otherwise the program / proposal record id.
      id: s?.registration_number || row?.student_program_id || row?.proposal_id || '',
      name: [s?.name || s?.name_dari, s?.last_name].filter(Boolean).join(' ').trim(),
      formTitle,
    }) + (type === 'pdf' ? '.pdf' : '.docx')
  )
}

export default function Proposals() {
  const { t , formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  // useCrud manages pagination, search, and CRUD operations for the
  // proposals list. No custom filter object is needed since proposals
  // only support text search (no dropdown filters).
  const crud = useCrud('/proposals')
  const [form, setForm] = useState(EMPTY)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  // A proposal is always created for a program whose topic has been approved
  // by the committee, so eligible programs always have a topic to show. The
  // rule is applied to the server's search results on the client.
  const eligiblePrograms = programs.filter((p) => approvedTopicOf(p))
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  // Document preview modal state
  const [preview, setPreview] = useState(null) // { url, name, type, row }
  const [previewBusy, setPreviewBusy] = useState(false)
  const [previewError, setPreviewError] = useState(null)
  // Version-upload modal state
  const [versioning, setVersioning] = useState(null)
  const [versionFile, setVersionFile] = useState({ pdf: null, word: null })
  const [versionBusy, setVersionBusy] = useState(false)
  const [versionError, setVersionError] = useState(null)

  const canCreate = hasPermission('proposal.create')
  const canUpdate = hasPermission('proposal.update')
  const canView = hasPermission('proposal.view')

  // useDirtyModalForm snapshots the form the instant the modal opens;
  // any subsequent field change makes it dirty. useUnsavedChangesGuard
  // then blocks browser close/refresh and in-app navigation while dirty.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))

  async function handleDownload(row, type) {
    try {
      await downloadFile(`/proposals/${row.proposal_id}/download/${type}`, savedFileName(row, type, t('fields.proposal')))
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }



  function closePreview() {
    if (preview?.url) URL.revokeObjectURL(preview.url)
    setPreview(null)
    setPreviewError(null)
  }

  // PDFs preview inline via an auth'd blob URL; Word docs can't render in a
  // browser, so the modal offers the download instead. Both show the name
  // the file will actually be saved under (see savedFileName).
  async function openPreview(row, type) {
    const name = savedFileName(row, type, t('fields.proposal'))
    if (type !== 'pdf') {
      setPreview({ url: null, name, type, row })
      return
    }
    setPreviewBusy(true)
    setPreviewError(null)
    try {
      const blob = await fetchFile(`/proposals/${row.proposal_id}/download/${type}`)
      setPreview({ url: URL.createObjectURL(blob), name, type, row })
    } catch (err) {
      setPreviewError(err.message)
    } finally {
      setPreviewBusy(false)
    }
  }

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  // Pick the committee-approved topic for the chosen program (read-only in
  // the form — the topic is decided by the committee, not typed here).
  function handleProgramChange(value) {
    const program = programs.find((p) => String(p.student_program_id) === String(value))
    setForm((f) => ({
      ...f,
      student_program_id: value,
      title: program ? approvedTopicOf(program) : '',
    }))
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ student_program_id: row.student_program_id, title: proposalTopicOf(row), pdf: null, word: null, registration_date: row.registration_date ?? '' })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!editing && !form.student_program_id) {
      setFieldErrors({ student_program_id: t('validation.required') })
      setSaving(false)
      return
    }
    try {
      if (editing) {
        // Editing only changes metadata (title, date) — files are not
        // editable; use the version upload flow instead.
        await crud.update(editing.proposal_id, {
          title: form.title,
          registration_date: form.registration_date || null,
        })
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } else {
        // First submission: at least one file (PDF or Word) is required.
        const fd = new FormData()
        fd.append('student_program_id', String(form.student_program_id))
        fd.append('title', form.title)
        if (form.registration_date) fd.append('registration_date', form.registration_date)
        if (form.pdf) fd.append('pdf', form.pdf)
        if (form.word) fd.append('word', form.word)
        if (!form.pdf && !form.word) {
          setFormError(t('fields.uploadFile'))
          setSaving(false)
          return
        }
        await apiUpload('/proposals', fd)
        toast.success(t('crud.created'))
        await crud.reload()
        setModalOpen(false)
      }
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  function openVersion(row) {
    setVersioning(row)
    setVersionFile({ pdf: null, word: null })
    setVersionError(null)
  }

  // Replace files on the existing proposal (not versioning).
  async function handleVersionUpload(e) {
    e.preventDefault()
    if (!versioning) return
    setVersionBusy(true)
    setVersionError(null)
    if (!versionFile.pdf && !versionFile.word) {
      setVersionError(t('fields.uploadFile'))
      setVersionBusy(false)
      return
    }
    try {
      const fd = new FormData()
      fd.append('student_program_id', String(versioning.student_program_id))
      if (versionFile.pdf) fd.append('pdf', versionFile.pdf)
      if (versionFile.word) fd.append('word', versionFile.word)
      await apiUpload('/proposals/upload', fd)
      toast.success(t('crud.updated'))
      await crud.reload()
      setVersioning(null)
    } catch (err) {
      setVersionError(err.message)
    } finally {
      setVersionBusy(false)
    }
  }

  const columns = [
    {
      key: 'student',
      header: t('fields.student'),
      className: 'text-center',
      render: (row) => {
        const s = row.student_program?.student
        return (
          <div className="relative flex items-center justify-center py-1">
            <span className="absolute start-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <FileText className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 px-14 text-center">
              <p className="truncate font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
              <p className="truncate text-xs text-slate-500 dark:text-neutral-500">{s?.registration_number}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'title',
      header: t('fields.topic'),
      className: 'text-center',
      render: (row) => {
        const topic = proposalTopicOf(row)
        return (
          <span
            className="mx-auto block max-w-xs whitespace-normal break-words text-sm font-medium leading-6 text-slate-700 dark:text-neutral-200"
            title={topic || undefined}
          >
            {topic || '—'}
          </span>
        )
      },
    },
    {
      key: 'files',
      header: t('fields.file'),
      className: 'align-middle',
      render: (row) => (
        <div className="flex items-center justify-center gap-1 whitespace-nowrap">
          {row.pdf_path && (
            <span className="inline-flex items-center gap-0.5">
              <Tooltip content={canView ? t('crud.preview') : null}>
                <button
                  type="button"
                  onClick={() => openPreview(row, 'pdf')}
                  disabled={!canView}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-brand-50 hover:text-brand-600 disabled:cursor-default disabled:opacity-60 dark:hover:bg-brand-950/50 dark:hover:text-brand-300"
                  aria-label={t('crud.preview')}
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <button
                type="button"
                onClick={() => handleDownload(row, 'pdf')}
                disabled={!canView}
                className="badge cursor-pointer bg-rose-50 text-rose-700 transition hover:bg-rose-100 disabled:cursor-default disabled:opacity-60 dark:bg-rose-950/60 dark:text-rose-400 dark:hover:bg-rose-950/80"
              >
                PDF ↓
              </button>

            </span>
          )}
          {row.word_path && (
            <span className="inline-flex items-center gap-0.5">
              <Tooltip content={canView ? t('crud.preview') : null}>
                <button
                  type="button"
                  onClick={() => openPreview(row, 'word')}
                  disabled={!canView}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-brand-50 hover:text-brand-600 disabled:cursor-default disabled:opacity-60 dark:hover:bg-brand-950/50 dark:hover:text-brand-300"
                  aria-label={t('crud.preview')}
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <button
                type="button"
                onClick={() => handleDownload(row, 'word')}
                disabled={!canView}
                className="badge cursor-pointer bg-sky-50 text-sky-700 transition hover:bg-sky-100 disabled:cursor-default disabled:opacity-60 dark:bg-sky-950/60 dark:text-sky-400 dark:hover:bg-sky-950/80"
              >
                Word ↓
              </button>

            </span>
          )}
          {!row.pdf_path && !row.word_path && <span className="text-xs text-slate-500 dark:text-neutral-500">—</span>}
        </div>
      ),
    },
    {
      key: 'date',
      header: t('fields.registrationDate'),
      className: 'text-center',
      render: (row) => (
        <span className="text-xs text-slate-600 dark:text-neutral-400">
          {formatDate(row.registration_date)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-32 text-end align-middle',
      render: (row) => (
        <div className="flex justify-end gap-1">
          {canCreate && (
            <Tooltip content={t('fields.replaceFiles')}>
              <button
                onClick={() => openVersion(row)}
                className="btn-ghost p-2"
                aria-label={t('fields.replaceFiles')}
              >
                <FileUp className="h-4 w-4" />
              </button>
            </Tooltip>
          )}
          {canUpdate && (
            <Tooltip content={t('crud.edit')}>
              <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')}>
                <Pencil className="h-4 w-4" />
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
        title={t('pages.proposals.title')}
        subtitle={t('pages.proposals.subtitle')}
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
                {t('pages.proposals.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="proposals"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        rowKey="proposal_id"
      />

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.proposals.edit') : t('pages.proposals.add')}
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
            <Field label={t('fields.studentProgram')} required error={fieldErrors.student_program_id}>
              <Combobox
                options={eligiblePrograms.map((p) => ({
                  value: String(p.student_program_id),
                  label: [p.student?.name, p.student?.registration_number].filter(Boolean).join(' — '),
                }))}
                onSearch={programOptions.search}
                loading={programOptions.loading}
                searchingMessage={t('crud.searching')}
                value={form.student_program_id}
                onChange={(v) => {
                  handleProgramChange(v)
                  setFieldErrors((fe) => ({ ...fe, student_program_id: undefined }))
                }}
                placeholder={t('fields.selectStudentProgram')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.studentProgram')}
                invalid={Boolean(fieldErrors.student_program_id)}
              />
            </Field>
          )}
          <Field label={t('fields.topic')} required>
            <input
              type="text"
              className="input cursor-not-allowed bg-slate-50 text-slate-500 dark:bg-neutral-800/40 dark:text-neutral-400"
              value={form.title}
              readOnly
              tabIndex={-1}
            />
          </Field>
          {!editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('fields.pdfFile')}>
                <FileInput
                  accept="application/pdf"
                  label={t('fields.pdfFile')}
                  value={form.pdf}
                  onChange={(file) => setForm((f) => ({ ...f, pdf: file }))}
                />
              </Field>
              <Field label={t('fields.wordFile')}>
                <FileInput
                  accept=".doc,.docx"
                  label={t('fields.wordFile')}
                  value={form.word}
                  onChange={(file) => setForm((f) => ({ ...f, word: file }))}
                />
              </Field>
            </div>
          )}
          {editing && (
            <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
              {rowLabel(editing)}
            </div>
          )}
          <Field label={t('fields.registrationDate')}>
            <DateField
              value={form.registration_date}
              onChange={(v) => setForm((f) => ({ ...f, registration_date: v }))}
            />
          </Field>
        </form>
      </Modal>

      {/* Document preview modal */}
      <Modal open={Boolean(preview)} onClose={closePreview} title={preview?.name ?? ''} wide>
        {previewBusy ? (
          <div className="flex items-center justify-center gap-3 py-16 text-slate-600 dark:text-neutral-400">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
            {t('common.loading')}
          </div>
        ) : preview?.type === 'pdf' && preview.url ? (
          <div className="space-y-3">
            <iframe src={preview.url} title={preview.name} className="h-[70vh] w-full rounded-lg border border-slate-200 bg-white dark:border-neutral-700" />
            {/* The browser's own PDF-viewer download button saves the blob
                URL under a generic name — this button keeps the
                «ID Name Date - Form» name. */}
            <div className="flex justify-end">
              <button onClick={() => preview.row && handleDownload(preview.row, 'pdf')} className="btn-primary">
                <Download className="h-4 w-4" />
                {t('crud.downloadFile')}
              </button>
            </div>
          </div>
        ) : preview?.type === 'word' ? (
          <div className="flex flex-col items-center gap-4 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-3xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <FileText className="h-7 w-7" />
            </span>
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-neutral-200">{t('pages.proposals.previewUnavailable')}</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">{t('pages.proposals.previewDownloadHint')}</p>
            </div>
            <button onClick={() => preview.row && handleDownload(preview.row, 'word')} className="btn-primary">
              {t('crud.downloadFile')}
            </button>
          </div>
        ) : null}
        {previewError && <FormError message={previewError} />}
      </Modal>

      {/* Replace files modal */}
      <Modal
        open={Boolean(versioning)}
        onClose={() => setVersioning(null)}
        title={t('fields.replaceFiles')}
        footer={
          <>
            <button onClick={() => setVersioning(null)} disabled={versionBusy} className="btn-ghost">
              {t('crud.cancel')}
            </button>
            <button onClick={handleVersionUpload} disabled={versionBusy} className="btn-primary">
              {versionBusy ? t('crud.saving') : t('crud.save')}
            </button>
          </>
        }
      >
        <form onSubmit={handleVersionUpload} className="space-y-4">
          <FormError message={versionError} />              <p className="flex items-start gap-2 rounded-lg bg-brand-50 px-3.5 py-2.5 text-sm text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">
            <Upload className="mt-0.5 h-4 w-4 shrink-0" />
            {t('pages.proposals.replaceHint')}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.pdfFile')}>
              <FileInput
                accept="application/pdf"
                label={t('fields.pdfFile')}
                value={versionFile.pdf}
                onChange={(file) => setVersionFile((f) => ({ ...f, pdf: file }))}
              />
            </Field>
            <Field label={t('fields.wordFile')}>
              <FileInput
                accept=".doc,.docx"
                label={t('fields.wordFile')}
                value={versionFile.word}
                onChange={(file) => setVersionFile((f) => ({ ...f, word: file }))}
              />
            </Field>
          </div>
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}

function rowLabel(row) {
  const files = []
  if (row.pdf_path) files.push(fileLabel(row.pdf_path))
  if (row.word_path) files.push(fileLabel(row.word_path))
  return files.join(' · ') || '—'
}
