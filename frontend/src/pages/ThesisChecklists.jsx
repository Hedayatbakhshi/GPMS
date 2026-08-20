import { useEffect, useState } from 'react'
import { Check, CheckCircle2, ListChecks, Pencil, Plus, RotateCcw, Search, Trash2, XCircle } from 'lucide-react'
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

const EMPTY = { student_program_id: '', graduation_year: '', create_date: '' }

export default function ThesisChecklists() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/checklists')
  const [programs, setPrograms] = useState([])
  const [questions, setQuestions] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [answers, setAnswers] = useState({})
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(dirty)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [answerBusy, setAnswerBusy] = useState(false)

  // Manage questions
  const [manageOpen, setManageOpen] = useState(false)
  const [questionDraft, setQuestionDraft] = useState('')
  const [editingQuestion, setEditingQuestion] = useState(null)
  const [removingQuestion, setRemovingQuestion] = useState(null)
  const [manageError, setManageError] = useState(null)
  const [questionBusy, setQuestionBusy] = useState(false)
  const [removeBusy, setRemoveBusy] = useState(false)

  const canCreate = hasPermission('checklist.create')
  const canUpdate = hasPermission('checklist.update')
  const canDelete = hasPermission('checklist.update')

  useEffect(() => {
    api('/student-programs?per_page=500').then((res) => setPrograms(res.data.data ?? [])).catch(() => {})
    // Questions endpoint returns a plain array in the envelope's data field.
    api('/checklist/questions').then((res) => setQuestions(res.data ?? [])).catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setAnswers({})
    setFormError(null)
    setModalOpen(true)
  }

  async function openEdit(row) {
    setEditing(row)
    setForm({
      student_program_id: row.student_program_id,
      graduation_year: row.graduation_year ?? '',
      create_date: row.create_date ? String(row.create_date).slice(0, 10) : '',
    })
    setFormError(null)
    setModalOpen(true)
    try {
      const res = await api(`/checklists/${row.checklist_id}`)
      const a = {}
      ;(res.data.answers ?? []).forEach((x) => {
        a[x.question_id] = x.answer
      })
      setAnswers(a)
    } catch {
      setAnswers({})
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    const payload = {
      student_program_id: Number(form.student_program_id),
      graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
      create_date: form.create_date || null,
    }
    try {
      if (editing) {
        await crud.update(editing.checklist_id, {
          graduation_year: payload.graduation_year,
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

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.checklist_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(err.message || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function setAnswer(questionId, value) {
    if (!editing) return
    setAnswerBusy(true)
    try {
      await api(`/checklists/${editing.checklist_id}/answers`, {
        method: 'POST',
        body: { question_id: questionId, answer: value },
      })
      setAnswers((a) => ({ ...a, [questionId]: value }))
      await crud.reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setAnswerBusy(false)
    }
  }

  async function setChecklistStatus(status) {
    if (!editing) return
    setSaving(true)
    try {
      await crud.update(editing.checklist_id, { status })
      toast.success(t('crud.updated'))
      await crud.reload()
      setEditing((prev) => (prev ? { ...prev, status } : prev))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const answeredCount = Object.keys(answers).length

  // ---- manage questions ----

  async function loadManageData() {
    const qRes = await api('/checklist/questions')
    setQuestions(qRes.data ?? [])
  }

  function openManage() {
    setQuestionDraft('')
    setEditingQuestion(null)
    setRemovingQuestion(null)
    setManageError(null)
    setManageOpen(true)
    loadManageData().catch((err) => setManageError(err.message))
  }

  async function addQuestion() {
    const text = questionDraft.trim()
    if (!text) return
    setQuestionBusy(true)
    try {
      await api('/checklist/questions', { method: 'POST', body: { question_text: text } })
      toast.success(t('crud.created'))
      setQuestionDraft('')
      await loadManageData()
      await crud.reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setQuestionBusy(false)
    }
  }

  async function saveQuestion(e) {
    e.preventDefault()
    if (!editingQuestion?.question_text.trim()) return
    setQuestionBusy(true)
    try {
      await api(`/checklist/questions/${editingQuestion.question_id}`, {
        method: 'PUT',
        body: { question_text: editingQuestion.question_text },
      })
      toast.success(t('crud.updated'))
      setEditingQuestion(null)
      await loadManageData()
      await crud.reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setQuestionBusy(false)
    }
  }

  async function handleRemoveQuestion() {
    if (!removingQuestion) return
    setRemoveBusy(true)
    try {
      await api(`/checklist/questions/${removingQuestion.question_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      setRemovingQuestion(null)
      await loadManageData()
      await crud.reload()
    } catch (err) {
      toast.error(err.message)
      setRemovingQuestion(null)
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
              <ListChecks className="h-4.5 w-4.5" />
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
      key: 'progress',
      header: t('fields.answer'),
      render: (row) => {
        const total = questions.length
        const done = (row.answers ?? []).length
        return (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-neutral-800">
              <div
                className="h-full rounded-full bg-brand-500 transition-all"
                style={{ width: total ? `${Math.round((done / total) * 100)}%` : '0%' }}
              />
            </div>
            <span className="text-xs tabular-nums text-slate-500 dark:text-neutral-400">
              {done}/{total}
            </span>
          </div>
        )
      },
    },
    {
      key: 'year',
      header: t('fields.graduationYear'),
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.graduation_year ?? '—'}</span>,
    },
    {
      key: 'status',
      header: t('fields.status'),
      render: (row) => <WorkflowStatusBadge status={row.status} />,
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
              className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-xl dark:hover:bg-rose-950/40"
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
        title={t('pages.checklists.title')}
        subtitle={t('pages.checklists.subtitle')}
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
              <option value="draft">{t('fields.statusDraft')}</option>
              <option value="completed">{t('fields.statusApproved')}</option>
            </select>
            {canUpdate && (
              <button onClick={openManage} className="btn-ghost">
                <ListChecks className="h-4 w-4" />
                {t('pages.checklists.manageQuestions')}
              </button>
            )}
            {canCreate && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('pages.checklists.add')}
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
        onClose={() => setModalOpen(false)}
        title={editing ? t('pages.checklists.edit') : t('pages.checklists.add')}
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
            <Field label={t('fields.graduationYear')}>
              <input
                type="number"
                min={1990}
                max={2100}
                className="input"
                value={form.graduation_year}
                onChange={(e) => setForm((f) => ({ ...f, graduation_year: e.target.value }))}
              />
            </Field>
            <Field label={t('fields.createDate')}>
              <DateField
                value={form.create_date}
                onChange={(v) => setForm((f) => ({ ...f, create_date: v }))}
              />
            </Field>
          </div>

          {editing && (
            <>
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    {t('fields.question')}
                  </div>
                  <span className="text-xs tabular-nums text-slate-400 dark:text-neutral-500">
                    {answeredCount}/{questions.length}
                  </span>
                </div>
                <div className="max-h-72 space-y-1.5 overflow-y-auto pe-1">
                  {questions.map((q) => (
                    <div
                      key={q.question_id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 dark:border-neutral-700"
                    >
                      <p className="text-sm text-slate-700 dark:text-neutral-200">{q.question_text}</p>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAnswer(q.question_id, 'yes')}
                          disabled={answerBusy}
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                            answers[q.question_id] === 'yes'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                              : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t('fields.yes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAnswer(q.question_id, 'no')}
                          disabled={answerBusy}
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                            answers[q.question_id] === 'no'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                              : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {t('fields.no')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {editing.status === 'completed' ? (
                <button
                  type="button"
                  onClick={() => setChecklistStatus('draft')}
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <RotateCcw className="h-4 w-4" />
                  {saving ? t('crud.saving') : t('pages.checklists.markAsDraft')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setChecklistStatus('completed')}
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? t('crud.saving') : t('fields.complete')}
                </button>
              )}
            </>
          )}
        </form>
      </Modal>

      {/* Manage questions */}
      <Modal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title={t('pages.checklists.manageQuestions')}
        wide
      >
        <div className="space-y-5">
          <FormError message={manageError} />

          <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
              <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              {t('fields.question')}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                addQuestion()
              }}
              className="mb-3 flex items-center gap-2"
            >
              <input
                className="input flex-1 py-2 text-sm"
                placeholder={t('pages.checklists.addQuestion')}
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                aria-label={t('pages.checklists.addQuestion')}
              />
              <button type="submit" disabled={questionBusy || !questionDraft.trim()} className="btn-primary py-2 text-sm">
                <Plus className="h-4 w-4" />
                {t('pages.checklists.addQuestion')}
              </button>
            </form>

            {questions.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-neutral-500">{t('crud.noResults')}</p>
            ) : (
              <ul className="max-h-80 space-y-1.5 overflow-y-auto pe-1">
                {questions.map((q) => {
                  const isEditing = editingQuestion?.question_id === q.question_id
                  return (
                    <li key={q.question_id} className="rounded-xl border border-slate-200 px-3 py-2 dark:border-neutral-700">
                      {isEditing ? (
                        <form onSubmit={saveQuestion} className="flex items-center gap-2">
                          <input
                            className="input flex-1 py-1.5 text-sm"
                            value={editingQuestion.question_text}
                            onChange={(e) => setEditingQuestion((v) => ({ ...v, question_text: e.target.value }))}
                            autoFocus
                            aria-label={t('pages.checklists.questionText')}
                          />
                          <button type="submit" disabled={questionBusy} className="btn-primary py-1.5 text-sm">
                            <Check className="h-4 w-4" />
                            {t('crud.save')}
                          </button>
                          <button type="button" onClick={() => setEditingQuestion(null)} className="btn-ghost py-1.5 text-sm">
                            {t('crud.cancel')}
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <p className="min-w-0 flex-1 text-sm text-slate-700 dark:text-neutral-200">{q.question_text}</p>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() => setEditingQuestion({ ...q })}
                              className="btn-ghost p-1.5"
                              aria-label={t('crud.edit')}
                              title={t('crud.edit')}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setRemovingQuestion(q)}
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
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.checklists.deleteHint')}
      />

      <ConfirmDialog
        open={Boolean(removingQuestion)}
        onClose={() => setRemovingQuestion(null)}
        onConfirm={handleRemoveQuestion}
        busy={removeBusy}
        hint={t('pages.checklists.questionHasAnswers')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {unsavedDialog}
    </div>
  )
}
