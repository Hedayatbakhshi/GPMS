import { useEffect, useState } from 'react'
import { FileText, Pencil, Plus, Search, Upload, FileUp } from 'lucide-react'
import { api, apiUpload, downloadFile } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader } from '../components/ui'

const EMPTY = { student_program_id: '', title: '', pdf: null, word: null, submission_date: '' }

function fileLabel(path) {
  if (!path) return null
  const parts = String(path).split('/')
  return parts[parts.length - 1]
}

export default function Proposals() {
  const { t , formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/proposals')
  const [programs, setPrograms] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Version-upload modal state
  const [versioning, setVersioning] = useState(null)
  const [versionFile, setVersionFile] = useState({ pdf: null, word: null })
  const [versionBusy, setVersionBusy] = useState(false)
  const [versionError, setVersionError] = useState(null)

  const canCreate = hasPermission('proposal.create')
  const canUpdate = hasPermission('proposal.update')
  const canView = hasPermission('proposal.view')

  async function handleDownload(row, type) {
    try {
      const ext = type === 'pdf' ? 'pdf' : 'docx'
      await downloadFile(`/proposals/${row.proposal_id}/download/${type}`, `proposal-v${row.version}.${ext}`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  useEffect(() => {
    api('/student-programs?per_page=500').then((res) => setPrograms(res.data.data ?? [])).catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ student_program_id: row.student_program_id, title: row.title, pdf: null, word: null, submission_date: row.submission_date ?? '' })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.proposal_id, {
          title: form.title,
          submission_date: form.submission_date || null,
        })
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } else {
        const fd = new FormData()
        fd.append('student_program_id', String(form.student_program_id))
        fd.append('title', form.title)
        if (form.submission_date) fd.append('submission_date', form.submission_date)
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
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function openVersion(row) {
    setVersioning(row)
    setVersionFile({ pdf: null, word: null })
    setVersionError(null)
  }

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
      toast.success(t('crud.created'))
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
      render: (row) => {
        const s = row.student_program?.student
        return (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <FileText className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{s?.name ?? '—'}</p>
              <p className="text-xs text-slate-400 dark:text-neutral-500">{s?.registration_number}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'title',
      header: t('fields.title'),
      render: (row) => (
        <span className="block max-w-xs truncate text-sm font-medium text-slate-700 dark:text-neutral-200">{row.title}</span>
      ),
    },
    {
      key: 'version',
      header: t('fields.version'),
      render: (row) => (
        <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">v{row.version}</span>
      ),
    },
    {
      key: 'files',
      header: t('fields.file'),
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.pdf_path && (
            <button
              type="button"
              onClick={() => handleDownload(row, 'pdf')}
              disabled={!canView}
              className="badge cursor-pointer bg-rose-50 text-rose-700 transition hover:bg-rose-100 disabled:cursor-default disabled:opacity-60 dark:bg-rose-950/60 dark:text-rose-400 dark:hover:bg-rose-950/80"
              title={canView ? t('crud.downloadFile') : undefined}
            >
              PDF ↓
            </button>
          )}
          {row.word_path && (
            <button
              type="button"
              onClick={() => handleDownload(row, 'word')}
              disabled={!canView}
              className="badge cursor-pointer bg-sky-50 text-sky-700 transition hover:bg-sky-100 disabled:cursor-default disabled:opacity-60 dark:bg-sky-950/60 dark:text-sky-400 dark:hover:bg-sky-950/80"
              title={canView ? t('crud.downloadFile') : undefined}
            >
              DOC ↓
            </button>
          )}
          {!row.pdf_path && !row.word_path && <span className="text-xs text-slate-400 dark:text-neutral-500">—</span>}
        </div>
      ),
    },
    {
      key: 'date',
      header: t('fields.submissionDate'),
      render: (row) => (
        <span className="text-xs text-slate-500 dark:text-neutral-400">
          {formatDate(row.submission_date)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-32 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          {canCreate && (
            <button
              onClick={() => openVersion(row)}
              className="btn-ghost p-2"
              aria-label={t('fields.uploadNewVersion')}
              title={t('fields.uploadNewVersion')}
            >
              <FileUp className="h-4 w-4" />
            </button>
          )}
          {canUpdate && (
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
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
                className="input ps-9 py-2 text-sm sm:w-48"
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
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
      />

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('pages.proposals.edit') : t('pages.proposals.add')}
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
          {!editing && (
            <Field label={t('fields.studentProgram')} required>
              <select
                className="input"
                value={form.student_program_id}
                onChange={(e) => setForm((f) => ({ ...f, student_program_id: e.target.value }))}
                required
              >
                <option value="">{t('fields.selectStudentProgram')}</option>
                {programs.map((p) => (
                  <option key={p.student_program_id} value={p.student_program_id}>
                    {p.student?.name} — {p.student?.registration_number}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t('fields.title')} required>
            <input
              className="input"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
          </Field>
          {!editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('fields.pdfFile')}>
                <input
                  type="file"
                  accept="application/pdf"
                  className="input py-1.5 text-sm"
                  onChange={(e) => setForm((f) => ({ ...f, pdf: e.target.files?.[0] ?? null }))}
                />
              </Field>
              <Field label={t('fields.wordFile')}>
                <input
                  type="file"
                  accept=".doc,.docx"
                  className="input py-1.5 text-sm"
                  onChange={(e) => setForm((f) => ({ ...f, word: e.target.files?.[0] ?? null }))}
                />
              </Field>
            </div>
          )}
          {editing && (
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
              {rowLabel(editing)}
            </div>
          )}
          <Field label={t('fields.submissionDate')}>
            <input
              type="date"
              className="input"
              value={form.submission_date}
              onChange={(e) => setForm((f) => ({ ...f, submission_date: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>

      {/* Version upload modal */}
      <Modal
        open={Boolean(versioning)}
        onClose={() => setVersioning(null)}
        title={t('fields.uploadNewVersion')}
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
          <FormError message={versionError} />
          <p className="flex items-start gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">
            <Upload className="mt-0.5 h-4 w-4 shrink-0" />
            {t('pages.proposals.versionHint')}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.pdfFile')}>
              <input
                type="file"
                accept="application/pdf"
                className="input py-1.5 text-sm"
                onChange={(e) => setVersionFile((f) => ({ ...f, pdf: e.target.files?.[0] ?? null }))}
              />
            </Field>
            <Field label={t('fields.wordFile')}>
              <input
                type="file"
                accept=".doc,.docx"
                className="input py-1.5 text-sm"
                onChange={(e) => setVersionFile((f) => ({ ...f, word: e.target.files?.[0] ?? null }))}
              />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function rowLabel(row) {
  const files = []
  if (row.pdf_path) files.push(fileLabel(row.pdf_path))
  if (row.word_path) files.push(fileLabel(row.word_path))
  return files.join(' · ') || '—'
}
