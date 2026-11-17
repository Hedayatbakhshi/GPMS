import { useState } from 'react'
import { Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

// One fee record per student program: the form asks for the program and the
// two amounts; what is still owed is shown live and computed on the server.
const EMPTY = { student_program_id: '', total_amount: '', amount_paid: '' }

export default function Fees() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/fees')
  const [form, setForm] = useState(EMPTY)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  // Field-level errors for the combobox (its trigger is a button, so native
  // `required` validation never fires for it).
  const [fieldErrors, setFieldErrors] = useState({})
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))

  const canCreate = hasPermission('fee.create')
  const canUpdate = hasPermission('fee.update')
  const canDelete = hasPermission('fee.delete')

  // Money is shown with two decimals, the whole part in the user's digits.
  function money(value) {
    const n = Number(value ?? 0)
    const whole = Math.trunc(n)
    const cents = Math.round(Math.abs(n - whole) * 100)
    return `${formatNumber(whole)}.${String(cents).padStart(2, '0')}`
  }

  // Live preview of the balance while typing — the server recomputes and
  // stores it on save, so the two can never disagree.
  const previewBalance = (() => {
    const total = Number(form.total_amount)
    const paid = Number(form.amount_paid)
    if (form.total_amount === '' || form.amount_paid === '') return null
    if (Number.isNaN(total) || Number.isNaN(paid)) return null
    return total - paid
  })()

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      student_program_id: row.student_program_id,
      total_amount: String(row.total_amount ?? ''),
      amount_paid: String(row.amount_paid ?? ''),
    })
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setFormError(null)
    if (!editing && !form.student_program_id) {
      setFieldErrors({ student_program_id: t('validation.required') })
      return
    }
    if (form.total_amount === '' || form.amount_paid === '') {
      setFormError(t('validation.required'))
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await crud.update(editing.fee_id, {
          total_amount: Number(form.total_amount),
          amount_paid: Number(form.amount_paid),
        })
        toast.success(t('crud.updated'))
      } else {
        await crud.create({
          student_program_id: Number(form.student_program_id),
          total_amount: Number(form.total_amount),
          amount_paid: Number(form.amount_paid),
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

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.fee_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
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
          <div className="flex items-center justify-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <Wallet className="h-4.5 w-4.5" />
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
      key: 'degree',
      header: t('fields.degree'),
      className: 'text-center',
      render: (row) => (
        <span className="text-sm text-slate-600 dark:text-neutral-300">
          {row.student_program?.degree?.degree_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'total_amount',
      header: t('fields.totalAmount'),
      className: 'text-center',
      render: (row) => <span className="text-sm font-medium text-slate-700 dark:text-neutral-200">{money(row.total_amount)}</span>,
    },
    {
      key: 'amount_paid',
      header: t('fields.amountPaid'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-emerald-700 dark:text-emerald-400">{money(row.amount_paid)}</span>,
    },
    {
      key: 'remaining_balance',
      header: t('fields.remainingBalance'),
      className: 'text-center',
      render: (row) => {
        const owed = Number(row.remaining_balance ?? 0) > 0
        return (
          <span className={`badge ${owed ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${owed ? 'bg-amber-500' : 'bg-emerald-500'}`} />
            {money(row.remaining_balance)}
          </span>
        )
      },
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-24 text-end',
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
                className="btn-ghost p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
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
        title={t('pages.fees.title')}
        subtitle={t('pages.fees.subtitle')}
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
                {t('pages.fees.add')}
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
        rowKey="fee_id"
        tableId="fees"
      />

      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.fees.edit') : t('pages.fees.add')}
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
          <Field label={t('fields.studentProgram')} required={!editing} error={fieldErrors.student_program_id}>
            <Combobox
              options={programs.map((p) => ({
                value: String(p.student_program_id),
                label: [p.student?.name, p.student?.registration_number].filter(Boolean).join(' — '),
              }))}
              onSearch={programOptions.search}
              loading={programOptions.loading}
              searchingMessage={t('crud.searching')}
              value={form.student_program_id}
              onChange={(v) => {
                setForm((f) => ({ ...f, student_program_id: v }))
                setFieldErrors((fe) => ({ ...fe, student_program_id: undefined }))
              }}
              placeholder={t('fields.selectStudentProgram')}
              searchPlaceholder={t('crud.search')}
              emptyMessage={t('crud.noResults')}
              aria-label={t('fields.studentProgram')}
              invalid={Boolean(fieldErrors.student_program_id)}
              disabled={Boolean(editing)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.totalAmount')} required>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                className="input"
                value={form.total_amount}
                onChange={(e) => setForm((f) => ({ ...f, total_amount: e.target.value }))}
                required
              />
            </Field>
            <Field label={t('fields.amountPaid')} required>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                className="input"
                value={form.amount_paid}
                onChange={(e) => setForm((f) => ({ ...f, amount_paid: e.target.value }))}
                required
              />
            </Field>
          </div>
          <Field label={t('fields.remainingBalance')}>
            <input className="input" value={previewBalance === null ? '—' : money(previewBalance)} disabled aria-readonly />
          </Field>
          <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            {t('pages.fees.balanceHint')}
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.fees.deleteHint')}
      />

      {dirtyCloseDialog}
    </div>
  )
}
