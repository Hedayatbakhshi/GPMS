import {useEffect, useRef, useState} from 'react'
import {
    Award,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    GripVertical,
    ListChecks,
    MapPin,
    Pencil,
    Plus,
    Printer,
    RotateCcw,
    Search,
    Trash2,
    UserCheck,
    X,
} from 'lucide-react'
import {api} from '../api/client'
import {useCrud} from '../hooks/useCrud'
import {useDirtyModalForm} from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import {useAuth} from '../context/AuthContext'
import {useLanguage} from '../context/LanguageContext'
import {useToast} from '../context/ToastContext'
import DataTable from '../components/DataTable'
import DateField from '../components/DateField'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import Tooltip from '../components/Tooltip'
import {Field, FormError, PageHeader, WorkflowStatusBadge} from '../components/ui'
import {Combobox} from '../components/ui/combobox'
import {buildDefenseFormHtml, openPrintWindow} from '../utils/officialForms'
import {translateError} from '../utils/translateError'
import {toWesternDigits} from '../utils/validation'
import {useAsyncOptions} from '../hooks/useAsyncOptions'
import {formatSupervisorName} from '../utils/formatters'

const EMPTY = {student_program_id: '', location_id: '', defense_date: '', chairman_verification: ''}

/** Performance scale from excellent down to fail — shown as level badges. */
const GRADE_LEVELS = [
    {key: 'excellent', label: 'ممتاز (90 - 100)'},
    {key: 'vgood', label: 'جید جدا (80 - 90)'},
    {key: 'good', label: 'جید (60 - 80)'},
    {key: 'fail', label: 'رد (کمتر از 60)'},
]

/** Performance grade from percentage (100-point scale, matching form.html). */
function getGrade(percentage) {
    if (percentage >= 90) return {key: 'excellent', text: 'ممتاز', color: 'bg-emerald-500'}
    if (percentage >= 80) return {key: 'vgood', text: 'جید جدا', color: 'bg-teal-500'}
    if (percentage >= 60) return {key: 'good', text: 'جید', color: 'bg-amber-500'}
    return {key: 'fail', text: 'رد', color: 'bg-red-600'}
}

export default function DefenseEvaluations() {
    const {t, lang, formatDate, formatNumber, dir} = useLanguage()
    const {hasPermission} = useAuth()
    const toast = useToast()

    const crud = useCrud('/defense-evaluations')
    const [locations, setLocations] = useState([])
    const [criteria, setCriteria] = useState([])
    const [form, setForm] = useState(EMPTY)
    const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
    const programs = programOptions.items
    const [editing, setEditing] = useState(null)
    const [detail, setDetail] = useState(null)
    const [scores, setScores] = useState({})
    const [thesisScores, setThesisScores] = useState([''])
    const [modalOpen, setModalOpen] = useState(false)

    const dirty = useDirtyModalForm(form, modalOpen)
    const {requestClose, dialog: dirtyCloseDialog} = useDirtyModalClose(dirty, () => {
        detailReqRef.current += 1
        setModalOpen(false)
    })
    const [saving, setSaving] = useState(false)
    // Field-level errors for comboboxes (trigger is a button; native `required`
    // validation can't fire for them).
    const [fieldErrors, setFieldErrors] = useState({})
    const [formError, setFormError] = useState(null)
    const detailReqRef = useRef(0)

    const canCreate = hasPermission('evaluation.create')
    const canUpdate = hasPermission('evaluation.update')
    const canDelete = hasPermission('evaluation.delete')
    const canApprove = hasPermission('evaluation.approve')
    const canManageCriteria = hasPermission('criterion.update')

    // Manage criteria state
    const [manageOpen, setManageOpen] = useState(false)
    const [criterionDraft, setCriterionDraft] = useState({
        criterion_name: '',
        category: '',
        description: '',
        maximum_score: 10
    })
    const [editingCriterion, setEditingCriterion] = useState(null)
    const [removingCriterion, setRemovingCriterion] = useState(null)
    const [manageError, setManageError] = useState(null)
    const [criterionBusy, setCriterionBusy] = useState(false)
    const [removeBusy, setRemoveBusy] = useState(false)

    // Manage presentation-locations state
    const [manageLocationsOpen, setManageLocationsOpen] = useState(false)
    const [locationDraft, setLocationDraft] = useState({location_name: '', remarks: ''})
    const [editingLocation, setEditingLocation] = useState(null)
    const [removingLocation, setRemovingLocation] = useState(null)
    const [locationsError, setLocationsError] = useState(null)
    const [locationBusy, setLocationBusy] = useState(false)
    const [locationRemoveBusy, setLocationRemoveBusy] = useState(false)
    const [expandedCategories, setExpandedCategories] = useState(new Set())
    const [editingCategory, setEditingCategory] = useState(null) // category name being renamed
    const [categoryDraft, setCategoryDraft] = useState('')
    const [catOrder, setCatOrder] = useState(null)
    const [draggingCat, setDraggingCat] = useState(null)
    const [dragY, setDragY] = useState(0)
    const [dragTop, setDragTop] = useState(0)
    const dragRef = useRef(null)
    const dragOriginRef = useRef(null)

    useEffect(() => {
        loadLocations()
        loadCriteria()
    }, [])

    async function loadLocations() {
        try {
            const res = await api('/locations-of-presentation')
            setLocations(res.data ?? [])
        } catch {
            setLocations([])
        }
    }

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
        setScores({})
        setThesisScores([''])
        setFormError(null)
        setFieldErrors({})
        setModalOpen(true)
    }

    async function openEdit(row) {
        const reqId = ++detailReqRef.current
        setEditing(row)
        setForm({
            student_program_id: row.student_program_id,
            location_id: row.location_id ?? '',
            defense_date: row.defense_date ? String(row.defense_date).slice(0, 10) : '',
            chairman_verification: row.chairman_verification ?? '',
        })
        setDetail(null)
        setScores({})
        setThesisScores([''])
        setFormError(null)
        setFieldErrors({})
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
            const loaded = (res.data.thesis_scores ?? []).map((ts) => String(ts.score))
            setThesisScores(loaded.length ? loaded : [''])
        } catch {
            if (reqId === detailReqRef.current) setDetail(null)
        }
    }

    /** Persist the criteria + thesis score batch for the evaluation being edited. */
    async function persistScores() {
        if (!editing) return
        const entries = Object.entries(scores)
            .filter(([, v]) => v !== '' && v != null && v !== undefined)
            .map(([criterionId, value]) => ({
                criterion_id: Number(criterionId),
                score: Number(value),
            }))

        if (entries.length > 0) {
            await api(`/defense-evaluations/${editing.defense_evaluation_id}/scores`, {
                method: 'POST',
                body: {scores: entries},
            })
        }

        const thesisEntries = thesisScores
            .filter((v) => v !== '' && v != null && v !== undefined)
            .map((value) => ({score: Number(value)}))

        await api(`/defense-evaluations/${editing.defense_evaluation_id}/thesis-scores`, {
            method: 'POST',
            body: {scores: thesisEntries},
        })
    }

    // موضوع پیشنهادی comes from the student program (FK) — shown read-only.
    const selectedProgram = programs.find((p) => String(p.student_program_id) === String(form.student_program_id))
    const selectedTopic = selectedProgram?.suggested_topic?.topic_name ?? ''

    async function handleSave(e) {
        e.preventDefault()
        setSaving(true)
        setFormError(null)
        // Combobox fields can't use native `required` validation (the trigger is a
        // button), so validate here and surface the message under the field.
        if (!form.student_program_id) {
            setFieldErrors({student_program_id: t('validation.required')})
            setSaving(false)
            return
        }
        const payload = {
            student_program_id: Number(form.student_program_id),
            location_id: form.location_id ? Number(form.location_id) : null,
            defense_date: form.defense_date || null,
            chairman_verification: form.chairman_verification || null,
        }
        try {
            if (editing) {
                await crud.update(editing.defense_evaluation_id, {
                    location_id: payload.location_id,
                    defense_date: payload.defense_date,
                    chairman_verification: payload.chairman_verification,
                    status: editing.status,
                })
                // The single Save also persists criteria + thesis scores — the scores
                // panel previously carried its own (redundant) Save button.
                await persistScores()
                toast.success(t('crud.updated'))
            } else {
                await crud.create(payload)
                toast.success(t('crud.created'))
            }
            await crud.reload()
            setModalOpen(false)
        } catch (err) {
            setFormError(translateError(err, t))
        } finally {
            setSaving(false)
        }
    }

    async function printOfficialForm(row) {
        try {
            const res = await api(`/defense-evaluations/${row.defense_evaluation_id}`)
            const ok = openPrintWindow(buildDefenseFormHtml(res.data, t, document.documentElement.dir, formatDate))
            if (!ok) toast.error(t('forms.popupBlocked'))
        } catch (err) {
            toast.error(translateError(err, t))
        }
    }

    async function completeDefense() {
        if (!editing) return
        const reqId = detailReqRef.current
        setSaving(true)
        try {
            await api(`/defense-evaluations/${editing.defense_evaluation_id}/complete`, {method: 'POST'})
            toast.success(t('crud.updated'))
            await crud.reload()
            setEditing((prev) => (prev ? {...prev, status: 'completed'} : prev))
            if (reqId !== detailReqRef.current) return
            const res = await api(`/defense-evaluations/${editing.defense_evaluation_id}`)
            if (reqId !== detailReqRef.current) return
            setDetail(res.data)
        } catch (err) {
            toast.error(translateError(err, t))
        } finally {
            setSaving(false)
        }
    }

    async function setDefenseStatus(status) {
        if (!editing) return
        const reqId = detailReqRef.current
        setSaving(true)
        try {
            await crud.update(editing.defense_evaluation_id, {status})
            toast.success(t('crud.updated'))
            await crud.reload()
            setEditing((prev) => (prev ? {...prev, status} : prev))
            if (reqId !== detailReqRef.current) return
            const res = await api(`/defense-evaluations/${editing.defense_evaluation_id}`)
            if (reqId !== detailReqRef.current) return
            setDetail(res.data)
        } catch (err) {
            toast.error(translateError(err, t))
        } finally {
            setSaving(false)
        }
    }

    async function handleDelete(row) {
        if (!window.confirm(t('crud.confirmDelete'))) return
        try {
            await api(`/defense-evaluations/${row.defense_evaluation_id}`, {method: 'DELETE'})
            toast.success(t('crud.deleted'))
            await crud.reload()
        } catch (err) {
            toast.error(translateError(err, t))
        }
    }

    // ---- manage criteria ----

    function openManage() {
        setCriterionDraft({criterion_name: '', category: '', description: '', maximum_score: 10})
        setEditingCriterion(null)
        setEditingCategory(null)
        setRemovingCriterion(null)
        setManageError(null)
        setManageOpen(true)
        // Expand all categories by default
        const cats = new Set(criteria.map((c) => c.category).filter(Boolean))
        setExpandedCategories(cats)
    }

    function toggleCategory(cat) {
        setExpandedCategories((prev) => {
            const next = new Set(prev)
            if (next.has(cat)) next.delete(cat)
            else next.add(cat)
            return next
        })
    }

    async function addCriterion() {
        const name = criterionDraft.criterion_name.trim()
        const cat = criterionDraft.category.trim()
        if (!name) return
        if (cat && criteria.some((c) => c.category === cat)) {
            toast.error(t('errors.category_already_exists_edit_existing'))
            return
        }
        if (maxTotal + (Number(criterionDraft.maximum_score) || 0) + THESIS_MAX > 100) {
            toast.error(t('pages.defenseEvaluations.totalLimit'))
            return
        }
        setCriterionBusy(true)
        try {
            await api('/evaluation-criteria', {
                method: 'POST',
                body: {
                    criterion_name: name,
                    category: cat || null,
                    description: criterionDraft.description.trim() || null,
                    maximum_score: Number(criterionDraft.maximum_score) || 10,
                },
            })
            toast.success(t('crud.created'))
            setCriterionDraft({criterion_name: '', category: '', description: '', maximum_score: 10})
            await loadCriteria()
        } catch (err) {
            toast.error(translateError(err, t))
        } finally {
            setCriterionBusy(false)
        }
    }

    async function saveCriterion(e) {
        e.preventDefault()
        if (!editingCriterion?.criterion_name?.trim()) return
        const original = criteria.find((x) => x.criterion_id === editingCriterion.criterion_id)
        const oldMax = Number(original?.maximum_score) || 0
        const newMax = Number(editingCriterion.maximum_score) || 0
        if (maxTotal - oldMax + newMax + THESIS_MAX > 100) {
            toast.error(t('pages.defenseEvaluations.totalLimit'))
            return
        }
        setCriterionBusy(true)
        try {
            await api(`/evaluation-criteria/${editingCriterion.criterion_id}`, {
                method: 'PUT',
                body: {
                    criterion_name: editingCriterion.criterion_name,
                    category: editingCriterion.category,
                    description: editingCriterion.description,
                    maximum_score: Number(editingCriterion.maximum_score) || 10,
                    is_active: editingCriterion.is_active,
                },
            })
            toast.success(t('crud.updated'))
            setEditingCriterion(null)
            await loadCriteria()
        } catch (err) {
            toast.error(translateError(err, t))
        } finally {
            setCriterionBusy(false)
        }
    }

    async function saveCategoryName(e) {
        e.preventDefault()
        const newName = categoryDraft.trim()
        if (!editingCategory || !newName) return
        if (newName === editingCategory) {
            setEditingCategory(null)
            return
        }
        if (criteria.some((c) => c.category === newName)) {
            toast.error(t('errors.this_category_already_exists'))
            return
        }
        setCriterionBusy(true)
        try {
            await api('/evaluation-criteria/category', {
                method: 'PUT',
                body: {old_name: editingCategory, new_name: newName},
            })
            toast.success(t('crud.updated'))
            setEditingCategory(null)
            await loadCriteria()
        } catch (err) {
            toast.error(translateError(err, t))
        } finally {
            setCriterionBusy(false)
        }
    }

    async function handleRemoveCriterion() {
        if (!removingCriterion) return
        setRemoveBusy(true)
        try {
            await api(`/evaluation-criteria/${removingCriterion.criterion_id}`, {method: 'DELETE'})
            toast.success(t('crud.deleted'))
            setRemovingCriterion(null)
            await loadCriteria()
        } catch (err) {
            toast.error(translateError(err, t))
            setRemovingCriterion(null)
        } finally {
            setRemoveBusy(false)
        }
    }

    async function moveCriterion(criterionId, direction) {
        const sorted = [...criteria].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        const idx = sorted.findIndex((c) => c.criterion_id === criterionId)
        if (idx < 0) return
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1
        if (swapIdx < 0 || swapIdx >= sorted.length) return
        // Swap sort_order
        const a = sorted[idx]
        const b = sorted[swapIdx]
        const orderA = a.sort_order || 0
        const orderB = b.sort_order || 0
        try {
            await api('/evaluation-criteria/reorder', {
                method: 'PUT',
                body: {
                    order: sorted.map((c) => {
                        if (c.criterion_id === a.criterion_id) return b.criterion_id
                        if (c.criterion_id === b.criterion_id) return a.criterion_id
                        return c.criterion_id
                    }),
                },
            })
            await loadCriteria()
        } catch (err) {
            toast.error(translateError(err, t))
        }
    }

    // Gap-insertion drag reorder
    function handleCatPointerDown(e, cat, el) {
        if (e.button !== 0) return
        e.preventDefault()
        const rect = el.getBoundingClientRect()
        setDraggingCat(cat)
        setDragY(e.clientY - rect.top)
        setDragTop(rect.top)
        dragOriginRef.current = el
        const initialOrder = Object.keys(groupedCriteria)
        setCatOrder(initialOrder)
        let lastOrder = initialOrder
        let lastTarget = null

        const GAP = 8 // px gap for the insertion slot

        const onMove = (ev) => {
            setDragTop(ev.clientY - (e.clientY - rect.top))
            const container = dragOriginRef.current?.closest('[data-cat-list]')
            if (!container) return
            const kids = [...container.children]
            const pointerY = ev.clientY
            let newTarget = null
            for (let i = 0; i < kids.length; i++) {
                const kid = kids[i]
                if (kid.dataset.catName === cat) continue
                const r = kid.getBoundingClientRect()
                const mid = r.top + r.height / 2
                if (pointerY < mid && pointerY > r.top - 20) {
                    newTarget = kid.dataset.catName
                    break
                }
            }
            if (newTarget && newTarget !== lastTarget) {
                const p = lastOrder.indexOf(cat)
                const t = lastOrder.indexOf(newTarget)
                if (p >= 0 && t >= 0 && p !== t) {
                    const next = [...lastOrder]
                    next.splice(p, 1)
                    next.splice(t, 0, cat)
                    lastOrder = next
                    lastTarget = newTarget
                    setCatOrder(next)
                }
            } else if (!newTarget) {
                lastTarget = null
            }
            // Apply gap + translate to siblings in real time
            kids.forEach((kid) => {
                if (kid.dataset.catName === cat) return
                const catName = kid.dataset.catName
                const idxInOrder = lastOrder.indexOf(catName)
                const draggingIdx = lastOrder.indexOf(cat)
                if (idxInOrder < 0 || draggingIdx < 0) return
                // Shift siblings away from the drag source position
                const originalIdx = Object.keys(groupedCriteria).indexOf(catName)
                const draggingOriginalIdx = Object.keys(groupedCriteria).indexOf(cat)
                const offset = (idxInOrder - originalIdx) * GAP
                kid.style.transition = 'transform 150ms cubic-bezier(0.2, 0, 0, 1)'
                kid.style.transform = `translateY(${offset}px)`
            })
        }

        const onUp = async () => {
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerup', onUp)
            // Reset all transforms with animation
            const container = dragOriginRef.current?.closest('[data-cat-list]')
            if (container) {
                ;[...container.children].forEach((kid) => {
                    kid.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)'
                    kid.style.transform = ''
                })
            }
            setDraggingCat(null)
            setCatOrder(null)
            setDragY(0)
            setDragTop(0)
            const order = lastOrder.flatMap((c) =>
                (groupedCriteria[c] || []).map((cr) => cr.criterion_id)
            )
            try {
                await api('/evaluation-criteria/reorder', {
                    method: 'PUT',
                    body: {order},
                })
                await loadCriteria()
            } catch (err) {
                toast.error(translateError(err, t))
            }
        }

        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
    }

    // ---- manage presentation locations ----

    function openManageLocations() {
        setLocationDraft({location_name: '', remarks: ''})
        setEditingLocation(null)
        setRemovingLocation(null)
        setLocationsError(null)
        loadLocations()
        setManageLocationsOpen(true)
    }

    async function addLocation() {
        const name = locationDraft.location_name.trim()
        if (!name) return
        setLocationBusy(true)
        setLocationsError(null)
        try {
            await api('/locations-of-presentation', {
                method: 'POST',
                body: {
                    location_name: name,
                    remarks: locationDraft.remarks.trim() || null,
                },
            })
            toast.success(t('crud.created'))
            setLocationDraft({location_name: '', remarks: ''})
            await loadLocations()
        } catch (err) {
            setLocationsError(translateError(err, t))
        } finally {
            setLocationBusy(false)
        }
    }

    async function saveLocation(e) {
        e.preventDefault()
        if (!editingLocation?.location_name?.trim()) return
        setLocationBusy(true)
        setLocationsError(null)
        try {
            await api(`/locations-of-presentation/${editingLocation.location_id}`, {
                method: 'PUT',
                body: {
                    location_name: editingLocation.location_name.trim(),
                    remarks: editingLocation.remarks?.trim() || null,
                },
            })
            toast.success(t('crud.updated'))
            setEditingLocation(null)
            await loadLocations()
        } catch (err) {
            setLocationsError(translateError(err, t))
        } finally {
            setLocationBusy(false)
        }
    }

    async function handleRemoveLocation() {
        if (!removingLocation) return
        setLocationRemoveBusy(true)
        try {
            await api(`/locations-of-presentation/${removingLocation.location_id}`, {method: 'DELETE'})
            toast.success(t('crud.deleted'))
        } catch (err) {
            toast.error(translateError(err, t))
        } finally {
            setRemovingLocation(null)
            setLocationRemoveBusy(false)
            await loadLocations()
        }
    }

    // Group criteria by category for manage criteria UI
    const groupedCriteria = (() => {
        const sorted = [...criteria].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        const groups = {}
        sorted.forEach((c) => {
            const cat = c.category || '—'
            if (!groups[cat]) groups[cat] = []
            groups[cat].push(c)
        })
        return groups
    })()

    // Thesis score component: 0-60, combined with category max scores → 100.
    const THESIS_MAX = 60
    const maxTotal = criteria.filter((c) => c.is_active).reduce((sum, c) => sum + (c.maximum_score || 0), 0)
    const templateTotal = maxTotal + THESIS_MAX

    // Table columns
    const verificationLabel = (v) => {
        if (v === 'VERIFIED') return t('fields.verified') || 'VERIFIED'
        if (v === 'NOT_VERIFIED') return t('fields.notVerified') || 'NOT_VERIFIED'
        return '—'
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
            <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <Award className="h-4.5 w-4.5"/>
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
          {row.student_program?.suggested_topic?.topic_name ?? '—'}
        </span>
            ),
        },
        {
            key: 'location',
            header: t('fields.location'),
            className: 'text-center',
            render: (row) => <span
                className="text-sm text-slate-600 dark:text-neutral-400">{row.location?.location_name ?? '—'}</span>,
        },
        {
            key: 'total',
            header: t('fields.totalScore'),
            className: 'text-center',
            render: (row) => {
                const max = row.max_score || templateTotal || 100
                return (
                    <span dir="ltr" className="text-sm font-semibold tabular-nums text-slate-700 dark:text-neutral-200">
            {row.total_score != null ? `${formatNumber(row.total_score)} / ${formatNumber(max)}` : '—'}
          </span>
                )
            },
        },
        {
            key: 'status',
            header: t('fields.status'),
            className: 'text-center',
            render: (row) => <WorkflowStatusBadge status={row.status}/>,
        },
        {
            key: 'chairman_verification',
            header: t('fields.chairmanVerification'),
            className: 'text-center',
            render: (row) => (
                <span
                    className={`badge ${
                        row.chairman_verification === 'VERIFIED'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400'
                    }`}
                >
          {verificationLabel(row.chairman_verification)}
        </span>
            ),
        },
        {
            key: 'actions',
            header: t('crud.actions'),
            className: 'w-24 text-end',
            render: (row) => (
                <div className="flex justify-end gap-1">
                    <Tooltip content={t('forms.print')}>
                        <button
                            onClick={() => printOfficialForm(row)}
                            className="btn-ghost p-2"
                            aria-label={t('forms.print')}
                        >
                            <Printer className="h-4 w-4"/>
                        </button>
                    </Tooltip>
                    {canUpdate && (
                        <Tooltip content={t('crud.edit')}>
                            <button onClick={() => openEdit(row)} className="btn-ghost p-2" aria-label={t('crud.edit')}>
                                <Pencil className="h-4 w-4"/>
                            </button>
                        </Tooltip>
                    )}
                    {canDelete && (
                        <Tooltip content={t('crud.delete')}>
                            <button onClick={() => handleDelete(row)}
                                    className="btn-ghost p-2 text-rose-500 hover:text-rose-700"
                                    aria-label={t('crud.delete')}>
                                <Trash2 className="h-4 w-4"/>
                            </button>
                        </Tooltip>
                    )}
                </div>
            ),
        },
    ]

    // Live total for evaluation form (criteria scores + thesis scores, capped at 100)
    const criteriaLiveTotal = Object.values(scores).reduce((sum, v) => {
        const n = Number(v)
        return sum + (Number.isFinite(n) ? n : 0)
    }, 0)
    const thesisLiveTotal = thesisScores.reduce((sum, v) => {
        if (v === '' || v == null) return sum
        const n = Number(v)
        return sum + (Number.isFinite(n) ? n : 0)
    }, 0)
    const rawTotal = criteriaLiveTotal + thesisLiveTotal
    const liveTotal = Math.min(rawTotal, 100)
    const hasAnyScore =
        Object.values(scores).some((v) => v !== '' && v != null) ||
        thesisScores.some((v) => v !== '' && v != null)
    const totalFromDetail = hasAnyScore
        ? liveTotal
        : (detail?.total_score ?? editing?.total_score ?? null)
    const evalMaxScore = detail?.max_score || editing?.max_score || templateTotal || 100
    const livePercentage = evalMaxScore > 0 ? Math.min((liveTotal / evalMaxScore) * 100, 100) : 0
    const grade = getGrade(livePercentage)
    const exceedsHundred = rawTotal > 100

    return (
        <div>
            <PageHeader
                title={t('pages.defenseEvaluations.title')}
                subtitle={t('pages.defenseEvaluations.subtitle')}
                actions={
                    <>
                        <div className="relative">
                            <Search
                                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/>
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
                                    {value: '', label: t('fields.status')},
                                    {value: 'pending', label: t('fields.statusPending')},
                                    {value: 'completed', label: t('fields.statusApproved')},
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
                        {canManageCriteria && (
                            <button onClick={openManage} className="btn-primary">
                                <ListChecks className="h-4 w-4"/>
                                {t('pages.defenseEvaluations.manageCriteria')}
                            </button>
                        )}
                        {canManageCriteria && (
                            <button onClick={openManageLocations} className="btn-primary">
                                <MapPin className="h-4 w-4"/>
                                {t('pages.defenseEvaluations.manageLocations')}
                            </button>
                        )}
                        {canCreate && (
                            <button onClick={openCreate} className="btn-primary">
                                <Plus className="h-4 w-4"/>
                                {t('pages.defenseEvaluations.add')}
                            </button>
                        )}
                    </>
                }
            />

            <DataTable
        tableId="defense-evaluations"
                columns={columns}
                rows={crud.rows}
                meta={crud.meta}
                loading={crud.loading}
                refreshing={crud.refreshing}
                error={crud.error}
                onRetry={crud.reload}
                onPage={crud.goToPage}
            />

            {/* ============ EVALUATION FORM MODAL ============ */}
            <Modal
                open={modalOpen}
                onClose={requestClose}
                title={editing ? t('pages.defenseEvaluations.edit') : t('pages.defenseEvaluations.add')}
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
                    <FormError message={formError}/>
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
                                    setForm((f) => ({...f, student_program_id: v}))
                                    setFieldErrors((fe) => ({...fe, student_program_id: undefined}))
                                }}
                                placeholder={t('fields.selectStudentProgram')}
                                searchPlaceholder={t('crud.search')}
                                emptyMessage={t('crud.noResults')}
                                aria-label={t('fields.studentProgram')}
                                invalid={Boolean(fieldErrors.student_program_id)}
                                disabled={Boolean(editing)}
                            />
                        </Field>
                        <Field label={t('fields.location')}>
                            <Combobox
                                options={[
                                    {value: '', label: t('fields.selectLocation')},
                                    ...locations.map((l) => ({
                                        value: String(l.location_id),
                                        label: l.location_name,
                                    })),
                                ]}
                                value={form.location_id}
                                onChange={(v) => setForm((f) => ({...f, location_id: v}))}
                                placeholder={t('fields.selectLocation')}
                                searchPlaceholder={t('crud.search')}
                                emptyMessage={t('crud.noResults')}
                                aria-label={t('fields.location')}
                            />
                        </Field>
                        <Field label={t('fields.defenseDate')}>
                            <DateField
                                value={form.defense_date}
                                onChange={(v) => setForm((f) => ({...f, defense_date: v}))}
                            />
                        </Field>
                        <Field label={t('fields.chairmanVerification')}>
                            <Combobox
                                options={[
                                    {value: '', label: t('fields.selectOption')},
                                    {value: 'VERIFIED', label: t('fields.verified') || 'VERIFIED'},
                                    {value: 'NOT_VERIFIED', label: t('fields.notVerified') || 'NOT_VERIFIED'},
                                ]}
                                value={form.chairman_verification}
                                onChange={(v) => setForm((f) => ({...f, chairman_verification: v}))}
                                placeholder={t('fields.selectOption')}
                                searchPlaceholder={t('crud.search')}
                                emptyMessage={t('crud.noResults')}
                                aria-label={t('fields.chairmanVerification')}
                                searchable={false}
                            />
                        </Field>
                    </div>

                    <Field label={t('fields.suggestedTopic')}>
                        <input className="input" value={selectedTopic} disabled aria-readonly/>
                    </Field>

                    {!editing && (
                        <p className="rounded-[11px] bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
                            {t('pages.defenseEvaluations.verifyFirst')}
                        </p>
                    )}

                    {editing && (
                        <>
                            {/* ============ EVALUATION TABLE (matching form.html) ============ */}
                            <div
                                className="rounded-2xl border border-slate-200 dark:border-neutral-700 overflow-hidden">
                                {/* Header */}
                                <div className="bg-gray-800 text-white px-4 py-3 flex items-center gap-2">
                                    <Award className="h-4 w-4 text-brand-400"/>
                                    <span
                                        className="text-sm font-semibold">{t('pages.defenseEvaluations.manageCriteria')}</span>
                                </div>

                                {/* Table */}
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                        <tr className="bg-indigo-50 dark:bg-neutral-800/50 text-slate-600 dark:text-neutral-400">
                                            <th className="px-4 py-2.5 text-center text-xs font-semibold w-8">#</th>
                                            <th className="px-4 py-2.5 text-start text-xs font-semibold">{t('fields.category')}</th>
                                            <th className="px-4 py-2.5 text-start text-xs font-semibold">{t('pages.defenseEvaluations.criterionText')}</th>
                                            <th className="px-4 py-2.5 text-center text-xs font-semibold w-24">{t('fields.maximumScore')}</th>
                                            <th className="px-4 py-2.5 text-center text-xs font-semibold w-28">{t('fields.score')}</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-neutral-700">
                                        {criteria.filter((c) => c.is_active).length === 0 && (
                                            <tr>
                                                <td colSpan={5}
                                                    className="px-4 py-8 text-center text-sm text-slate-400">
                                                    {t('crud.noResults')}
                                                </td>
                                            </tr>
                                        )}
                                        {criteria
                                            .filter((c) => c.is_active)
                                            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
                                            .map((c, i) => {
                                                const scoreVal = scores[c.criterion_id] ?? ''
                                                const numScore = Number(scoreVal)
                                                const maxSc = c.maximum_score || 10
                                                const overMax = scoreVal !== '' && numScore > maxSc
                                                return (
                                                    <tr key={c.criterion_id}
                                                        className="hover:bg-slate-50/70 dark:hover:bg-neutral-800/40 transition-colors">
                                                        <td className="px-4 py-2.5 text-center text-slate-400 text-xs">{i + 1}</td>
                                                        <td className="px-4 py-2.5 text-start text-sm text-slate-700 dark:text-neutral-200">
                                                            {c.category || '—'}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-start font-medium text-slate-700 dark:text-neutral-200">
                                                            {c.criterion_name}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-slate-600 dark:text-neutral-300">
                                                            {maxSc}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-center">
                                                            <input
                                                                dir="ltr"
                                                                lang="en"
                                                                inputMode="decimal"
                                                                className={`w-20 px-2 py-1.5 border-2 rounded-[11px] text-center text-sm tabular-nums transition-colors
                                    focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200
                                    dark:bg-neutral-800 dark:text-white dark:border-neutral-600
                                    ${overMax ? 'border-red-400 bg-red-50 dark:bg-red-950/30' : 'border-slate-200 dark:border-neutral-600'}`}
                                                                value={scoreVal}
                                                                onChange={(e) => setScores((s) => ({
                                                                    ...s,
                                                                    [c.criterion_id]: toWesternDigits(e.target.value)
                                                                }))}
                                                                aria-label={t('fields.score')}
                                                            />
                                                        </td>
                                                    </tr>
                                                )
                                            })}

                                        {/* ============ CATEGORY TOTAL ============ */}
                                        <tr className="bg-blue-50/50 dark:bg-blue-950/20">
                                            <td colSpan={3}
                                                className="px-4 py-2.5 text-start text-sm font-bold text-blue-700 dark:text-blue-300">
                                                {t('pages.defenseEvaluations.criteriaTotal')}
                                            </td>
                                            <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                                                {maxTotal} / 40
                                            </td>
                                            <td dir="ltr"
                                                className="px-4 py-2.5 text-center text-base font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                                                {formatNumber(criteriaLiveTotal)}
                                            </td>
                                        </tr>

                                        {/* ============ THESIS SCORE (0–60) ============ */}
                                        <tr className="border-t-2 border-brand-500 bg-brand-50/50 dark:bg-neutral-800/40">
                                            <td colSpan={5}
                                                className="px-4 py-2.5 text-center text-sm font-bold text-slate-700 dark:text-neutral-200">
                                                {t('pages.defenseEvaluations.thesisScore')}
                                            </td>
                                        </tr>
                                        {thesisScores.map((val, i) => {
                                            const num = Number(val)
                                            const outOfRange = val !== '' && (!Number.isFinite(num) || num < 0 || num > 60)
                                            const isDuplicate = val !== '' && thesisScores.filter((v) => v === val).length > 1
                                            const invalid = outOfRange || isDuplicate
                                            return (
                                                <tr key={`thesis-${i}`}
                                                    className="hover:bg-slate-50/70 dark:hover:bg-neutral-800/40 transition-colors">
                                                    <td dir="ltr"
                                                        className="px-4 py-2.5 text-center text-slate-400 text-xs tabular-nums">{i + 1}</td>
                                                    <td colSpan={2}
                                                        className="px-4 py-2.5 text-start text-sm font-medium text-slate-700 dark:text-neutral-200">
                                                        {t('pages.defenseEvaluations.thesisScore')}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-slate-600 dark:text-neutral-300">
                                                        60
                                                    </td>
                                                    <td className="px-4 py-2.5 text-center">
                                                        <div className="flex items-center justify-center gap-1">
                                                            <input
                                                                dir="ltr"
                                                                lang="en"
                                                                inputMode="decimal"
                                                                className={`w-20 px-2 py-1.5 border-2 rounded-[11px] text-center text-sm tabular-nums transition-colors
                                      focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200
                                      dark:bg-neutral-800 dark:text-white dark:border-neutral-600
                                      ${invalid ? 'border-red-400 bg-red-50 dark:bg-red-950/30' : 'border-slate-200 dark:border-neutral-600'}`}
                                                                value={val}
                                                                onChange={(e) => setThesisScores((arr) => arr.map((v, j) => (j === i ? toWesternDigits(e.target.value) : v)))}
                                                                aria-label={t('pages.defenseEvaluations.thesisScore')}
                                                            />

                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}

                                        </tbody>
                                        <tfoot>
                                        <tr className="bg-slate-50 dark:bg-neutral-800/50 font-bold border-t-2 border-brand-500">
                                            <td colSpan={3}
                                                className="px-4 py-3 text-start text-slate-700 dark:text-neutral-200">                           {t('pages.defenseEvaluations.grandTotal')}
                                            </td>
                                            <td className="px-4 py-3 text-center tabular-nums text-slate-600 dark:text-neutral-300">
                                                {evalMaxScore}
                                            </td>
                                            <td dir="ltr"
                                                className="px-4 py-3 text-center text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                                                {formatNumber(totalFromDetail ?? 0)}
                                            </td>
                                        </tr>
                                        {exceedsHundred && (
                                            <tr>
                                                <td colSpan={5}
                                                    className="px-4 py-2 text-center text-xs font-semibold text-red-600 dark:text-red-400">
                                                    {t('pages.defenseEvaluations.totalExceedsHundred')}
                                                </td>
                                            </tr>
                                        )}
                                        </tfoot>
                                    </table>
                                </div>

                                {/* Performance level badges */}
                                <div
                                    className="bg-slate-50 dark:bg-neutral-800/30 px-4 py-3 border-t border-slate-200 dark:border-neutral-700">
                                    <div className="flex flex-wrap gap-2">
                                        {/* In RTL the DOM-first badge lands rightmost, so reverse the scale to read bad → excellent right-to-left. */}
                                        {(dir === 'rtl' ? [...GRADE_LEVELS].reverse() : GRADE_LEVELS).map((lvl) => {
                                            const isActive = grade.key === lvl.key
                                            return (
                                                <span
                                                    key={lvl.key}
                                                    dir="rtl"
                                                    className={`inline-flex items-center px-3 py-1 rounded-[11px] text-xs font-bold transition-all
                            ${isActive ? 'bg-slate-900 text-white shadow-md dark:bg-white dark:text-slate-900' : 'bg-slate-200 text-slate-500 dark:bg-neutral-700 dark:text-neutral-400'}`}
                                                >
                          {lvl.label}
                        </span>
                                            )
                                        })}
                                    </div>
                                    {/* Progress bar */}
                                    <div className="mt-3">
                                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                                            <span>پیشرفت</span>
                                            <span
                                                className="tabular-nums">{formatNumber(Math.min(livePercentage, 100))}%</span>
                                        </div>
                                        <div
                                            className="h-2 bg-slate-200 rounded-full overflow-hidden dark:bg-neutral-700">
                                            <div
                                                className="h-full rounded-full transition-all duration-500"
                                                style={{
                                                    width: `${Math.min(livePercentage, 100)}%`,
                                                    background: 'linear-gradient(90deg, #ef4444, #f59e0b, #22c55e)',
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>

                            </div>

                            {/* Referees */}
                            {(detail?.referees ?? []).length > 0 && (
                                <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                                    <div
                                        className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                                        <UserCheck className="h-4 w-4 text-brand-600 dark:text-brand-400"/>
                                        {t('fields.referees')}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {(detail?.referees ?? []).map((r) => (
                                            <span
                                                key={r.defense_evaluation_referee_id ?? r.defense_referee_id}
                                                className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                                            >
                        {formatSupervisorName(r.referee?.supervisor_teacher) || r.referee?.name || '—'}
                      </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Status */}
                            {canApprove &&
                                (editing.status === 'completed' ? (
                                    <button
                                        type="button"
                                        onClick={() => setDefenseStatus('pending')}
                                        disabled={saving}
                                        className="flex w-full items-center justify-center gap-2 rounded-[11px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                    >
                                        <RotateCcw className="h-4 w-4"/>
                                        {saving ? t('crud.saving') : t('pages.defenseEvaluations.markAsPending')}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={completeDefense}
                                        disabled={saving}
                                        className="flex w-full items-center justify-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                                    >
                                        <CheckCircle2 className="h-4 w-4"/>
                                        {saving ? t('fields.completing') : t('fields.complete')}
                                    </button>
                                ))}
                        </>
                    )}
                </form>
            </Modal>

            {/* ============ MANAGE CRITERIA MODAL ============ */}
            <Modal
                open={manageOpen}
                onClose={() => setManageOpen(false)}
                title={t('pages.defenseEvaluations.manageCriteria')}
                wide
            >
                <div className="space-y-5">
                    <FormError message={manageError}/>

                    {/* Add criterion form */}
                    <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                        <div
                            className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                            <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-400"/>
                            {t('pages.defenseEvaluations.addCriterion')}
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault()
                                addCriterion()
                            }}
                            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
                        >
                            <input
                                className="input text-sm"
                                placeholder={t('fields.category')}
                                value={criterionDraft.category}
                                onChange={(e) => setCriterionDraft((d) => ({...d, category: e.target.value}))}
                                aria-label={t('fields.category')}
                            />
                            <input
                                className="input text-sm"
                                placeholder={t('pages.defenseEvaluations.criterionText')}
                                value={criterionDraft.criterion_name}
                                onChange={(e) => setCriterionDraft((d) => ({...d, criterion_name: e.target.value}))}
                                aria-label={t('pages.defenseEvaluations.criterionText')}
                            />
                            <input
                                className="input text-sm text-center tabular-nums"
                                dir="ltr"
                                inputMode="decimal"
                                placeholder={t('fields.maximumScore')}
                                value={criterionDraft.maximum_score}
                                onChange={(e) => setCriterionDraft((d) => ({
                                    ...d,
                                    maximum_score: toWesternDigits(e.target.value)
                                }))}
                                aria-label={t('fields.maximumScore')}
                            />
                            <button type="submit" disabled={criterionBusy || !criterionDraft.criterion_name.trim()}
                                    className="btn-primary py-2 text-sm">
                                <Plus className="h-4 w-4"/>
                                {t('pages.defenseEvaluations.addCriterion')}
                            </button>
                        </form>
                    </div>

                    {/* Max total summary (categories only) */}
                    <div dir="ltr"
                         className="flex items-center justify-between rounded-[11px] bg-slate-50 px-4 py-2.5 dark:bg-neutral-800/60">
            <span className="text-sm text-slate-600 dark:text-neutral-400">
              {t('fields.totalScore')} ({t('fields.category')}):
            </span>
                        <span
                            className={`text-lg font-bold tabular-nums ${maxTotal <= 40 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {formatNumber(maxTotal)} / 40
            </span>
                    </div>

                    {/* Thesis score component */}
                    <div
                        className="rounded-2xl border border-brand-200 bg-brand-50/50 px-4 py-3 dark:border-brand-900/60 dark:bg-brand-950/30">
                        <div className="flex items-center gap-2">
                            <Award className="h-4 w-4 text-brand-600 dark:text-brand-400"/>
                            <span className="text-sm font-semibold text-slate-700 dark:text-neutral-200">
                {t('pages.defenseEvaluations.thesisScore')}
              </span>
                            <span className="text-xs text-slate-600 dark:text-neutral-300">
                {t('pages.defenseEvaluations.thesisScoreHint')}
              </span>
                        </div>
                    </div>

                    {/* Criteria list - grouped by category like form.html */}
                    {Object.keys(groupedCriteria).length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-neutral-500">{t('crud.noResults')}</p>
                    ) : (
                        <div className="space-y-3" data-cat-list>
                            {(catOrder || Object.keys(groupedCriteria)).map((cat) => {
                                const items = groupedCriteria[cat]
                                if (!items) return null
                                const catTotal = items.filter((c) => c.is_active).reduce((sum, c) => sum + (c.maximum_score || 0), 0)
                                const isExpanded = expandedCategories.has(cat)
                                const isDragging = draggingCat === cat
                                return (
                                    <div key={cat} data-cat-name={cat}
                                         className={`rounded-2xl border overflow-hidden transition-all duration-200 ${isDragging ? 'border-brand-400 shadow-lg shadow-brand-500/10 opacity-60 scale-[0.98]' : 'border-slate-200 dark:border-neutral-700'}`}>
                                        {/* Category header */}
                                        <div
                                            onPointerDown={(e) => handleCatPointerDown(e, cat, e.currentTarget)}
                                            className="w-full flex items-center gap-2 px-4 py-3 bg-slate-50 hover:bg-slate-100 dark:bg-neutral-800/60 dark:hover:bg-neutral-800 transition-colors text-start cursor-grab active:cursor-grabbing select-none"
                                        >
                                            <GripVertical
                                                className="h-4 w-4 text-slate-300 dark:text-neutral-600 shrink-0"/>
                                            {editingCategory === cat ? (
                                                <form onSubmit={saveCategoryName}
                                                      className="flex items-center gap-1.5 flex-1 min-w-0">
                                                    <input
                                                        className="input py-1 text-sm min-w-0"
                                                        value={categoryDraft}
                                                        onChange={(e) => setCategoryDraft(e.target.value)}
                                                        onClick={(e) => e.stopPropagation()}
                                                        onPointerDown={(e) => e.stopPropagation()}
                                                        autoFocus
                                                        aria-label={t('fields.category')}
                                                    />
                                                    <Tooltip content={t('crud.save')}>
                                                        <button type="submit"
                                                                disabled={criterionBusy || !categoryDraft.trim()}
                                                                className="btn-primary px-2.5 py-1 text-xs"
                                                                aria-label={t('crud.save')}>
                                                            <Check className="h-3.5 w-3.5"/>
                                                        </button>
                                                    </Tooltip>
                                                    <Tooltip content={t('crud.cancel')}>
                                                        <button type="button" onClick={() => setEditingCategory(null)}
                                                                className="btn-ghost px-2 py-1 text-xs"
                                                                aria-label={t('crud.cancel')}>
                                                            <X className="h-3.5 w-3.5"/>
                                                        </button>
                                                    </Tooltip>
                                                </form>
                                            ) : (
                                                <button type="button" onClick={() => toggleCategory(cat)}
                                                        className="flex items-center gap-2 flex-1 text-start">
                                                    {isExpanded ?
                                                        <ChevronUp className="h-4 w-4 text-slate-400 shrink-0"/> :
                                                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0"/>}
                                                    <span
                                                        className="text-sm font-bold text-slate-800 dark:text-white">{cat}</span>
                                                </button>
                                            )}
                                            {canManageCriteria && cat !== '—' && editingCategory !== cat && (
                                                <Tooltip content={t('crud.edit')}>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            setCategoryDraft(cat)
                                                            setEditingCategory(cat)
                                                        }}
                                                        className="btn-ghost p-1.5"
                                                        aria-label={t('crud.edit')}
                                                    >
                                                        <Pencil className="h-3.5 w-3.5"/>
                                                    </button>
                                                </Tooltip>
                                            )}
                                            <span
                                                className="text-xs font-semibold text-slate-600 dark:text-neutral-400 tabular-nums">
                        {formatNumber(catTotal)} {t('fields.maximumScore')}
                      </span>
                                        </div>

                                        {/* Criteria rows */}
                                        {isExpanded && (
                                            <div className="divide-y divide-slate-100 dark:divide-neutral-700">
                                                {/* Table header */}
                                                <div
                                                    className="grid grid-cols-11 gap-x-4 px-4 py-2 bg-slate-50/50 dark:bg-neutral-800/30 text-xs font-semibold text-slate-600 dark:text-neutral-400">
                                                    <div className="col-span-1"></div>
                                                    <div
                                                        className="col-span-5 ps-1">{t('pages.defenseEvaluations.criterionText')}</div>
                                                    <div
                                                        className="col-span-2 text-center">{t('fields.maximumScore')}</div>
                                                    <div className="col-span-3 text-end">{t('crud.actions')}</div>
                                                </div>

                                                {items.map((c, idx) => {
                                                    const isEditing = editingCriterion?.criterion_id === c.criterion_id
                                                    return (
                                                        <div key={c.criterion_id}
                                                             className="px-4 py-2.5 hover:bg-slate-50/70 dark:hover:bg-neutral-800/40 transition-colors">
                                                            {isEditing ? (
                                                                <form onSubmit={saveCriterion}
                                                                      className="grid grid-cols-11 items-center gap-x-4 gap-y-1.5 px-1 py-1">
                                                                    <div className="col-span-1"></div>
                                                                    <input
                                                                        className="col-span-5 input py-1.5 text-sm"
                                                                        value={editingCriterion.criterion_name}
                                                                        onChange={(e) => setEditingCriterion((v) => ({
                                                                            ...v,
                                                                            criterion_name: e.target.value
                                                                        }))}
                                                                        autoFocus
                                                                    />
                                                                    <input
                                                                        className="col-span-2 input py-1.5 text-sm text-center tabular-nums"
                                                                        dir="ltr"
                                                                        inputMode="decimal"
                                                                        value={editingCriterion.maximum_score}
                                                                        onChange={(e) => setEditingCriterion((v) => ({
                                                                            ...v,
                                                                            maximum_score: toWesternDigits(e.target.value)
                                                                        }))}
                                                                    />
                                                                    <div
                                                                        className="col-span-3 flex items-center justify-end gap-1">
                                                                        <button type="submit" disabled={criterionBusy}
                                                                                className="btn-primary py-1.5 text-xs">
                                                                            <Check className="h-3.5 w-3.5"/>
                                                                            {t('crud.save')}
                                                                        </button>
                                                                        <button type="button"
                                                                                onClick={() => setEditingCriterion(null)}
                                                                                className="btn-ghost py-1.5 text-xs">
                                                                            {t('crud.cancel')}
                                                                        </button>
                                                                    </div>
                                                                </form>
                                                            ) : (
                                                                <div
                                                                    className="grid grid-cols-11 items-center gap-x-4 gap-y-1.5 px-1 py-1">
                                                                    <div
                                                                        className="col-span-1 flex flex-col items-center gap-0.5">
                                                                        <button
                                                                            onClick={() => moveCriterion(c.criterion_id, 'up')}
                                                                            disabled={idx === 0}
                                                                            className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600 disabled:opacity-25 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-brand-600 dark:hover:bg-brand-950/50"
                                                                            title="↑"
                                                                        >
                                                                            <ChevronUp className="h-3 w-3"/>
                                                                        </button>
                                                                        <button
                                                                            onClick={() => moveCriterion(c.criterion_id, 'down')}
                                                                            disabled={idx === items.length - 1}
                                                                            className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600 disabled:opacity-25 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-brand-600 dark:hover:bg-brand-950/50"
                                                                            title="↓"
                                                                        >
                                                                            <ChevronDown className="h-3 w-3"/>
                                                                        </button>
                                                                    </div>
                                                                    <div className="col-span-5 ps-1">
                                                                        <p className="text-sm font-medium text-slate-700 dark:text-neutral-200">
                                                                            {c.criterion_name}
                                                                        </p>
                                                                    </div>
                                                                    <div
                                                                        className="col-span-2 text-center text-sm font-semibold tabular-nums text-slate-600 dark:text-neutral-300">
                                                                        {c.maximum_score}
                                                                    </div>
                                                                    <div
                                                                        className="col-span-3 flex items-center justify-end gap-1">
                                                                        <Tooltip content={t('crud.edit')}>
                                                                            <button
                                                                                onClick={() => setEditingCriterion({...c})}
                                                                                className="btn-ghost p-1.5"
                                                                                aria-label={t('crud.edit')}
                                                                            >
                                                                                <Pencil className="h-3.5 w-3.5"/>
                                                                            </button>
                                                                        </Tooltip>
                                                                        <Tooltip content={t('crud.delete')}>
                                                                            <button
                                                                                onClick={() => setRemovingCriterion(c)}
                                                                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-[11px] transition dark:hover:bg-rose-950/40"
                                                                                aria-label={t('crud.delete')}
                                                                            >
                                                                                <Trash2 className="h-3.5 w-3.5"/>
                                                                            </button>
                                                                        </Tooltip>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        )}                    </div>
                                )
                            })}
                            {/* Category total summary */}
                            {Object.keys(groupedCriteria).length > 0 && (
                                <div
                                    className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-neutral-700 dark:bg-neutral-800/60">
                                    <div dir="ltr" className="flex items-center justify-between">
                    <span className="text-lg font-bold tabular-nums text-blue-600 dark:text-blue-400">
                      {formatNumber(maxTotal)} / 40
                    </span>
                                        <span className="text-sm font-bold text-slate-700 dark:text-neutral-200">
                      {t('pages.defenseEvaluations.criteriaTotalAll')}
                    </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                </div>
            </Modal>

            {/* ============ MANAGE LOCATIONS MODAL ============ */}
            <Modal
                open={manageLocationsOpen}
                onClose={() => setManageLocationsOpen(false)}
                title={t('pages.defenseEvaluations.manageLocations')}
                wide
            >
                <div className="space-y-5">
                    <FormError message={locationsError}/>

                    {/* Add location form */}
                    <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                        <div
                            className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                            <MapPin className="h-4 w-4 text-brand-600 dark:text-brand-400"/>
                            {t('pages.defenseEvaluations.addLocation')}
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault()
                                addLocation()
                            }}
                            className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                        >
                            <input
                                className="input text-sm"
                                placeholder={t('fields.locationName')}
                                value={locationDraft.location_name}
                                onChange={(e) => setLocationDraft((d) => ({...d, location_name: e.target.value}))}
                                aria-label={t('fields.locationName')}
                            />
                            <input
                                className="input text-sm"
                                placeholder={t('fields.remarks')}
                                value={locationDraft.remarks}
                                onChange={(e) => setLocationDraft((d) => ({...d, remarks: e.target.value}))}
                                aria-label={t('fields.remarks')}
                            />
                            <button type="submit" disabled={locationBusy || !locationDraft.location_name.trim()}
                                    className="btn-primary py-2 text-sm">
                                <Plus className="h-4 w-4"/>
                                {t('pages.defenseEvaluations.addLocation')}
                            </button>
                        </form>
                    </div>

                    {/* Locations list */}
                    <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-neutral-700">
                        {locations.length === 0 ? (
                            <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-neutral-500">{t('crud.noResults')}</p>
                        ) : (
                            <table className="w-full text-sm">
                                <thead>
                                <tr className="bg-slate-50 text-xs text-slate-600 dark:bg-neutral-800/60 dark:text-neutral-300">
                                    <th className="px-4 py-2.5 text-start font-semibold">{t('fields.locationName')}</th>
                                    <th className="px-4 py-2.5 text-start font-semibold">{t('fields.remarks')}</th>
                                    <th className="px-4 py-2.5"/>
                                </tr>
                                </thead>
                                <tbody>
                                {locations.map((loc) => {
                                    if (editingLocation?.location_id === loc.location_id) {
                                        return (
                                            <tr key={loc.location_id}
                                                className="border-t border-slate-100 dark:border-neutral-800">
                                                <td colSpan={3} className="px-4 py-2.5">
                                                    <form onSubmit={saveLocation}
                                                          className="grid grid-cols-1 items-center gap-2 sm:grid-cols-3">
                                                        <input
                                                            className="input py-1.5 text-sm"
                                                            value={editingLocation.location_name}
                                                            onChange={(e) => setEditingLocation((v) => ({
                                                                ...v,
                                                                location_name: e.target.value
                                                            }))}
                                                            aria-label={t('fields.locationName')}
                                                        />
                                                        <input
                                                            className="input py-1.5 text-sm"
                                                            value={editingLocation.remarks ?? ''}
                                                            onChange={(e) => setEditingLocation((prev) => ({
                                                                ...prev,
                                                                remarks: e.target.value
                                                            }))}
                                                            aria-label={t('fields.remarks')}
                                                        />
                                                        <div className="flex gap-2">
                                                            <button type="submit"
                                                                    disabled={locationBusy || !editingLocation.location_name.trim()}
                                                                    className="btn-primary py-1.5 text-xs">
                                                                {t('crud.save')}
                                                            </button>
                                                            <button type="button"
                                                                    onClick={() => setEditingLocation(null)}
                                                                    className="btn-ghost py-1.5 text-xs">
                                                                {t('crud.cancel')}
                                                            </button>
                                                        </div>
                                                    </form>
                                                </td>
                                            </tr>
                                        )
                                    }
                                    return (
                                        <tr key={loc.location_id}
                                            className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-neutral-800 dark:hover:bg-neutral-800/40">
                                            <td className="px-4 py-2.5 text-slate-700 dark:text-neutral-200">{loc.location_name}</td>
                                            <td className="px-4 py-2.5 text-slate-600 dark:text-neutral-400">
                                                {loc.remarks ?? '—'}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <div className="flex justify-end gap-1">
                                                    <Tooltip content={t('crud.edit')}>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingLocation({
                                                                ...loc,
                                                                remarks: loc.remarks ?? ''
                                                            })}
                                                            className="btn-ghost p-2"
                                                            aria-label={t('crud.edit')}
                                                        >
                                                            <Pencil className="h-4 w-4"/>
                                                        </button>
                                                    </Tooltip>
                                                    <Tooltip content={t('crud.delete')}>
                                                        <button
                                                            type="button"
                                                            onClick={() => setRemovingLocation(loc)}
                                                            className="btn-ghost p-2 text-rose-500"
                                                            aria-label={t('crud.delete')}
                                                        >
                                                            <Trash2 className="h-4 w-4"/>
                                                        </button>
                                                    </Tooltip>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            </Modal>

            <ConfirmDialog
                open={Boolean(removingLocation)}
                onClose={() => setRemovingLocation(null)}
                onConfirm={handleRemoveLocation}
                busy={locationRemoveBusy}
            />

            <ConfirmDialog
                open={Boolean(removingCriterion)}
                onClose={() => setRemovingCriterion(null)}
                onConfirm={handleRemoveCriterion}
                busy={removeBusy}
            />

            {dirtyCloseDialog}
        </div>
    )
}
