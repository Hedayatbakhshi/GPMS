import { useState } from 'react'
import { BookMarked, Pencil, Plus, Search } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import CopyButton from '../components/CopyButton'
import { Field, FormError, PageHeader } from '../components/ui'
import { translateError } from '../utils/translateError'
import { toNumericInput, toWesternDigits } from '../utils/validation'
import { useOptions } from '../hooks/useOptions'

const EMPTY = {
  semester_id: '',
  subject_code: '',
  subject_name: '',
  credit_hours: '',
  subject_type: 'asasi',
  theory_hours: '',
  practical_hours: '',
  remarks: '',
}
const SUBJECT_TYPES = ['asasi', 'ekhtesasi', 'pohantoon_shamul', 'hama_shamul']

export default function Subjects() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/subjects')
  const { env: semestersEnv } = useOptions('/semesters?per_page=500')
  const semesters = semestersEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const canCreate = hasPermission('subject.create')
  const canUpdate = hasPermission('subject.update')

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      semester_id: row.semester_id,
      subject_code: row.subject_code,
      subject_name: row.subject_name,
      credit_hours: row.credit_hours ?? '',
      subject_type: row.subject_type ?? 'asasi',
      theory_hours: row.theory_hours ?? '',
      practical_hours: row.practical_hours ?? '',
      remarks: row.remarks ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  function payload() {
    return {
      semester_id: Number(form.semester_id),
      subject_code: form.subject_code,
      subject_name: form.subject_name,
      credit_hours: form.credit_hours === '' ? null : Number(form.credit_hours),
      subject_type: form.subject_type,
      theory_hours: form.theory_hours === '' ? null : Number(form.theory_hours),
      practical_hours: form.practical_hours === '' ? null : Number(form.practical_hours),
      remarks: form.remarks || null,
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await crud.update(editing.subject_id, payload())
        toast.success(t('crud.updated'))
      } else {
        await crud.create(payload())
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  const typeLabel = (type) =>
    t(
      type === 'ekhtesasi'
        ? 'fields.typeEkhtesasi'
        : type === 'pohantoon_shamul'
          ? 'fields.typePohantoonShamul'
          : type === 'hama_shamul'
            ? 'fields.typeHamaShamul'
            : 'fields.typeAsasi',
    )

  const columns = [
    {
      key: 'code',
      header: t('fields.subjectCode'),
      className: 'text-center',
      render: (row) => (
        <span className="inline-flex items-center gap-1">
          <span className="badge bg-slate-100 font-mono text-xs text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
            {row.subject_code}
          </span>
          <CopyButton value={row.subject_code} />
        </span>
      ),
    },
    {
      key: 'name',
      header: t('fields.subjectName'),
      render: (row) => (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center justify-items-center">
          <div />
          <div className="flex items-center gap-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <BookMarked className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{row.subject_name}</p>
              <p className="text-xs text-slate-500 dark:text-neutral-500">
                {t('fields.semester')} {row.semester?.semester_number} · {row.semester?.class?.class_name ?? ''}
              </p>
            </div>
          </div>
          <div />
        </div>
      ),
    },
    {
      key: 'type',
      header: t('fields.subjectType'),
      className: 'text-center',
      render: (row) => <span className="badge bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">{typeLabel(row.subject_type)}</span>,
    },
    {
      key: 'credits',
      header: t('fields.creditHours'),
      className: 'text-center',
      render: (row) => <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-neutral-200">{row.credit_hours ?? '—'}</span>,
    },
    {
      key: 'total_hours',
      header: t('fields.totalHours'),
      className: 'text-center',
      render: (row) => <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-neutral-200">{row.total_hours ?? '—'}</span>,
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-20 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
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
        title={t('pages.subjects.title')}
        subtitle={t('pages.subjects.subtitle')}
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
              value={crud.filters.semester_id ?? ''}
              onChange={(e) => crud.setFilter('semester_id', e.target.value)}
              aria-label={t('fields.semester')}
            >
              <option value="">{t('fields.semester')}</option>
              {semesters.map((s) => (
                <option key={s.semester_id} value={s.semester_id}>
                  {t('fields.semester')} {s.semester_number} — {s.class?.class_name ?? ''}
                </option>
              ))}
            </select>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.subjects.add')}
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
        title={editing ? t('pages.subjects.edit') : t('pages.subjects.add')}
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
            <Field label={t('fields.semester')} required>
              <select
                className="input"
                value={form.semester_id}
                onChange={(e) => setForm((f) => ({ ...f, semester_id: e.target.value }))}
                required
                disabled={Boolean(editing)}
              >
                <option value="">{t('fields.selectSemester')}</option>
                {semesters.map((s) => (
                  <option key={s.semester_id} value={s.semester_id}>
                    {t('fields.semester')} {s.semester_number} — {s.class?.class_name ?? ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('fields.subjectCode')} required>
              <input
                className="input"
                dir="ltr"
                value={form.subject_code}
                onChange={(e) => setForm((f) => ({ ...f, subject_code: toWesternDigits(e.target.value) }))}
                required
              />
            </Field>
            <Field label={t('fields.subjectName')} required>
              <input
                className="input"
                value={form.subject_name}
                onChange={(e) => setForm((f) => ({ ...f, subject_name: e.target.value }))}
                required
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={t('fields.subjectType')}>
                <select
                  className="input"
                  value={form.subject_type}
                  onChange={(e) => setForm((f) => ({ ...f, subject_type: e.target.value }))}
                >
                  {SUBJECT_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {typeLabel(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('fields.creditHours')}>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="decimal"
                  value={form.credit_hours}
                  onChange={(e) => setForm((f) => ({ ...f, credit_hours: toNumericInput(e.target.value, { decimal: true }) }))}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label={t('fields.theoryHours')}>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="numeric"
                  value={form.theory_hours}
                  onChange={(e) => setForm((f) => ({ ...f, theory_hours: toNumericInput(e.target.value) }))}
                />
              </Field>
              <Field label={t('fields.practicalHours')}>
                <input
                  className="input"
                  dir="ltr"
                  inputMode="numeric"
                  value={form.practical_hours}
                  onChange={(e) => setForm((f) => ({ ...f, practical_hours: toNumericInput(e.target.value) }))}
                />
              </Field>
            </div>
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
