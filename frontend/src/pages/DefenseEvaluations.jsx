import { useEffect, useRef, useState } from 'react'
import { Award, Check, CheckCircle2, ListChecks, Pencil, Plus, Printer, RotateCcw, Search, Trash2, UserCheck } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import useUnsavedChangesGuard, { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { Field, FormError, PageHeader, WorkflowStatusBadge } from '../components/ui'
import { buildDefenseFormHtml, openPrintWindow } from '../utils/officialForms'

const EMPTY = { student_program_id: '', location_id: '', defense_date: '' }

export default function DefenseEvaluations() {
  const { t, lang, formatDate, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/defense-evaluations')
  const [programs, setPrograms] = useState([])
  const [locations, setLocations] = useState([])
  const [criteria, setCriteria] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null) // fetched show() payload
  const [scores, setScores] = useState({})
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(dirty)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [scoreBusy, setScoreBusy] = useState(false)
  // Guards the async detail fetch so a slower response can't clobber a newer
  // modal. Each time a modal opens, the counter increments; if the fetch
  // resolves after another modal opened, its result is silently discarded.
  const detailReqRef = useRef(0)

  const canCreate = hasPermission('evaluation.create')
  const canUpdate = hasPermission('evaluation.update')
  const canApprove = hasPermission('evaluation.approve')
  const canManageCriteria = hasPermission('criterion.update')

  // Manage criteria (reusable evaluation questions, scored 1-5)
  const [manageOpen, setManageOpen] = useState(false)
  const [criterionDraft, setCriterionDraft] = useState('')
  const [criterionCategory, setCriterionCategory] = useState('')
  const [editingCriterion, setEditingCriterion] = useState(null)
  const [removingCriterion, setRemovingCriterion] = useState(null)
  const [manageError, setManageError] = useState(null)
  const [criterionBusy, setCriterionBusy] = useState(false)
  const [removeBusy, setRemoveBusy] = useState(false)

  useEffect(() => {
    api('/student-programs?per_page=500').then((res) => setPrograms(res.data.data ?? [])).catch(() => {})
    // Reference endpoints return plain arrays in the envelope's data field.
    api('/locations-of-presentation').then((res) => setLocations(res.data ?? [])).catch(() => {})
    loadCriteria()
  }, [])

  async function loadCriteria() {
    try {
      const res = await api('/evaluation-criteria')
      setCriteria(res.data ?? [])
    } catch {
      setCriteria([])
    }
  }

  function openCreate() {
    detailReqRef.current += 1
    setEditing(null)
    setDetail(null)
    setForm(EMPTY)
    setFormError(null)
    setModalOpen(true)
  }

  async function openEdit(row) {
    const reqId = ++detailReqRef.current
    setEditing(row)
    setForm({
      student_program_id: row.student_program_id,
      location_id: row.location_id ?? '',
      defense_date: row.defense_date ? String(row.defense_date).slice(0, 10) : '',
    })
    // Clear stale data from a previous modal before the fetch resolves.
    setDetail(null)
    setScores({})
    setFormError(null)
    setModalOpen(true)
    try {
      const res = await api(`/defense-evaluations/${row.defense_evaluation_id}`)
      if (reqId !== detailReqRef.current) return
      setDetail(res.data)
      const s = {}
      ;(res.data.scores ?? []).forEach((sc) => {
        s[sc.criterion_id] = sc.score
      })
      setScores(s)
    } catch {
      if (reqId === detailReqRef.current) setDetail(null)
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = {
      student_program_id: Number(form.student_program_id),
      location_id: form.location_id ? Number(form.location_id) : null,
      defense_date: form.defense_date || null,
    }
    try {
      if (editing) {
        await crud.update(editing.defense_evaluation_id, {
          location_id: payload.location_id,
          defense_date: payload.defense_date,
          status: editing.status,
        })
        toast.success(t('crud.updated'))
      } else {
        await crud.create(payload)
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function saveScores() {
    if (!editing) return
    const reqId = detailReqRef.current
    setScoreBusy(true)
    try {
      const entries = Object.entries(scores)
      for (const [criterionId, value] of entries) {
        if (value === '' || value === null || value === undefined) continue
        await api(`/defense-evaluations/${editing.defense_evaluation_id}/scores`, {
          method: 'POST',
          body: { criterion_id: Number(criterionId), score: Number(value) },
        })
      }
      toast.success(t('crud.updated'))
      await crud.reload()
      if (reqId !== detailReqRef.current) return // modal closed / another eval opened
      const res = await api(`/defense-evaluations/${editing.defense_evaluation_id}`)
      if (reqId !== detailReqRef.current) return
      setDetail(res.data)
      // Re-sync inputs with the server-capped values so the UI matches the totals.
      const s = {}
      ;(res.data.scores ?? []).forEach((sc) => {
        s[sc.criterion_id] = sc.score
      })
      setScores(s)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setScoreBusy(false)
    }
  }

  // FR-218: print the official defense-evaluation form for this record.
  async function printOfficialForm(row) {
    try {
      const res = await api(`/defense-evaluations/${row.defense_evaluation_id}`)
      const ok = openPrintWindow(buildDefenseFormHtml(res.data, t, document.documentElement.dir, formatDate))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(err.message)
    }
  }

  async function completeDefense() {
    if (!editing) return
    const reqId = detailReqRef.current
    setSaving(true)
    try {
      await api(`/defense-evaluations/${editing.defense_evaluation_id}/complete`, { method: 'POST' })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) => (prev ? { ...prev, status: 'completed' } : prev))
      if (reqId !== detailReqRef.current) return // modal closed / another eval opened
      const res = await api(`/defense-evaluations/${editing.defense_evaluation_id}`)
      if (reqId !== detailReqRef.current) return
      setDetail(res.data)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  /** Re-open a completed evaluation back to pending (status is editable). */
  async function setDefenseStatus(status) {
    if (!editing) return
    const reqId = detailReqRef.current
    setSaving(true)
    try {
      await crud.update(editing.defense_evaluation_id, { status })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) => (prev ? { ...prev, status } : prev))
      if (reqId !== detailReqRef.current) return // modal closed / another eval opened
      const res = await api(`/defense-evaluations/${editing.defense_evaluation_id}`)
      if (reqId !== detailReqRef.current) return
      setDetail(res.data)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  // ---- manage criteria (reusable evaluation questions) ----

  function openManage() {
    setCriterionDraft('')
    setCriterionCategory('')
    setEditingCriterion(null)
    setRemovingCriterion(null)
    setManageError(null)
    setManageOpen(true)
  }

  async function addCriterion() {
    const name = criterionDraft.trim()
    if (!name) return
    setCriterionBusy(true)
    try {
      await api('/evaluation-criteria', { method: 'POST', body: { criterion_name: name, category: criterionCategory.trim() || null } })
      toast.success(t('crud.created'))
      setCriterionDraft('')
      setCriterionCategory('')
      await loadCriteria()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setCriterionBusy(false)
    }
  }

  async function saveCriterion(e) {
    e.preventDefault()
    if (!editingCriterion?.criterion_name.trim()) return
    setCriterionBusy(true)
    try {
      await api(`/evaluation-criteria/${editingCriterion.criterion_id}`, {
        method: 'PUT',
        body: { criterion_name: editingCriterion.criterion_name, category: editingCriterion.category },
      })
      toast.success(t('crud.updated'))
      setEditingCriterion(null)
      await loadCriteria()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setCriterionBusy(false)
    }
  }

  async function handleRemoveCriterion() {
    if (!removingCriterion) return
    setRemoveBusy(true)
    try {
      await api(`/evaluation-criteria/${removingCriterion.criterion_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      setRemovingCriterion(null)
      await loadCriteria()
    } catch (err) {
      toast.error(err.message)
      setRemovingCriterion(null)
    } finally {
      setRemoveBusy(false)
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
              <Award className="h-4.5 w-4.5" />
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
      key: 'location',
      header: t('fields.location'),
      render: (row) => <span className="text-sm text-slate-500 dark:text-neutral-400">{row.location?.location_name ?? '—'}</span>,
    },
    {
      key: 'total',
      header: t('fields.totalScore'),
      render: (row) => (
        <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-neutral-200">
          {lang !== 'en' && criteria.length > 0 && row.total_score != null
            ? `${formatNumber(criteria.length * 5)} / ${formatNumber(row.total_score)}`
            : row.total_score != null ? formatNumber(row.total_score) : '—'}
          {lang === 'en' && criteria.length > 0 && row.total_score != null ? ` / ${formatNumber(criteria.length * 5)}` : ''}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('fields.status'),
      render: (row) => <WorkflowStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-20 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <button
            onClick={() => printOfficialForm(row)}
            className="btn-ghost p-2"
            aria-label={t('forms.print')}
            title={t('forms.print')}
          >
            <Printer className="h-4 w-4" />
          </button>
          {canUpdate && (
            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')} title={t('crud.edit')}>
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ]

  // Compute live total from local score selections so the UI updates
  // instantly when the user changes a criterion score, rather than waiting
  // for the server round-trip (which only happens on 'Save scores').
  const liveTotal = Object.values(scores).reduce((sum, v) => {
    const n = Number(v)
    return sum + (Number.isFinite(n) ? n : 0)
  }, 0)
  // If the user has touched any score input, show the local calculation;
  // otherwise fall back to the server-computed total from the detail payload.
  const hasAnyScore = Object.values(scores).some((v) => v !== '' && v != null)
  const totalFromDetail = hasAnyScore
    ? liveTotal
    : (detail?.total_score ?? editing?.total_score ?? null)
  const maxTotal = criteria.length * 5

  return (
    <div>
      <PageHeader
        title={t('pages.defenseEvaluations.title')}
        subtitle={t('pages.defenseEvaluations.subtitle')}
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
              <option value="pending">{t('fields.statusPending')}</option>
              <option value="completed">{t('fields.statusApproved')}</option>
            </select>
            {canManageCriteria && (
              <button onClick={openManage} className="btn-ghost">
                <ListChecks className="h-4 w-4" />
                {t('pages.defenseEvaluations.manageCriteria')}
              </button>
            )}
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.defenseEvaluations.add')}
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

      <Modal
        open={modalOpen}
        onClose={() => {
          detailReqRef.current += 1
          setModalOpen(false)
        }}
        title={editing ? t('pages.defenseEvaluations.edit') : t('pages.defenseEvaluations.add')}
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.studentProgram')} required>
              <select
                className="input"
                value={form.student_program_id}
                onChange={(e) => setForm((f) => ({ ...f, student_program_id: e.target.value }))}
                required
                disabled={Boolean(editing)}
              >
                <option value="">{t('fields.selectStudentProgram')}</option>
                {programs.map((p) => (
                  <option key={p.student_program_id} value={p.student_program_id}>
                    {p.student?.name} — {p.student?.registration_number}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('fields.location')}>
              <select
                className="input"
                value={form.location_id}
                onChange={(e) => setForm((f) => ({ ...f, location_id: e.target.value }))}
              >
                <option value="">{t('fields.selectLocation')}</option>
                {locations.map((l) => (
                  <option key={l.location_id} value={l.location_id}>
                    {l.location_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('fields.defenseDate')}>
              <DateField
                value={form.defense_date}
                onChange={(v) => setForm((f) => ({ ...f, defense_date: v }))}
              />
            </Field>
          </div>

          {!editing && (
            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
              {t('pages.defenseEvaluations.verifyFirst')}
            </p>
          )}

          {editing && (
            <>
              {/* Scores */}
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    <Award className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    {t('fields.criterion')}
                  </div>
                  <span className="text-xs text-slate-400 dark:text-neutral-500">
                    {t('fields.totalScore')}:{' '}
                    <b className="tabular-nums text-slate-700 dark:text-neutral-200">
                      {lang !== 'en' && criteria.length > 0 && totalFromDetail != null
                        ? `${formatNumber(maxTotal)} / ${formatNumber(totalFromDetail)}`
                        : totalFromDetail != null ? formatNumber(totalFromDetail) : '—'}
                      {lang === 'en' && criteria.length > 0 && totalFromDetail != null ? ` / ${formatNumber(maxTotal)}` : ''}
                    </b>
                  </span>
                </div>
                <div className="space-y-1.5">
                  {criteria.length === 0 && <p className="text-sm text-slate-400 dark:text-neutral-500">{t('common.loading')}</p>}
                  {criteria.map((c) => (
                    <div key={c.criterion_id} className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        {c.category && <p className="text-xs text-slate-400 dark:text-neutral-500">{c.category}</p>}
                        <p className="truncate text-sm font-medium text-slate-700 dark:text-neutral-200">{c.criterion_name}</p>
                        <p className="text-xs text-slate-400 dark:text-neutral-500">
                          {t('fields.maximumScore')}: 5
                        </p>
                      </div>
                      <select
                        className="input w-24 py-1.5 text-center text-sm tabular-nums"
                        value={scores[c.criterion_id] ?? ''}
                        onChange={(e) => setScores((s) => ({ ...s, [c.criterion_id]: e.target.value }))}
                        aria-label={t('fields.score')}
                      >
                        <option value="">—</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                {criteria.length > 0 && (
                  <button
                    type="button"
                    onClick={saveScores}
                    disabled={scoreBusy}
                    className="btn-primary mt-3 w-full justify-center"
                  >
                    {scoreBusy ? t('crud.saving') : t('crud.save')}
                  </button>
                )}
              </div>

              {/* Referees */}
              {(detail?.referees ?? []).length > 0 && (
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    <UserCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    {t('fields.referees')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(detail?.referees ?? []).map((r) => (
                      <span
                        key={r.defense_evaluation_referee_id ?? r.defense_referee_id}
                        className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                      >
                        {r.referee?.supervisor_teacher?.name ?? r.referee?.name ?? '—'}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Status — editable after confirmation: re-open a completed evaluation */}
              {canApprove &&
                (editing.status === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => setDefenseStatus('pending')}
                    disabled={saving}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <RotateCcw className="h-4 w-4" />
                    {saving ? t('crud.saving') : t('pages.defenseEvaluations.markAsPending')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={completeDefense}
                    disabled={saving}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {saving ? t('fields.completing') : t('fields.complete')}
                  </button>
                ))}
            </>
          )}
        </form>
      </Modal>

      {/* Manage criteria */}
      <Modal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title={t('pages.defenseEvaluations.manageCriteria')}
        wide
      >
        <div className="space-y-5">
          <FormError message={manageError} />

          <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
              <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              {t('pages.defenseEvaluations.manageCriteria')}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                addCriterion()
              }}
              className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              <input
                className="input py-2 text-sm"
                placeholder={t('pages.defenseEvaluations.addCriterion')}
                value={criterionDraft}
                onChange={(e) => setCriterionDraft(e.target.value)}
                aria-label={t('pages.defenseEvaluations.addCriterion')}
              />
              <input
                className="input py-2 text-sm"
                placeholder={t('fields.category')}
                value={criterionCategory}
                onChange={(e) => setCriterionCategory(e.target.value)}
                aria-label={t('fields.category')}
              />
              <button type="submit" disabled={criterionBusy || !criterionDraft.trim()} className="btn-primary py-2 text-sm">
                <Plus className="h-4 w-4" />
                {t('pages.defenseEvaluations.addCriterion')}
              </button>
            </form>

            {criteria.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-neutral-500">{t('crud.noResults')}</p>
            ) : (
              <>
              <div className="mb-1.5 grid grid-cols-12 gap-2 px-3 text-xs font-semibold text-slate-500 dark:text-neutral-400 rtl:grid-flow-dense">
                <div className="col-span-4 rtl:text-end">{t('fields.category')}</div>
                <div className="col-span-6"></div>
                <div className="col-span-2 text-end rtl:text-start">{t('crud.actions')}</div>
              </div>
              <ul className="max-h-80 space-y-1.5 overflow-y-auto pe-1">
                {criteria.map((c) => {
                  const isEditing = editingCriterion?.criterion_id === c.criterion_id
                  return (
                    <li key={c.criterion_id} className="rounded-xl border border-slate-200 px-3 py-2 dark:border-neutral-700">
                      {isEditing ? (
                        <form onSubmit={saveCriterion} className="grid grid-cols-12 items-center gap-2 rtl:grid-flow-dense">
                          <input
                            className="input col-span-4 py-1.5 text-sm rtl:text-end"
                            value={editingCriterion.category ?? ''}
                            onChange={(e) => setEditingCriterion((v) => ({ ...v, category: e.target.value }))}
                            placeholder={t('fields.category')}
                            aria-label={t('fields.category')}
                          />
                          <input
                            className="input col-span-4 py-1.5 text-sm"
                            value={editingCriterion.criterion_name}
                            onChange={(e) => setEditingCriterion((v) => ({ ...v, criterion_name: e.target.value }))}
                            autoFocus
                            aria-label={t('pages.defenseEvaluations.criterionText')}
                          />
                          <div className="col-span-4 flex items-center justify-end gap-1 rtl:justify-start">
                            <button type="submit" disabled={criterionBusy} className="btn-primary py-1.5 text-sm">
                              <Check className="h-4 w-4" />
                              {t('crud.save')}
                            </button>
                            <button type="button" onClick={() => setEditingCriterion(null)} className="btn-ghost py-1.5 text-sm">
                              {t('crud.cancel')}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="grid grid-cols-12 items-center gap-2 rtl:grid-flow-dense">
                          <p className="col-span-4 truncate text-sm text-slate-500 dark:text-neutral-400 rtl:text-end">{c.category || '—'}</p>
                          <p className="col-span-6 truncate text-sm font-medium text-slate-700 dark:text-neutral-200">{c.criterion_name}</p>
                          <div className="col-span-2 flex shrink-0 items-center justify-end gap-1 rtl:justify-start">
                            <button
                              onClick={() => setEditingCriterion({ ...c })}
                              className="btn-ghost p-1.5"
                              aria-label={t('crud.edit')}
                              title={t('crud.edit')}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setRemovingCriterion(c)}
                              className="p-1.5 text-rose-500 transition hover:bg-rose-50 rounded-xl dark:hover:bg-rose-950/40"
                              aria-label={t('crud.delete')}
                              title={t('crud.delete')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              </>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(removingCriterion)}
        onClose={() => setRemovingCriterion(null)}
        onConfirm={handleRemoveCriterion}
        busy={removeBusy}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {unsavedDialog}
    </div>
  )
}
