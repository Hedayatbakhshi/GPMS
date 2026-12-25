import { useEffect, useRef, useState } from 'react'
import { Check, CheckCircle2, ChevronDown, ChevronUp, GripVertical, ListChecks, Pencil, Plus, Printer, RotateCcw, Search, Trash2, XCircle } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useEdgeAutoScroll } from '../hooks/useEdgeAutoScroll'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import YearField from '../components/YearField'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader, WorkflowStatusBadge } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { translateError } from '../utils/translateError'
import { gregorianYearToCalendar } from '../utils/calendars'
import { buildChecklistTemplateHtml, openPrintWindow } from '../utils/officialForms'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

const EMPTY = { student_program_id: '', graduation_year: '', create_date: '' }

// سال فراغت on the printed checklist carries the calendar's suffix
// (میلادی / ه ش / ه ق), matching the calendar the year was chosen in.
const CAL_YEAR_SUFFIX = { gregorian: 'میلادی', shamsi: 'ه ش', qamari: 'ه ق' }

function graduationYearForPrint(value, calendar) {
  const gy = Number(value)
  if (!gy) return ''
  return `${gregorianYearToCalendar(gy, calendar)} ${CAL_YEAR_SUFFIX[calendar] ?? 'میلادی'}`
}

export default function ThesisChecklists() {
  const { t, formatNumber, effectiveCalendar } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/checklists')
  const [questions, setQuestions] = useState([])
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(EMPTY)
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  const [editing, setEditing] = useState(null)
  const [answers, setAnswers] = useState({})
  const [modalOpen, setModalOpen] = useState(false)

  const edgeScroll1 = useEdgeAutoScroll({ edgeSize: 60, maxSpeed: 8, easing: 0.16 })
  const edgeScroll2 = useEdgeAutoScroll({ edgeSize: 60, maxSpeed: 8, easing: 0.16 })

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => setModalOpen(false))
  const [saving, setSaving] = useState(false)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [answerBusy, setAnswerBusy] = useState(false)

  // Manage questions
  const [manageOpen, setManageOpen] = useState(false)
  const [expandedCategories, setExpandedCategories] = useState(() => new Set())
  const [questionDraft, setQuestionDraft] = useState('')
  const [questionCategory, setQuestionCategory] = useState('')
  const [editingQuestion, setEditingQuestion] = useState(null)
  const [removingQuestion, setRemovingQuestion] = useState(null)
  const [manageError, setManageError] = useState(null)
  const [questionBusy, setQuestionBusy] = useState(false)
  const [removeBusy, setRemoveBusy] = useState(false)

  // Manage categories
  const [categoryDraft, setCategoryDraft] = useState('')
  const [editingCategory, setEditingCategory] = useState(null)
  const [removingCategory, setRemovingCategory] = useState(null)
  const [categoryBusy, setCategoryBusy] = useState(false)
  const [removeCatBusy, setRemoveCatBusy] = useState(false)
  const [catOrder, setCatOrder] = useState(null)
  const [draggingCat, setDraggingCat] = useState(null)
  const catDragRef = useRef(null)
  // Tick-selected categories for the bulk delete action.
  const [selectedCategories, setSelectedCategories] = useState(() => new Set())
  const [bulkRemoveOpen, setBulkRemoveOpen] = useState(false)
  const [bulkRemoveBusy, setBulkRemoveBusy] = useState(false)

  const canCreate = hasPermission('checklist.create')
  const canUpdate = hasPermission('checklist.update')
  const canDelete = hasPermission('checklist.update')

  useEffect(() => {
    // Questions endpoint returns a plain array in the envelope's data field.
    api('/checklist/questions').then((res) => setQuestions(res.data ?? [])).catch(() => {})
    api('/checklist/categories').then((res) => setCategories(res.data ?? [])).catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setAnswers({})
    setFormError(null)
    setFieldErrors({})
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
    // Combobox fields can't use native `required` validation (the trigger is a
    // button), so validate here and surface the message under the field.
    if (!form.student_program_id) {
      setFieldErrors({ student_program_id: t('validation.required') })
      setSaving(false)
      return
    }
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
      setFormError(translateError(err, t))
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
      toast.error(translateError(err, t) || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function setAnswer(questionId, value) {
    if (!editing) return
    setAnswerBusy(true)
    try {
      // Toggle: clicking the same value removes the answer
      if (answers[questionId] === value) {
        await api(`/checklists/${editing.checklist_id}/answers`, {
          method: 'DELETE',
          body: { question_id: questionId },
        })
        setAnswers((a) => {
          const next = { ...a }
          delete next[questionId]
          return next
        })
      } else {
        await api(`/checklists/${editing.checklist_id}/answers`, {
          method: 'POST',
          body: { question_id: questionId, answer: value },
        })
        setAnswers((a) => ({ ...a, [questionId]: value }))
      }
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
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
      toast.error(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  const answeredCount = Object.keys(answers).length

  // ---- manage questions ----

  async function loadManageData() {
    const qRes = await api('/checklist/questions')
    setQuestions(qRes.data ?? [])
    const cRes = await api('/checklist/categories')
    const cats = cRes.data ?? []
    setCategories(cats)
    // Drop ticks for categories that no longer exist, so the bulk action never
    // targets a stale id.
    setSelectedCategories((prev) => {
      const ids = new Set(cats.map((c) => c.category_id))
      const next = new Set([...prev].filter((id) => ids.has(id)))
      return next.size === prev.size ? prev : next
    })
  }

  function toggleCategory(catKey) {
    setExpandedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(catKey)) next.delete(catKey)
      else next.add(catKey)
      return next
    })
  }

  function openManage() {
    setQuestionDraft('')
    setQuestionCategory('')
    setEditingQuestion(null)
    setRemovingQuestion(null)
    setCategoryDraft('')
    setEditingCategory(null)
    setRemovingCategory(null)
    setSelectedCategories(new Set())
    setBulkRemoveOpen(false)
    setManageError(null)
    setManageOpen(true)
    loadManageData().catch((err) => setManageError(err.message))
  }

  // ---- category CRUD ----

  async function addCategory() {
    const name = categoryDraft.trim()
    if (!name) return
    setCategoryBusy(true)
    try {
      await api('/checklist/categories', { method: 'POST', body: { category_name: name } })
      toast.success(t('crud.created'))
      setCategoryDraft('')
      await loadManageData()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setCategoryBusy(false)
    }
  }

  async function saveCategory(e) {
    e.preventDefault()
    if (!editingCategory?.category_name.trim()) return
    setCategoryBusy(true)
    try {
      await api(`/checklist/categories/${editingCategory.category_id}`, {
        method: 'PUT',
        body: { category_name: editingCategory.category_name },
      })
      toast.success(t('crud.updated'))
      setEditingCategory(null)
      await loadManageData()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setCategoryBusy(false)
    }
  }

  async function handleRemoveCategory() {
    if (!removingCategory) return
    setRemoveCatBusy(true)
    try {
      await api(`/checklist/categories/${removingCategory.category_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      setRemovingCategory(null)
      await loadManageData()
    } catch (err) {
      toast.error(translateError(err, t))
      setRemovingCategory(null)
    } finally {
      setRemoveCatBusy(false)
    }
  }

  function toggleCategorySelection(categoryId) {
    setSelectedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(categoryId)) next.delete(categoryId)
      else next.add(categoryId)
      return next
    })
  }

  const allCategoriesSelected =
    categories.length > 0 && categories.every((c) => selectedCategories.has(c.category_id))

  function toggleAllCategories() {
    setSelectedCategories(
      allCategoriesSelected ? new Set() : new Set(categories.map((c) => c.category_id)),
    )
  }

  // Best-effort bulk delete: the API refuses a category that still holds
  // questions (409), so each id is sent on its own and partial success is
  // reported instead of rolling the whole batch back.
  async function handleBulkRemoveCategories() {
    const ids = [...selectedCategories]
    if (!ids.length) return
    setBulkRemoveBusy(true)
    let deleted = 0
    let failed = 0
    for (const id of ids) {
      try {
        await api(`/checklist/categories/${id}`, { method: 'DELETE' })
        deleted += 1
      } catch {
        failed += 1
      }
    }
    setBulkRemoveBusy(false)
    setBulkRemoveOpen(false)
    setSelectedCategories(new Set())
    await loadManageData()
    if (deleted > 0) toast.success(t('crud.deletedMany').replace('{count}', formatNumber(deleted)))
    if (failed > 0) toast.error(t('crud.deleteFailedMany').replace('{failed}', formatNumber(failed)))
  }

  const catGroupedBase = [
    ...categories.map((c) => ({
      key: c.category_id,
      name: c.category_name,
      items: questions.filter((q) => q.category?.category_id === c.category_id),
    })),
  ]
  const uncatItems = questions.filter((q) => !q.category?.category_id)
  if (uncatItems.length > 0) {
    catGroupedBase.push({ key: null, name: t('pages.checklists.uncategorized'), items: uncatItems })
  }

  // Pointer-based drag reorder for the Manage Questions panel.
  // The dragged item is inserted at the pointer's position: top half of a
  // row drops it above that row, bottom half drops it below it.
  function startCatDrag(e, key, el) {
    if (e.button !== 0) return
    e.preventDefault()
    const catKey = String(key)
    setDraggingCat(catKey)
    catDragRef.current = {
      order: catGroupedBase.map((g) => String(g.key ?? '__none__')),
    }
    setCatOrder([...catDragRef.current.order])

    const onMove = (ev) => {
      const drag = catDragRef.current
      if (!drag) return
      const container = el.closest('[data-cat-list]')
      if (!container) return
      const kids = [...container.children].filter((k) => k.dataset.catKey && k.dataset.catKey !== catKey)
      const pointerY = ev.clientY
      // Index in the order-without-dragged list where the item should land.
      let insertIdx = kids.length
      for (let i = 0; i < kids.length; i++) {
        const r = kids[i].getBoundingClientRect()
        if (pointerY < r.top + r.height / 2) {
          insertIdx = i
          break
        }
      }
      const next = drag.order.filter((k) => k !== catKey)
      next.splice(insertIdx, 0, catKey)
      if (next.join('|') !== drag.order.join('|')) {
        drag.order = next
        setCatOrder(next)
      }
    }

    const onUp = async () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      const drag = catDragRef.current
      catDragRef.current = null
      setDraggingCat(null)
      setCatOrder(null)
      if (!drag) return
      const order = drag.order.filter((k) => k !== '__none__').map(Number)
      if (!order.length) return
      try {
        await api('/checklist/categories/reorder', { method: 'PUT', body: { order } })
        await loadManageData()
      } catch (err) {
        toast.error(translateError(err, t))
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  async function addQuestion() {
    const text = questionDraft.trim()
    if (!text) return
    setQuestionBusy(true)
    try {
      const catId = questionCategory ? Number(questionCategory) : undefined
      await api('/checklist/questions', { method: 'POST', body: { question_text: text, category_id: catId } })
      toast.success(t('crud.created'))
      setQuestionDraft('')
      setQuestionCategory('')
      await loadManageData()
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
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
        body: { question_text: editingQuestion.question_text, category_id: editingQuestion.category_id },
      })
      toast.success(t('crud.updated'))
      setEditingQuestion(null)
      await loadManageData()
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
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
      toast.error(translateError(err, t))
      setRemovingQuestion(null)
    } finally {
      setRemoveBusy(false)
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
              <ListChecks className="h-4.5 w-4.5" />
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
      key: 'progress',
      header: t('fields.answer'),
      className: 'text-center',
      render: (row) => {
        const total = questions.length
        const done = (row.answers ?? []).length
        return (
          <div className="flex items-center justify-center gap-2">
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-neutral-800">
              <div
                className="h-full rounded-full bg-brand-500 transition-all"
                style={{ width: total ? `${Math.round((done / total) * 100)}%` : '0%' }}
              />
            </div>
            <span className="text-xs tabular-nums text-slate-600 dark:text-neutral-400">
              {done}/{total}
            </span>
          </div>
        )
      },
    },
    {
      key: 'year',
      header: t('fields.graduationYear'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{row.graduation_year ?? '—'}</span>,
    },
    {
      key: 'status',
      header: t('fields.status'),
      className: 'text-center',
      render: (row) => <WorkflowStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-32 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Tooltip content={t('crud.print')}>
            <button
              onClick={async () => {
                const sp = row.student_program ?? {}
                const st = sp.student ?? {}
                const dept = sp.department ?? {}
                const fac = dept.faculty ?? {}
                const uni = fac.university ?? {}
                // Fetch this checklist's answers from the API
                let answers = {}
                try {
                  const res = await api(`/checklists/${row.checklist_id}`)
                  ;(res.data.answers ?? []).forEach((x) => {
                    answers[x.question_id] = x.answer
                  })
                } catch { /* use empty answers */ }
                const html = buildChecklistTemplateHtml({
                  studentData: {
                    name: [st.name, st.last_name].filter(Boolean).join(' '),
                    father_name: st.father_name ?? '',
                    department: dept.department_name ?? '',
                    faculty: fac.faculty_name ?? '',
                    university: uni.university_name ?? '',
                    graduation_year: graduationYearForPrint(row.graduation_year, effectiveCalendar),
                  },
                  categories,
                  questions,
                  answers,
                })
                openPrintWindow(html)
              }}
              className="btn-ghost p-2" aria-label={t('crud.print')}
            >
              <Printer className="h-4 w-4" />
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
                className="p-2 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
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
                className="search-input ps-9"
                aria-label={t('crud.search')}
              />
            </div>
            <div className="w-40">
              <Combobox
                options={[
                  { value: '', label: t('fields.status') },
                  { value: 'draft', label: t('fields.statusDraft') },
                  { value: 'completed', label: t('fields.statusCompleted') },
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
            {canUpdate && (
              <button onClick={openManage} className="btn-primary">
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
        tableId="thesis-checklists"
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
        title={editing ? t('pages.checklists.edit') : t('pages.checklists.add')}
        xlWide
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
            <Field label={t('fields.studentProgram')} required error={fieldErrors.student_program_id}>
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
            <Field label={t('fields.graduationYear')}>
              <YearField
                value={form.graduation_year}
                onChange={(v) => setForm((f) => ({ ...f, graduation_year: v }))}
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
              <div className="rounded-lg border border-slate-200 p-4 dark:border-neutral-700">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    {t('fields.question')}
                  </div>
                  <span className="text-xs tabular-nums text-slate-500 dark:text-neutral-500">
                    {answeredCount}/{questions.length}
                  </span>
                </div>
                <div ref={edgeScroll1.ref} onMouseMove={edgeScroll1.onMouseMove} onMouseLeave={edgeScroll1.onMouseLeave} tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.currentTarget.scrollBy({ top: e.key === 'ArrowDown' ? 120 : -120, behavior: 'smooth' }) } }} className="max-h-[32rem] space-y-3 overflow-y-auto pe-1 outline-none">
                  {(() => {
                    const grouped = []
                    questions.forEach((q) => {
                      const catName = q.category?.category_name ?? null
                      const existing = grouped.find((g) => g.category === catName)
                      if (existing) {
                        existing.items.push(q)
                      } else {
                        grouped.push({ category: catName, items: [q] })
                      }
                    })
                    return grouped.map((g, gi) => (
                      <div key={gi}>
                        {g.category && (
                          <p className="mb-1.5 px-1 text-center text-base font-bold text-black dark:text-white">{g.category}</p>
                        )}
                        <div className="space-y-1.5">
                          {g.items.map((q) => (
                            <div
                              key={q.question_id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 dark:border-neutral-700"
                            >
                              <p className="text-base text-slate-700 dark:text-neutral-200">{q.question_text}</p>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setAnswer(q.question_id, 'yes')}
                                  disabled={answerBusy}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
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
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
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
                    ))
                  })()}
                </div>
              </div>

              {editing.status === 'completed' ? (
                <button
                  type="button"
                  onClick={() => setChecklistStatus('draft')}
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <RotateCcw className="h-4 w-4" />
                  {saving ? t('crud.saving') : t('pages.checklists.markAsDraft')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setChecklistStatus('completed')}
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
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

          {/* Add question form */}
          <div className="rounded-lg border border-slate-200 p-4 dark:border-neutral-700">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
              <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              {t('pages.checklists.addQuestion')}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                addQuestion()
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_14rem_auto]"
            >
              <input
                className="input text-sm"
                placeholder={t('pages.checklists.questionText')}
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                aria-label={t('pages.checklists.addQuestion')}
              />
              <Combobox
                options={[
                  { value: '', label: t('pages.checklists.uncategorized') },
                  ...categories.map((c) => ({ value: String(c.category_id), label: c.category_name })),
                ]}
                value={questionCategory}
                onChange={setQuestionCategory}
                placeholder={t('pages.checklists.uncategorized')}
                searchPlaceholder={t('crud.search')}
                emptyMessage={t('crud.noResults')}
                aria-label={t('fields.category')}
              />
              <button type="submit" disabled={questionBusy || !questionDraft.trim()} className="btn-primary py-2 text-sm">
                <Plus className="h-4 w-4" />
                {t('pages.checklists.addQuestion')}
              </button>
            </form>
          </div>

          {/* Bulk category selection bar */}
          {canDelete && categories.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-800/40">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={allCategoriesSelected}
                  onChange={toggleAllCategories}
                  className="h-4 w-4 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-neutral-600 dark:bg-neutral-700"
                  aria-label={t('crud.selectAll')}
                />
                {allCategoriesSelected ? t('crud.deselectAll') : t('crud.selectAll')}
              </label>
              {selectedCategories.size > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-brand-700 tabular-nums dark:text-brand-300">
                    {t('crud.selectedCount').replace('{count}', formatNumber(selectedCategories.size))}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBulkRemoveOpen(true)}
                    className="btn-danger px-2.5 py-1.5 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('crud.deleteSelected')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Category management + questions accordion */}
          {(() => {
            const ordered = catOrder
              ? catOrder
                  .map((k) => catGroupedBase.find((g) => String(g.key ?? '__none__') === k))
                  .filter(Boolean)
              : catGroupedBase

            return (
              <div ref={edgeScroll2.ref} onMouseMove={edgeScroll2.onMouseMove} onMouseLeave={edgeScroll2.onMouseLeave} tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.currentTarget.scrollBy({ top: e.key === 'ArrowDown' ? 120 : -120, behavior: 'smooth' }) } }} className="max-h-[32rem] space-y-3 overflow-y-auto px-1 outline-none">
                {/* Add category form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    addCategory()
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    className="input min-w-0 flex-1 text-sm"
                    placeholder={t('pages.checklists.addCategory')}
                    value={categoryDraft}
                    onChange={(e) => setCategoryDraft(e.target.value)}
                    aria-label={t('pages.checklists.addCategory')}
                  />
                  <button type="submit" disabled={categoryBusy || !categoryDraft.trim()} className="btn-primary py-2 text-sm">
                    <Plus className="h-4 w-4" />
                    {t('pages.checklists.addCategory')}
                  </button>
                </form>

                <div data-cat-list className="space-y-3">
                {ordered.map((g) => {
                  const catObj = categories.find((c) => c.category_id === g.key)
                  const isEditingCat = editingCategory?.category_id === g.key
                  const isExpanded = expandedCategories.has(g.key ?? '__none__')
                  const catKey = String(g.key ?? '__none__')
                  const isDragging = draggingCat === catKey
                  return (
                    <div
                      key={catKey}
                      data-cat-key={catKey}
                      className={`rounded-lg border overflow-hidden transition-all duration-200 ${
                        isDragging ? 'border-brand-400 shadow-lg shadow-brand-500/10 opacity-60 scale-[0.98]' : 'border-slate-200 dark:border-neutral-700'
                      }`}
                    >
                      {/* Category header */}
                      <div className="w-full flex items-center gap-2 px-4 py-3 bg-slate-50 hover:bg-slate-100 dark:bg-neutral-800/60 dark:hover:bg-neutral-800 transition-colors text-start">
                        {canDelete && catObj && (
                          <input
                            type="checkbox"
                            checked={selectedCategories.has(catObj.category_id)}
                            onChange={() => toggleCategorySelection(catObj.category_id)}
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-neutral-600 dark:bg-neutral-700"
                            aria-label={t('crud.selectRow')}
                          />
                        )}
                        {catObj && (
                          <Tooltip content={t('crud.dragToReorder')}>
                            <button
                              type="button"
                              onPointerDown={(e) => startCatDrag(e, g.key, e.currentTarget.closest('[data-cat-key]'))}
                              className="cursor-grab active:cursor-grabbing touch-none p-0.5 text-slate-300 hover:text-slate-500 dark:text-neutral-600 dark:hover:text-neutral-400 transition-colors"
                              aria-label={t('crud.dragToReorder')}
                            >
                              <GripVertical className="h-4 w-4" />
                            </button>
                          </Tooltip>
                        )}
                        <button type="button" onClick={() => toggleCategory(g.key ?? '__none__')} className="flex items-center gap-2 flex-1 text-start">
                          {isExpanded ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />}
                          {isEditingCat ? (
                            <form onSubmit={(e) => { e.preventDefault(); saveCategory(e) }} className="flex items-center gap-2 flex-1">
                              <input
                                className="input min-w-0 flex-1 py-1 text-sm"
                                value={editingCategory.category_name}
                                onChange={(e) => setEditingCategory((v) => ({ ...v, category_name: e.target.value }))}
                                autoFocus
                                aria-label={t('fields.category')}
                              />
                              <div className="flex flex-none items-center gap-1">
                                <button type="submit" disabled={categoryBusy} className="btn-primary py-1 text-xs">
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button type="button" onClick={() => setEditingCategory(null)} className="btn-ghost py-1 text-xs">
                                  {t('crud.cancel')}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <span className="flex-1 text-center text-sm font-bold text-slate-800 dark:text-white">{g.name ?? t('pages.checklists.uncategorized')}</span>
                          )}
                        </button>
                        <span className="text-xs font-semibold text-slate-600 dark:text-neutral-400 tabular-nums">
                          {formatNumber(g.items.length)} {t('fields.question')}
                        </span>
                        {!isEditingCat && catObj && (canUpdate || canDelete) && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            {canUpdate && (
                            <Tooltip content={t('crud.edit')}>
                              <button
                                onClick={() => setEditingCategory({ ...catObj })}
                                className="btn-ghost p-1"
                                aria-label={t('crud.edit')}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </Tooltip>
                            )}
                            {canDelete && (
                            <Tooltip content={t('crud.delete')}>
                              <button
                                onClick={() => setRemovingCategory(catObj)}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg transition dark:hover:bg-rose-950/40"
                                aria-label={t('crud.delete')}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </Tooltip>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Questions rows */}
                      {isExpanded && (
                        <div className="divide-y divide-slate-100 dark:divide-neutral-700">
                          {g.items.length === 0 ? (
                            <p className="px-4 py-3 text-sm text-slate-500 dark:text-neutral-500">{t('crud.noResults')}</p>
                          ) : g.items.map((q, qi) => {
                            const isEditing = editingQuestion?.question_id === q.question_id
                            return (
                              <div key={q.question_id} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-neutral-800/40 transition-colors">
                                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-500 dark:bg-neutral-700 dark:text-neutral-400">{qi + 1}</span>
                                {isEditing ? (
                                  <form onSubmit={saveQuestion} className="grid grid-cols-1 gap-2 sm:grid-cols-[12rem_1fr_auto]">
                                    <Combobox
                                      options={[
                                        { value: '', label: t('pages.checklists.uncategorized') },
                                        ...categories.map((c) => ({ value: String(c.category_id), label: c.category_name })),
                                      ]}
                                      value={editingQuestion.category_id ?? ''}
                                      onChange={(v) =>
                                        setEditingQuestion((v2) => ({
                                          ...v2,
                                          category_id: v === '' ? null : Number(v),
                                        }))
                                      }
                                      aria-label={t('fields.category')}
                                      placeholder={t('pages.checklists.uncategorized')}
                                      searchPlaceholder={t('crud.search')}
                                      emptyMessage={t('crud.noResults')}
                                    />
                                    <input
                                      className="input min-w-0 text-sm"
                                      value={editingQuestion.question_text}
                                      onChange={(e) => setEditingQuestion((v) => ({ ...v, question_text: e.target.value }))}
                                      autoFocus
                                      aria-label={t('pages.checklists.questionText')}
                                    />
                                    <div className="flex items-center gap-1">
                                      <button type="submit" disabled={questionBusy} className="btn-primary py-2 text-sm">
                                        <Check className="h-3.5 w-3.5" />
                                        {t('crud.save')}
                                      </button>
                                      <button type="button" onClick={() => setEditingQuestion(null)} className="btn-ghost py-2 text-sm">
                                        {t('crud.cancel')}
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="min-w-0 flex-1 text-sm font-medium text-slate-700 dark:text-neutral-200">{q.question_text}</p>
                                    {(canUpdate || canDelete) && (
                                    <div className="flex shrink-0 items-center gap-1">
                                      {canUpdate && (
                                      <Tooltip content={t('crud.edit')}>
                                        <button
                                          onClick={() => setEditingQuestion({ ...q, category_id: q.category?.category_id ?? null })}
                                          className="btn-ghost p-1.5"
                                          aria-label={t('crud.edit')}
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                      </Tooltip>
                                      )}
                                      {canDelete && (
                                      <Tooltip content={t('crud.delete')}>
                                        <button
                                          onClick={() => setRemovingQuestion(q)}
                                          className="p-1.5 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
                                          aria-label={t('crud.delete')}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </Tooltip>
                                      )}
                                    </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
                </div>
              </div>
            )
          })()}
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

      <ConfirmDialog
        open={bulkRemoveOpen}
        onClose={() => setBulkRemoveOpen(false)}
        onConfirm={handleBulkRemoveCategories}
        busy={bulkRemoveBusy}
        title={t('pages.checklists.bulkDeleteTitle')}
        message={t('crud.selectedCount').replace('{count}', formatNumber(selectedCategories.size))}
        hint={t('pages.checklists.bulkDeleteHint')}
      />

      <ConfirmDialog
        open={Boolean(removingCategory)}
        onClose={() => setRemovingCategory(null)}
        onConfirm={handleRemoveCategory}
        busy={removeCatBusy}
        hint={t('pages.checklists.categoryHasQuestions')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
