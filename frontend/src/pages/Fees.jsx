import { useCallback, useEffect, useMemo, useState } from 'react'
import { Banknote, Loader2, Pencil, Plus, Receipt, Search, Trash2, Wallet } from 'lucide-react'
import { api, DATA_CHANGED_EVENT } from '../api/client'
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
// total; what is still owed is shown live and computed on the server. Paid
// money is tracked in the payment ledger (one row per payment), so amount_paid
// and remaining_balance are always derived from recorded payments.
const EMPTY = { student_program_id: '', total_amount: '', amount_paid: '' }

const METHOD_KEYS = {
  cash: 'fields.paymentMethodCash',
  bank_transfer: 'fields.paymentMethodBank',
  card: 'fields.paymentMethodCard',
  other: 'fields.paymentMethodOther',
}

/** Local calendar date as YYYY-MM-DD (not UTC — payments are dated locally). */
function today() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function emptyPayment() {
  return { amount: '', paid_at: today(), method: 'cash', reference: '' }
}

const SUMMARY_TONES = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
}

function SummaryCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  return (
    <div className="card flex items-center gap-3.5 p-4">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${SUMMARY_TONES[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-slate-500 dark:text-neutral-400">{label}</p>
        <p className="truncate text-lg font-bold text-slate-900 dark:text-white">{value}</p>
        {hint && <p className="truncate text-xs text-slate-500 dark:text-neutral-500">{hint}</p>}
      </div>
    </div>
  )
}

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

  // Summary cards (expected / collected / outstanding).
  const [summary, setSummary] = useState(null)
  const searchTerm = crud.search
  const refreshSummary = useCallback(async () => {
    const params = new URLSearchParams()
    if (searchTerm) params.set('search', searchTerm)
    const res = await api(`/fees/summary?${params.toString()}`)
    setSummary(res.data)
  }, [searchTerm])

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshSummary().catch(() => {})
    }, 300)
    return () => clearTimeout(timer)
  }, [refreshSummary])

  useEffect(() => {
    function onDataChanged(e) {
      if (e.detail?.resource === '/fees') refreshSummary().catch(() => {})
    }
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged)
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged)
  }, [refreshSummary])

  // Payment ledger modal.
  const [paymentsFor, setPaymentsFor] = useState(null)
  const [payments, setPayments] = useState([])
  const [paymentsLoading, setPaymentsLoading] = useState(false)
  const [paymentsError, setPaymentsError] = useState(null)
  const [paymentForm, setPaymentForm] = useState(emptyPayment)
  const [paymentSaving, setPaymentSaving] = useState(false)
  const [paymentError, setPaymentError] = useState(null)
  const [deletingPayment, setDeletingPayment] = useState(null)
  const [deletePaymentBusy, setDeletePaymentBusy] = useState(false)

  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const paymentsDirty = useDirtyModalForm(paymentForm, Boolean(paymentsFor))
  const { requestClose: requestPaymentsClose, dialog: paymentsCloseDialog } = useDirtyModalClose(
    paymentsDirty,
    () => setPaymentsFor(null),
  )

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
  // stores it on save, so the two can never disagree. On edit, the paid
  // amount comes from the payment ledger and is not editable here.
  const previewBalance = (() => {
    if (form.total_amount === '') return null
    const total = Number(form.total_amount)
    const paid = editing ? Number(editing.amount_paid ?? 0) : Number(form.amount_paid || 0)
    if (Number.isNaN(total) || Number.isNaN(paid)) return null
    return total - paid
  })()

  const statusOptions = [
    { value: '', label: t('pages.fees.statusAll') },
    { value: 'unpaid', label: t('fields.feeStatusUnpaid') },
    { value: 'partial', label: t('fields.feeStatusPartial') },
    { value: 'paid', label: t('fields.feeStatusPaid') },
  ]

  const methodOptions = Object.entries(METHOD_KEYS).map(([value, key]) => ({ value, label: t(key) }))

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
    if (form.total_amount === '') {
      setFormError(t('validation.required'))
      return
    }

    const total = Number(form.total_amount)
    if (editing) {
      // Paid money lives in the ledger; the total cannot drop below it.
      if (total < Number(editing.amount_paid ?? 0)) {
        setFormError(t('errors.total_amount_cannot_be_less_than_the_amount_paid'))
        return
      }
      setSaving(true)
      try {
        await crud.update(editing.fee_id, { total_amount: total })
        toast.success(t('crud.updated'))
        setModalOpen(false)
      } catch (err) {
        setFormError(translateError(err, t))
      } finally {
        setSaving(false)
      }
      return
    }

    const initialPaid = form.amount_paid === '' ? 0 : Number(form.amount_paid)
    if (Number.isNaN(initialPaid) || initialPaid < 0) {
      setFormError(t('errors.payment_amount_must_be_positive'))
      return
    }
    if (initialPaid > total) {
      setFormError(t('errors.amount_paid_cannot_exceed_the_total_amount'))
      return
    }

    setSaving(true)
    try {
      await crud.create({
        student_program_id: Number(form.student_program_id),
        total_amount: total,
        amount_paid: initialPaid,
      })
      toast.success(t('crud.created'))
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

  // ---- Payment ledger ----

  async function fetchPayments(feeId) {
    const res = await api(`/fees/${feeId}/payments`)
    setPayments(res.data ?? [])
  }

  function openPayments(row) {
    setPaymentsFor(row)
    setPayments([])
    setPaymentsError(null)
    setPaymentError(null)
    setDeletingPayment(null)
    setPaymentForm(emptyPayment())
    setPaymentsLoading(true)
    fetchPayments(row.fee_id)
      .catch((err) => setPaymentsError(translateError(err, t)))
      .finally(() => setPaymentsLoading(false))
  }

  async function handleAddPayment(e) {
    e.preventDefault()
    if (!paymentsFor) return
    setPaymentError(null)

    if (paymentForm.amount === '' || paymentForm.paid_at === '') {
      setPaymentError(t('validation.required'))
      return
    }
    const amount = Number(paymentForm.amount)
    if (Number.isNaN(amount) || amount <= 0) {
      setPaymentError(t('errors.payment_amount_must_be_positive'))
      return
    }
    if (amount > remainingNow + 0.000001) {
      setPaymentError(t('errors.payment_exceeds_the_remaining_balance'))
      return
    }

    setPaymentSaving(true)
    try {
      await api(`/fees/${paymentsFor.fee_id}/payments`, {
        method: 'POST',
        body: {
          amount,
          paid_at: paymentForm.paid_at,
          method: paymentForm.method || null,
          reference: paymentForm.reference.trim() || null,
        },
      })
      await fetchPayments(paymentsFor.fee_id)
      setPaymentForm(emptyPayment())
      toast.success(t('pages.fees.paymentRecorded'))
    } catch (err) {
      setPaymentError(translateError(err, t))
    } finally {
      setPaymentSaving(false)
    }
  }

  async function handleDeletePayment() {
    if (!deletingPayment || !paymentsFor) return
    setDeletePaymentBusy(true)
    try {
      await api(`/fees/${paymentsFor.fee_id}/payments/${deletingPayment.payment_id}`, { method: 'DELETE' })
      await fetchPayments(paymentsFor.fee_id)
      setDeletingPayment(null)
      toast.success(t('pages.fees.paymentDeleted'))
    } catch (err) {
      toast.error(translateError(err, t))
      setDeletingPayment(null)
    } finally {
      setDeletePaymentBusy(false)
    }
  }

  const paidFromPayments = useMemo(
    () => payments.reduce((sum, p) => sum + Number(p.amount ?? 0), 0),
    [payments],
  )
  const paymentsTotal = Number(paymentsFor?.total_amount ?? 0)
  const remainingNow = Math.max(0, paymentsTotal - paidFromPayments)
  const paymentPreview = (() => {
    if (paymentForm.amount === '') return null
    const amount = Number(paymentForm.amount)
    if (Number.isNaN(amount)) return null
    return remainingNow - amount
  })()

  function methodLabel(method) {
    const key = METHOD_KEYS[method]
    return key ? t(key) : '—'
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
      sortable: true,
      render: (row) => <span className="text-sm font-medium text-slate-700 dark:text-neutral-200">{money(row.total_amount)}</span>,
    },
    {
      key: 'amount_paid',
      header: t('fields.amountPaid'),
      className: 'text-center',
      sortable: true,
      render: (row) => <span className="text-sm text-emerald-700 dark:text-emerald-400">{money(row.amount_paid)}</span>,
    },
    {
      key: 'remaining_balance',
      header: t('fields.remainingBalance'),
      className: 'text-center',
      sortable: true,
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
      className: 'w-28 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Tooltip content={t('pages.fees.recordPayment')}>
            <button onClick={() => openPayments(row)} className="btn-ghost p-2" aria-label={t('pages.fees.recordPayment')}>
              <Receipt className="h-4 w-4" />
            </button>
          </Tooltip>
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
            <div className="w-44">
              <Combobox
                options={statusOptions}
                value={crud.filters.status ?? ''}
                onChange={(v) => crud.setFilter('status', v)}
                placeholder={t('pages.fees.statusAll')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('pages.fees.statusAll')}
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

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <SummaryCard
          icon={Wallet}
          tone="brand"
          label={t('pages.fees.summaryExpected')}
          value={summary ? money(summary.total_expected) : '—'}
          hint={summary ? t('pages.fees.recordsCount').replace('{count}', formatNumber(summary.total_records)) : null}
        />
        <SummaryCard
          icon={Banknote}
          tone="emerald"
          label={t('pages.fees.summaryCollected')}
          value={summary ? money(summary.total_collected) : '—'}
          hint={summary ? t('fields.feeStatusPartial') + ': ' + formatNumber(summary.partial_records) + ' · ' + t('fields.feeStatusPaid') + ': ' + formatNumber(summary.paid_records) : null}
        />
        <SummaryCard
          icon={Receipt}
          tone="amber"
          label={t('pages.fees.summaryOutstanding')}
          value={summary ? money(summary.total_outstanding) : '—'}
          hint={summary ? t('fields.feeStatusUnpaid') + ': ' + formatNumber(summary.unpaid_records) : null}
        />
      </div>

      <DataTable
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        onSort={crud.setSort}
        filtered={crud.hasQuery}
        emptyAction={crud.hasQuery ? { label: t('crud.clearFilters'), onClick: crud.clearQuery } : undefined}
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
            {editing ? (
              <Field label={t('fields.amountPaid')} hint={t('pages.fees.paymentLedgerHint')}>
                <input className="input" value={money(editing.amount_paid)} disabled aria-readonly />
              </Field>
            ) : (
              <Field label={t('fields.initialPayment')} hint={t('pages.fees.initialPaymentHint')}>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className="input"
                  value={form.amount_paid}
                  onChange={(e) => setForm((f) => ({ ...f, amount_paid: e.target.value }))}
                />
              </Field>
            )}
          </div>
          <Field label={t('fields.remainingBalance')}>
            <input className="input" value={previewBalance === null ? '—' : money(previewBalance)} disabled aria-readonly />
          </Field>
          <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            {t('pages.fees.balanceHint')}
          </p>
        </form>
      </Modal>

      <Modal
        open={Boolean(paymentsFor)}
        onClose={requestPaymentsClose}
        title={t('pages.fees.paymentsTitle')}
        wide
        footer={
          <button onClick={requestPaymentsClose} className="btn-ghost">
            {t('crud.close')}
          </button>
        }
      >
        {paymentsFor && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-neutral-800/60">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {paymentsFor.student_program?.student?.name ?? '—'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {t('pages.fees.paymentsSubtitle')
                  .replace('{total}', money(paymentsTotal))
                  .replace('{paid}', money(paidFromPayments))
                  .replace('{balance}', money(remainingNow))}
              </p>
            </div>

            {canUpdate && (
              <form
                onSubmit={handleAddPayment}
                className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-neutral-700"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('pages.fees.addPayment')}</p>
                <FormError message={paymentError} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('fields.paymentAmount')} required>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      max={remainingNow > 0 ? remainingNow : undefined}
                      className="input"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))}
                    />
                  </Field>
                  <Field label={t('fields.paymentDate')} required>
                    <input
                      type="date"
                      className="input"
                      value={paymentForm.paid_at}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, paid_at: e.target.value }))}
                    />
                  </Field>
                  <Field label={t('fields.paymentMethod')}>
                    <Combobox
                      options={methodOptions}
                      value={paymentForm.method}
                      onChange={(v) => setPaymentForm((f) => ({ ...f, method: v }))}
                      placeholder={t('fields.paymentMethod')}
                      searchPlaceholder={t('crud.search')}
                      emptyMessage={t('crud.noResults')}
                      aria-label={t('fields.paymentMethod')}
                    />
                  </Field>
                  <Field label={t('fields.paymentReference')}>
                    <input
                      type="text"
                      maxLength={100}
                      className="input"
                      value={paymentForm.reference}
                      onChange={(e) => setPaymentForm((f) => ({ ...f, reference: e.target.value }))}
                    />
                  </Field>
                </div>
                <Field label={t('pages.fees.balanceAfterPayment')}>
                  <input
                    className="input"
                    value={paymentPreview === null ? '—' : money(paymentPreview)}
                    disabled
                    aria-readonly
                  />
                </Field>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={paymentSaving || paymentsLoading || remainingNow <= 0}
                  >
                    <Plus className="h-4 w-4" />
                    {paymentSaving ? t('crud.saving') : t('pages.fees.addPayment')}
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-neutral-500">{t('pages.fees.paymentHint')}</p>
              </form>
            )}

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
                {t('pages.fees.paymentHistory')}
              </h3>
              {paymentsLoading ? (
                <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-neutral-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('common.loading')}
                </p>
              ) : paymentsError ? (
                <FormError message={paymentsError} />
              ) : payments.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
                  {t('pages.fees.noPayments')}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-neutral-800 dark:border-neutral-700">
                  {payments.map((p) => (
                    <li key={p.payment_id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{money(p.amount)}</p>
                        <p className="text-xs text-slate-500 dark:text-neutral-400">
                          {String(p.paid_at ?? '').slice(0, 10)} · {methodLabel(p.method)}
                          {p.reference ? ` · ${p.reference}` : ''}
                        </p>
                        {p.recorded_by?.username && (
                          <p className="text-xs text-slate-400 dark:text-neutral-500">
                            {t('pages.fees.recordedBy').replace('{name}', p.recorded_by.username)}
                          </p>
                        )}
                      </div>
                      {canUpdate && (
                        <Tooltip content={t('pages.fees.deletePayment')}>
                          <button
                            type="button"
                            onClick={() => setDeletingPayment(p)}
                            className="btn-ghost p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            aria-label={t('pages.fees.deletePayment')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </Tooltip>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.fees.deleteHint')}
      />

      <ConfirmDialog
        open={Boolean(deletingPayment)}
        onClose={() => {
          if (!deletePaymentBusy) setDeletingPayment(null)
        }}
        onConfirm={handleDeletePayment}
        busy={deletePaymentBusy}
        title={t('pages.fees.deletePayment')}
        message={t('pages.fees.deletePayment')}
        hint={t('pages.fees.deletePaymentHint')}
      />

      {dirtyCloseDialog}
      {paymentsCloseDialog}
    </div>
  )
}
