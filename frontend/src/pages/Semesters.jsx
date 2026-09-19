import { useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { useOptions } from '../hooks/useOptions'

const EMPTY = { class_id: '', semester_number: '' }

// Year 1 covers semesters 1-2, year 2 covers semesters 3-4.
const YEAR_SEMESTERS = {
  1: [
    { value: '1', labelKey: 'fields.firstSemester' },
    { value: '2', labelKey: 'fields.secondSemester' },
  ],
  2: [
    { value: '3', labelKey: 'fields.thirdSemester' },
    { value: '4', labelKey: 'fields.fourthSemester' },
  ],
}

export default function Semesters() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/semesters')
  const { env: classesEnv } = useOptions('/classes?per_page=500')
  const classes = classesEnv?.data?.data ?? []
  const [form, setForm] = useState(EMPTY)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const canCreate = hasPermission('semester.create')

  // The year comes from the class itself — no separate picker needed here.
  const selectedClass = classes.find((c) => String(c.class_id) === String(form.class_id))
  const classYear = selectedClass ? Number(selectedClass.year ?? 1) : null

  function openCreate() {
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!form.class_id) {
      setFieldErrors({ class_id: t('validation.required') })
      setSaving(false)
      return
    }
    try {
      await crud.create({ class_id: Number(form.class_id), semester_number: Number(form.semester_number) })
      toast.success(t('crud.created'))
      setModalOpen(false)
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    {
      key: 'class',
      header: t('fields.class'),
      className: 'text-center',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-neutral-300">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          {row.class?.class_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'number',
      header: t('fields.semesterNumber'),
      className: 'text-center',
      render: (row) => (
        <span className="inline-flex h-9 items-center justify-center rounded-lg bg-brand-50 px-2.5 text-sm font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
          {row.semester_number === 1
            ? t('fields.firstSemester')
            : row.semester_number === 2
              ? t('fields.secondSemester')
              : row.semester_number === 3
                ? t('fields.thirdSemester')
                : row.semester_number === 4
                  ? t('fields.fourthSemester')
                  : row.semester_number}
        </span>
      ),
    },
    {
      key: 'plan',
      header: t('fields.educationalPlan'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-400">{row.class?.educational_plan?.plan_name ?? '—'}</span>,
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.semesters.title')}
        subtitle={t('pages.semesters.subtitle')}
        actions={
          <>
            <div className="w-44">
              <Combobox
                options={[
                  { value: '', label: t('fields.class') },
                  ...classes.map((c) => ({
                    value: String(c.class_id),
                    label: c.class_name,
                  })),
                ]}
                value={crud.filters.class_id ?? ''}
                onChange={(v) => crud.setFilter('class_id', v)}
                placeholder={t('fields.class')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.class')}
              />
            </div>
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.semesters.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="semesters"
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
        title={t('pages.semesters.add')}
        footer={
          <>
            <button onClick={requestClose} disabled={saving} className="btn-ghost">
              {t('crud.cancel')}
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !form.class_id || !form.semester_number}
              className="btn-primary"
            >
              {saving ? t('crud.saving') : t('crud.save')}
            </button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormError message={formError} />
          <Field label={t('fields.class')} required error={fieldErrors.class_id}>
            <Combobox
              options={classes.map((c) => ({
                value: String(c.class_id),
                label: [c.class_name, c.educational_plan?.plan_name].filter(Boolean).join(' — '),
              }))}
              value={form.class_id}
              onChange={(v) => {
                setForm((f) => ({ ...f, class_id: v, semester_number: '' }))
                setFieldErrors((fe) => ({ ...fe, class_id: undefined }))
              }}
              placeholder={t('fields.selectClass')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('fields.class')}
              invalid={Boolean(fieldErrors.class_id)}
            />
          </Field>
          {Boolean(form.class_id) && (
            <>
              <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
                {classYear === 2 ? t('fields.secondYear') : t('fields.firstYear')}
              </p>
              <Field label={t('fields.semesterNumber')} required>
                <div className="flex gap-1.5">
                  {YEAR_SEMESTERS[classYear].map((opt) => {
                    const active = form.semester_number === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, semester_number: opt.value }))}
                        aria-pressed={active}
                        className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition ${
                          active
                            ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                            : 'border-slate-200 bg-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-200'
                        }`}
                      >
                        {t(opt.labelKey)}
                      </button>
                    )
                  })}
                </div>
              </Field>
            </>
          )}
        </form>
      </Modal>

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
