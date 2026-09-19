import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, ChevronDown, ChevronUp, GripVertical, Pencil, Plus, Printer, Search, Trash2, UserRound, X } from 'lucide-react'
import { api, apiUpload } from '../api/client'
import { openPrintWindow } from '../utils/officialForms'
import { buildStudentInfoFormHtml } from '../utils/studentFormPrint'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import { bulkDelete } from '../utils/bulkActions'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import DateField from '../components/DateField'
import YearField from '../components/YearField'
import Tooltip from '../components/Tooltip'
import { Field, FormError, PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { parseGregorian, toCalendarParts, fromCalendarParts, gregorianToIso } from '../utils/calendars'
import { AFGHANISTAN_PROVINCES_DARI, AFGHANISTAN_PROVINCES_ENGLISH } from '../utils/provinces'
import { translateError } from '../utils/translateError'
import { isPhoneNumberLike, toWesternDigits } from '../utils/validation'

const EMPTY = {
  // Personal
  name: '', father_name: '', grandfather_name: '', last_name: '',
  name_dari: '', name_english: '', email: '', contact_information: '',
  last_name_english: '', father_name_english: '', grandfather_name_english: '',
  photo: null, photo_path: '',
  gender: '',
  // Birth
  date_of_birth: '', birthplace: '', birthplace_dari: '', birthplace_english: '',
  province_dari: '', province_english: '',
  // Address
  permanent_province: '', permanent_district: '', permanent_village: '',
  current_province: '', current_district: '', current_village: '',
  // Tazkira
  tazkira_number: '', tazkira_volume: '', tazkira_page: '',
  tazkira_registration_number: '', tazkira_electronic: '',
  // Education
  bachelor_institution: '', bachelor_field: '', bachelor_graduation_year: '',
  admission_year: '', concours_score: '',
  master_institution: '', master_field: '', master_graduation_year: '',
  master_admission_year: '',
  // Employment
  job_title: '', workplace: '', ministry: '', office_location: '',
  // Emergency
  emergency_contact_name: '', emergency_contact_relationship: '',
  emergency_contact_phone: '', emergency_contact_address: '',
}

// Which form fields belong to which section — drives the pinned section index
// (per-section fill counts) and lets a chip click open + scroll to a section.
const SECTION_IDS = ['personal', 'personalEn', 'birth', 'address', 'tazkira', 'education', 'employment', 'emergency']
const SECTION_FIELDS = {
  personal: ['name', 'last_name', 'father_name', 'grandfather_name', 'gender'],
  personalEn: ['name_english', 'last_name_english', 'father_name_english', 'grandfather_name_english', 'email', 'contact_information'],
  birth: ['date_of_birth', 'birthplace_dari', 'birthplace_english', 'province_dari', 'province_english'],
  address: ['permanent_province', 'permanent_district', 'permanent_village', 'current_province', 'current_district', 'current_village'],
  tazkira: ['tazkira_number', 'tazkira_volume', 'tazkira_page', 'tazkira_registration_number', 'tazkira_electronic'],
  education: ['bachelor_institution', 'bachelor_field', 'bachelor_graduation_year', 'admission_year', 'concours_score', 'master_institution', 'master_field', 'master_graduation_year', 'master_admission_year'],
  employment: ['job_title', 'workplace', 'ministry'],
  emergency: ['emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relationship', 'emergency_contact_address'],
}
const isFilled = (v) => v !== '' && v !== null && v !== undefined

/**
 * Pinned index of the form's sections: one chip per section with its fill
 * count, the section currently in view highlighted, and an overall progress
 * line. Clicking a chip opens that section and scrolls it into view. Sticks
 * to the top of the modal body while the long form scrolls underneath.
 */
function SectionIndex({ sections, titles, counts, activeId, onJump, t, formatNumber }) {
  const filled = Object.values(counts).reduce((s, c) => s + c.filled, 0)
  const total = Object.values(counts).reduce((s, c) => s + c.total, 0)
  const pct = total ? Math.round((filled / total) * 100) : 0
  return (
    <nav
      aria-label={t('pages.students.sectionsNav')}
      // Sticky offsets are measured from the scrollport edge (over the body's
      // padding), so top-0 is flush; -mt-5/-mx-5 pull it flush initially too.
      className="sticky top-0 z-10 -mx-5 -mt-5 mb-1 border-b border-slate-200/80 bg-[var(--surface-popover)] px-5 pb-2.5 pt-3 dark:border-neutral-700/80"
    >
      <div className="flex flex-wrap gap-1.5">
        {sections.map((id) => {
          const c = counts[id]
          const active = id === activeId
          const complete = c.total > 0 && c.filled === c.total
          return (
            <button
              key={id}
              type="button"
              onClick={() => onJump(id)}
              aria-current={active ? 'step' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                active
                  ? 'border-brand-500 bg-brand-600 text-white dark:border-brand-400 dark:bg-brand-500'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300 dark:hover:border-brand-500 dark:hover:text-white'
              }`}
            >
              <span
                aria-hidden
                className={`h-1.5 w-1.5 rounded-full ${
                  active ? 'bg-white/90' : complete ? 'bg-emerald-500' : c.filled > 0 ? 'bg-amber-400' : 'bg-slate-300 dark:bg-neutral-600'
                }`}
              />
              {titles[id]}
              <span className={`tabular-nums ${active ? 'text-white/80' : 'text-slate-400 dark:text-neutral-500'}`}>
                {formatNumber(c.filled)}/{formatNumber(c.total)}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-neutral-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="h-full rounded-full bg-brand-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-slate-500 dark:text-neutral-500">
          {t('pages.students.sectionsProgress').replace('{filled}', formatNumber(filled)).replace('{total}', formatNumber(total))}
        </span>
      </div>
    </nav>
  )
}

/** Collapsible section wrapper with drag handle */
function Section({ id, title, defaultOpen = true, children, dragHandleProps, isDragging, revealTick = 0 }) {
  const [open, setOpen] = useState(defaultOpen)
  // A chip click in the section index asks a collapsed section to open.
  useEffect(() => {
    if (revealTick > 0) setOpen(true)
  }, [revealTick])
  return (
    <div
      data-section={id}
      className={`rounded-2xl border overflow-hidden transition-all duration-200 scroll-mt-24 ${
        isDragging ? 'border-brand-400 shadow-lg shadow-brand-500/10 opacity-60 scale-[0.98]' : 'border-slate-200 dark:border-neutral-700'
      }`}
    >
      <div className="w-full flex items-center gap-2 px-4 py-3 bg-slate-50 hover:bg-slate-100 dark:bg-neutral-800/60 dark:hover:bg-neutral-800 transition-colors">
        <span
          {...dragHandleProps}
          className="cursor-grab active:cursor-grabbing select-none touch-none"
        >
          <GripVertical className="h-4 w-4 text-slate-300 dark:text-neutral-600 shrink-0" />
        </span>
        <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-2 flex-1 text-start">
          {open ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />}
          <span className="text-sm font-bold text-slate-800 dark:text-white">{title}</span>
        </button>
      </div>
      {open && <div className="px-4 py-4">{children}</div>}
    </div>
  )
}

/** Photo upload area */
function PhotoUpload({ value, onChange }) {
  const { t } = useLanguage()
  const fileRef = useRef(null)
  const [preview, setPreview] = useState(null)

  useEffect(() => {
    if (value && typeof value === 'string') {
      setPreview(value.startsWith('/') ? value : `/storage/${value}`)
    } else if (value && value instanceof File) {
      const url = URL.createObjectURL(value)
      setPreview(url)
      return () => URL.revokeObjectURL(url)
    } else {
      setPreview(null)
    }
  }, [value])

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        onClick={() => fileRef.current?.click()}
        className="relative flex aspect-[3/4] w-40 cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 transition hover:border-brand-400 hover:bg-brand-50/30 dark:border-neutral-600 dark:bg-neutral-800 dark:hover:border-brand-500 overflow-hidden"
      >
        {preview ? (
          <>
            <img src={preview} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onChange(null); setPreview(null) }}
              className="absolute top-1 right-1 rounded-full bg-black/50 p-0.5 text-white hover:bg-red-500 transition"
            >
              <X className="h-3 w-3" />
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-1 text-slate-400">
            <Camera className="h-6 w-6" />
            <span className="text-[10px] text-center leading-tight">{t('fields.photoUpload')}</span>
          </div>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onChange(file)
        }}
      />
    </div>
  )
}

export default function Students() {
  const { t, formatNumber } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/students')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const nameInputRef = useRef(null)

  useEffect(() => {
    if (modalOpen) nameInputRef.current?.focus()
  }, [modalOpen])

  const dirty = useDirtyModalForm(form, modalOpen)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => {
    setModalOpen(false)
    setFormError(null)
  })

  // Section drag reorder
  const [sectionOrder, setSectionOrder] = useState(null)
  const [draggingSection, setDraggingSection] = useState(null)
  const sectionDragRef = useRef({ startY: 0, startOrder: null })

  const handleSectionPointerDown = (e, sectionId) => {
    e.preventDefault()
    const order = sectionOrder || SECTION_IDS
    sectionDragRef.current = { startY: e.clientY, startOrder: [...order], lastSwap: null }
    setDraggingSection(sectionId)

    const onMove = (ev) => {
      const { startY, startOrder: so } = sectionDragRef.current
      if (!so) return
      const dy = ev.clientY - startY
      const idx = so.indexOf(sectionId)
      const swapThreshold = 50 // px to trigger a swap
      const direction = dy > swapThreshold ? 1 : dy < -swapThreshold ? -1 : 0
      if (direction === 0) return
      const targetIdx = idx + direction
      if (targetIdx < 0 || targetIdx >= so.length) return
      // Prevent rapid swapping
      const now = performance.now()
      if (sectionDragRef.current.lastSwap && now - sectionDragRef.current.lastSwap < 200) return
      sectionDragRef.current.lastSwap = now
      const next = [...so]
      ;[next[idx], next[targetIdx]] = [next[targetIdx], next[idx]]
      sectionDragRef.current.startOrder = [...next]
      sectionDragRef.current.startY = ev.clientY
      setSectionOrder(next)
    }

    const onUp = () => {
      setDraggingSection(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const orderedSections = sectionOrder || SECTION_IDS

  // ---- Section index: fill counts, in-view tracking, jump-to-section ----
  const formRef = useRef(null)
  const [activeSection, setActiveSection] = useState(SECTION_IDS[0])
  const [reveal, setReveal] = useState({})
  const sectionCounts = Object.fromEntries(
    SECTION_IDS.map((id) => {
      const keys = SECTION_FIELDS[id]
      return [id, { filled: keys.filter((k) => isFilled(form[k])).length, total: keys.length }]
    }),
  )
  function jumpToSection(id) {
    setReveal((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }))
    setActiveSection(id)
    // Let a collapsed section open first, then scroll it under the index.
    requestAnimationFrame(() => {
      formRef.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }
  // Highlight the section currently under the pinned index while scrolling.
  useEffect(() => {
    if (!modalOpen) return
    const formEl = formRef.current
    const scroller = formEl?.closest('.overflow-y-auto')
    if (!formEl || !scroller) return
    let raf = 0
    const update = () => {
      raf = 0
      const nav = formEl.querySelector('nav')
      const line = (nav ? nav.getBoundingClientRect().bottom : scroller.getBoundingClientRect().top) + 12
      let current = null
      for (const el of formEl.querySelectorAll('[data-section]')) {
        if (el.getBoundingClientRect().top <= line) current = el.dataset.section
      }
      setActiveSection(current ?? formEl.querySelector('[data-section]')?.dataset.section ?? SECTION_IDS[0])
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => { scroller.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [modalOpen, orderedSections])

  const canCreate = hasPermission('student.create')
  const canUpdate = hasPermission('student.update')
  const canDelete = hasPermission('student.delete')

  function openCreate() {
    setEditing(null)
    setForm({ ...EMPTY })
    setFormError(null)
    setModalOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      name: row.name ?? '',
      father_name: row.father_name ?? '',
      grandfather_name: row.grandfather_name ?? '',
      last_name: row.last_name ?? '',
      name_dari: row.name_dari ?? '',
      name_english: row.name_english ?? '',
      last_name_english: row.last_name_english ?? '',
      father_name_english: row.father_name_english ?? '',
      grandfather_name_english: row.grandfather_name_english ?? '',
      email: row.email ?? '',
      contact_information: row.contact_information ?? '',
      photo: null,
      photo_path: row.photo_path ?? '',
      gender: row.gender ?? '',
      date_of_birth: row.date_of_birth ?? '',
      birthplace: row.birthplace ?? '',
      birthplace_dari: row.birthplace_dari ?? '',
      birthplace_english: row.birthplace_english ?? '',
      province_dari: row.province_dari ?? '',
      province_english: row.province_english ?? '',
      permanent_province: row.permanent_province ?? '',
      permanent_district: row.permanent_district ?? '',
      permanent_village: row.permanent_village ?? '',
      current_province: row.current_province ?? '',
      current_district: row.current_district ?? '',
      current_village: row.current_village ?? '',
      tazkira_number: row.tazkira_number ?? '',
      tazkira_volume: row.tazkira_volume ?? '',
      tazkira_page: row.tazkira_page ?? '',
      tazkira_registration_number: row.tazkira_registration_number ?? '',
      tazkira_electronic: row.tazkira_electronic ?? '',
      bachelor_institution: row.bachelor_institution ?? '',
      bachelor_field: row.bachelor_field ?? '',
      bachelor_graduation_year: row.bachelor_graduation_year ?? '',
      admission_year: row.admission_year ?? '',
      concours_score: row.concours_score ?? '',
      master_institution: row.master_institution ?? '',
      master_field: row.master_field ?? '',
      master_graduation_year: row.master_graduation_year ?? '',
      master_admission_year: row.master_admission_year ?? '',
      job_title: row.job_title ?? '',
      workplace: row.workplace ?? '',
      ministry: row.ministry ?? '',
      office_location: row.office_location ?? '',
      emergency_contact_name: row.emergency_contact_name ?? '',
      emergency_contact_relationship: row.emergency_contact_relationship ?? '',
      emergency_contact_phone: row.emergency_contact_phone ?? '',
      emergency_contact_address: row.emergency_contact_address ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    // The phone fields must stay phone-number shaped; the real-time inline
    // errors (pages.students.phoneInvalid) already explain what is allowed.
    if (!isPhoneNumberLike(form.contact_information) || !isPhoneNumberLike(form.emergency_contact_phone)) {
      return
    }
    setSaving(true)
    setFormError(null)

    const fd = new FormData()
    // Always append name
    fd.append('name', form.name)
    // Append all non-empty fields
    const textFields = [
      'father_name', 'grandfather_name', 'last_name', 'name_dari', 'name_english',
      'last_name_english', 'father_name_english', 'grandfather_name_english',
      'email', 'contact_information',
      'gender',
      'date_of_birth', 'birthplace', 'birthplace_dari', 'birthplace_english',
      'province_dari', 'province_english',
      'permanent_province', 'permanent_district', 'permanent_village',
      'current_province', 'current_district', 'current_village',
      'tazkira_number', 'tazkira_volume', 'tazkira_page',
      'tazkira_registration_number', 'tazkira_electronic',
      'bachelor_institution', 'bachelor_field', 'bachelor_graduation_year',
      'admission_year', 'concours_score',
      'master_institution', 'master_field', 'master_graduation_year',
      'master_admission_year',
      'job_title', 'workplace', 'ministry', 'office_location',
      'emergency_contact_name', 'emergency_contact_relationship',
      'emergency_contact_phone', 'emergency_contact_address',
    ]
    for (const key of textFields) {
      const val = form[key]
      // During an edit, always send the field — including an empty string —
      // so the backend actually persists the clearing of a field instead of
      // the key being absent and the old value coming back. On create an
      // empty field is simply omitted (the DB default already applies).
      if (editing) {
        fd.append(key, val ?? '')
      } else if (val !== '' && val != null) {
        fd.append(key, val)
      }
    }
    // Photo
    if (form.photo instanceof File) {
      fd.append('photo', form.photo)
    } else if (editing && editing.photo_path && !form.photo_path) {
      // The existing photo was removed in the modal (no new file picked)
      // — tell the backend to delete it instead of silently keeping it.
      fd.append('remove_photo', '1')
    }

    try {
      if (editing) {
        await apiUpload(`/students/${editing.student_id}?_method=PUT`, fd)
        toast.success(t('crud.updated'))
      } else {
        await apiUpload('/students', fd)
        toast.success(t('crud.created'))
      }
      setModalOpen(false)
      crud.reload()
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  // Print the official جدول شهرت (student information form) for this
  // student — a pure view of the existing record, no new fields.
  async function printStudentForm(row) {
    try {
      const res = await api(`/students/${row.student_id}`)
      const ok = openPrintWindow(buildStudentInfoFormHtml(res.data, t, document.documentElement.dir))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await crud.remove(deleting.student_id)
      toast.success(t('crud.deleted'))
      setDeleting(null)
    } catch (err) {
      toast.error(translateError(err, t) || t('crud.cannotDelete'))
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: t('fields.name'),
      className: 'text-center',
      sortable: true,
      sortValue: (row) => row.name ?? '',
      render: (row) => (
        <div className="relative flex items-center justify-center py-1">
          <span className="absolute start-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <UserRound className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 px-14 text-center">
            <p className="truncate font-semibold text-slate-900 dark:text-white">{row.name}</p>
            {(row.father_name || row.last_name) && (
              <p className="truncate text-xs text-slate-500 dark:text-neutral-500">
                {[row.father_name, row.last_name].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: t('fields.contactInformation'),
      className: 'text-center',
      sortable: true,
      sortValue: (row) => row.email ?? row.contact_information ?? '',
      render: (row) => (
        <span dir="ltr" className="inline-block max-w-full truncate text-center text-sm text-slate-600 dark:text-neutral-400">
          {[row.email, row.contact_information].filter(Boolean).join(' - ') || '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('crud.actions'),
      className: 'w-28 text-end',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Tooltip content={t('crud.print')}>
            <button
              onClick={() => printStudentForm(row)}
              className="btn-ghost p-2"
              aria-label={t('crud.print')}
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

  const update = (key, val) => setForm((f) => ({ ...f, [key]: val }))

  // Real-time phone-format errors for the contact fields (null while valid).
  const contactError = isPhoneNumberLike(form.contact_information) ? null : t('pages.students.phoneInvalid')
  const relativePhoneError = isPhoneNumberLike(form.emergency_contact_phone) ? null : t('pages.students.phoneInvalid')

  return (
    <div>
      <PageHeader
        title={t('pages.students.title')}
        subtitle={t('pages.students.subtitle')}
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
                {t('pages.students.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="students"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        filtered={crud.hasQuery}
        emptyAction={
          crud.hasQuery
            ? { label: t('crud.clearSearch'), onClick: crud.clearQuery }
            : canCreate
              ? { label: t('pages.students.addFirst'), icon: Plus, onClick: openCreate }
              : undefined
        }
        {...bulkDelete(crud, t, toast, 'student_id', canDelete, formatNumber)}
      />

      {/* ============ FULL REGISTRATION FORM MODAL ============ */}
      <Modal
        open={modalOpen}
        onClose={requestClose}
        title={editing ? t('pages.students.edit') : t('pages.students.add')}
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
        <form ref={formRef} onSubmit={handleSave} className="space-y-4">
          <SectionIndex
            sections={orderedSections}
            titles={{
              personal: t('pages.students.sectionPersonal'),
              personalEn: t('pages.students.sectionPersonalEn'),
              birth: t('pages.students.sectionBirth'),
              address: t('pages.students.sectionAddress'),
              tazkira: t('pages.students.sectionTazkira'),
              education: t('pages.students.sectionEducation'),
              employment: t('pages.students.sectionEmployment'),
              emergency: t('pages.students.sectionEmergency'),
            }}
            counts={sectionCounts}
            activeId={activeSection}
            onJump={jumpToSection}
            t={t}
            formatNumber={formatNumber}
          />
          <FormError message={formError} />

          {/* ---- Photo Header ---- */}
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
            <PhotoUpload
              value={form.photo || form.photo_path}
              onChange={(file) => {
                update('photo', file)
                // Removing the photo also clears the stored path so the
                // save knows the old file should be deleted.
                if (!file) update('photo_path', '')
              }}
            />
          </div>

          {orderedSections.map((section) => {
            const sectionTitles = {
              personal: t('pages.students.sectionPersonal'),
              personalEn: t('pages.students.sectionPersonalEn'),
              birth: t('pages.students.sectionBirth'),
              address: t('pages.students.sectionAddress'),
              tazkira: t('pages.students.sectionTazkira'),
              education: t('pages.students.sectionEducation'),
              employment: t('pages.students.sectionEmployment'),
              emergency: t('pages.students.sectionEmergency'),
            }
            const isDragging = draggingSection === section
            const dragHandleProps = {
              onPointerDown: (e) => handleSectionPointerDown(e, section),
            }
            const title = sectionTitles[section]
            const revealTick = reveal[section] ?? 0
            if (section === 'personal') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('fields.name')} required>
                    <input
                      ref={nameInputRef}
                      className="input"
                      value={form.name}
                      onChange={(e) => update('name', e.target.value)}
                      required
                    />
                  </Field>
                  <Field label={t('fields.lastName')}><input className="input" value={form.last_name} onChange={(e) => update('last_name', e.target.value)} /></Field>
                  <Field label={t('fields.fatherName')}><input className="input" value={form.father_name} onChange={(e) => update('father_name', e.target.value)} /></Field>
                  <Field label={t('fields.grandfatherName')}><input className="input" value={form.grandfather_name} onChange={(e) => update('grandfather_name', e.target.value)} /></Field>
                  <Field label={t('fields.gender')}>
                    <Combobox
                      options={[
                        { value: '', label: t('fields.selectGender') },
                        { value: 'ذکور', label: t('fields.genderMale') },
                        { value: 'اناث', label: t('fields.genderFemale') },
                      ]}
                      value={form.gender}
                      onChange={(v) => update('gender', v)}
                      placeholder={t('fields.selectGender')}
                      searchPlaceholder={t('crud.search')}
                      emptyMessage={t('crud.noResults')}
                      aria-label={t('fields.gender')}
                      searchable={false}
                    />
                  </Field>
                </div>
              </Section>
            )
            if (section === 'personalEn') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('fields.nameEnglish')}><input className="input" dir="ltr" value={form.name_english} onChange={(e) => update('name_english', e.target.value)} /></Field>
                  <Field label={t('fields.lastNameEnglish')}><input className="input" dir="ltr" value={form.last_name_english} onChange={(e) => update('last_name_english', e.target.value)} /></Field>
                  <Field label={t('fields.fatherNameEnglish')}><input className="input" dir="ltr" value={form.father_name_english} onChange={(e) => update('father_name_english', e.target.value)} /></Field>
                  <Field label={t('fields.grandfatherNameEnglish')}><input className="input" dir="ltr" value={form.grandfather_name_english} onChange={(e) => update('grandfather_name_english', e.target.value)} /></Field>
                  <Field label={t('fields.email')}><input type="email" className="input" dir="ltr" value={form.email} onChange={(e) => update('email', e.target.value)} /></Field>
                  <Field label={t('fields.contactInformation')} error={contactError}><input className="input" dir="ltr" inputMode="tel" value={form.contact_information} onChange={(e) => update('contact_information', toWesternDigits(e.target.value))} /></Field>
                </div>
              </Section>
            )
            if (section === 'birth') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('pages.students.dateOfBirthShamsi')}><DateField value={form.date_of_birth} onChange={(v) => update('date_of_birth', v)} calendar="shamsi" /></Field>
                  <Field label={t('pages.students.dateOfBirthGregorian')}><DateField value={form.date_of_birth} onChange={(v) => update('date_of_birth', v)} calendar="gregorian" /></Field>
                  <Field label={t('fields.birthplaceDari')}><input className="input" value={form.birthplace_dari} onChange={(e) => update('birthplace_dari', e.target.value)} /></Field>
                  <Field label={t('fields.birthplaceEnglish')}><input className="input" dir="ltr" value={form.birthplace_english} onChange={(e) => update('birthplace_english', e.target.value)} /></Field>
                  <Field label={t('fields.provinceDari')}>
                    <Combobox
                      options={[
                        { value: '', label: '—' },
                        ...AFGHANISTAN_PROVINCES_DARI.map((p) => ({ value: p, label: p })),
                      ]}
                      value={form.province_dari}
                      onChange={(v) => {
                        const idx = AFGHANISTAN_PROVINCES_DARI.indexOf(v)
                        update('province_dari', v)
                        update('province_english', idx >= 0 ? AFGHANISTAN_PROVINCES_ENGLISH[idx] : '')
                      }}
                      placeholder='—'
                      searchPlaceholder={t('crud.search')}
                      emptyMessage={t('crud.noResults')}
                      aria-label={t('fields.provinceDari')}
                    />
                  </Field>
                  <Field label={t('fields.provinceEnglish')}>
                      <Combobox
                        dir="ltr"
                        options={[
                          { value: '', label: '—' },
                          ...AFGHANISTAN_PROVINCES_ENGLISH.map((p) => ({ value: p, label: p })),
                        ]}
                        value={form.province_english}
                        onChange={(v) => {
                          const idx = AFGHANISTAN_PROVINCES_ENGLISH.indexOf(v)
                          update('province_english', v)
                          update('province_dari', idx >= 0 ? AFGHANISTAN_PROVINCES_DARI[idx] : '')
                        }}
                        placeholder='—'
                        searchPlaceholder={t('crud.search')}
                        emptyMessage={t('crud.noResults')}
                        aria-label={t('fields.provinceEnglish')}
                      />
                  </Field>
                </div>
              </Section>
            )
            if (section === 'address') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-600 dark:text-neutral-300 uppercase tracking-wide">{t('pages.students.permanentResidence')}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={t('fields.province')}><input className="input" value={form.permanent_province} onChange={(e) => update('permanent_province', e.target.value)} /></Field>
                      <Field label={t('fields.district')}><input className="input" value={form.permanent_district} onChange={(e) => update('permanent_district', e.target.value)} /></Field>
                      <Field label={t('fields.village')}><input className="input" value={form.permanent_village} onChange={(e) => update('permanent_village', e.target.value)} /></Field>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-600 dark:text-neutral-300 uppercase tracking-wide">{t('pages.students.currentResidence')}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={t('fields.province')}><input className="input" value={form.current_province} onChange={(e) => update('current_province', e.target.value)} /></Field>
                      <Field label={t('fields.district')}><input className="input" value={form.current_district} onChange={(e) => update('current_district', e.target.value)} /></Field>
                      <Field label={t('fields.village')}><input className="input" value={form.current_village} onChange={(e) => update('current_village', e.target.value)} /></Field>
                    </div>
                  </div>
                </div>
              </Section>
            )
            if (section === 'tazkira') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-600 dark:text-neutral-300 uppercase tracking-wide">{t('pages.students.tazkiraPaper')}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={t('fields.tazkiraNumber')}><input className="input" dir="ltr" value={form.tazkira_number} onChange={(e) => update('tazkira_number', toWesternDigits(e.target.value))} /></Field>
                      <Field label={t('fields.tazkiraVolume')}><input className="input" dir="ltr" value={form.tazkira_volume} onChange={(e) => update('tazkira_volume', toWesternDigits(e.target.value))} /></Field>
                      <Field label={t('fields.tazkiraPage')}><input className="input" dir="ltr" value={form.tazkira_page} onChange={(e) => update('tazkira_page', toWesternDigits(e.target.value))} /></Field>
                      <Field label={t('fields.tazkiraRegistrationNumber')}><input className="input" dir="ltr" value={form.tazkira_registration_number} onChange={(e) => update('tazkira_registration_number', toWesternDigits(e.target.value))} /></Field>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-600 dark:text-neutral-300 uppercase tracking-wide">{t('pages.students.tazkiraElectronic')}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={t('fields.tazkiraElectronicNumber')}><input className="input" dir="ltr" inputMode="numeric" value={form.tazkira_electronic} onChange={(e) => update('tazkira_electronic', toWesternDigits(e.target.value))} /></Field>
                    </div>
                  </div>
                </div>
              </Section>
            )
            if (section === 'education') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-600 dark:text-neutral-300 uppercase tracking-wide">{t('pages.students.educationBachelor')}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={t('fields.bachelorInstitution')}><input className="input" value={form.bachelor_institution} onChange={(e) => update('bachelor_institution', e.target.value)} /></Field>
                      <Field label={t('fields.bachelorField')}><input className="input" value={form.bachelor_field} onChange={(e) => update('bachelor_field', e.target.value)} /></Field>
                      <Field label={t('fields.bachelorGraduationYear')}><YearField value={form.bachelor_graduation_year} onChange={(v) => update('bachelor_graduation_year', v)} /></Field>
                      <Field label={t('fields.admissionYear')}><YearField value={form.admission_year} onChange={(v) => update('admission_year', v)} /></Field>
                      <Field label={t('fields.concoursScore')}><input className="input" dir="ltr" inputMode="decimal" value={form.concours_score} onChange={(e) => update('concours_score', toWesternDigits(e.target.value))} /></Field>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-bold text-slate-600 dark:text-neutral-300 uppercase tracking-wide">{t('pages.students.educationMaster')}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={t('fields.masterInstitution')}><input className="input" value={form.master_institution} onChange={(e) => update('master_institution', e.target.value)} /></Field>
                      <Field label={t('fields.masterField')}><input className="input" value={form.master_field} onChange={(e) => update('master_field', e.target.value)} /></Field>
                      <Field label={t('fields.masterGraduationYear')}><YearField value={form.master_graduation_year} onChange={(v) => update('master_graduation_year', v)} /></Field>
                      <Field label={t('fields.masterAdmissionYear')}><YearField value={form.master_admission_year} onChange={(v) => update('master_admission_year', v)} /></Field>
                    </div>
                  </div>
                </div>
              </Section>
            )
            if (section === 'employment') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('fields.jobTitle')}><input className="input" value={form.job_title} onChange={(e) => update('job_title', e.target.value)} /></Field>
                  <Field label={t('fields.workplace')}><input className="input" value={form.workplace} onChange={(e) => update('workplace', e.target.value)} /></Field>
                  <Field label={t('fields.ministry')}><input className="input" value={form.ministry} onChange={(e) => update('ministry', e.target.value)} /></Field>
                </div>
              </Section>
            )
            if (section === 'emergency') return (
              <Section key={section} id={section} title={title} dragHandleProps={dragHandleProps} isDragging={isDragging} revealTick={revealTick}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('fields.relativeName')}><input className="input" value={form.emergency_contact_name} onChange={(e) => update('emergency_contact_name', e.target.value)} /></Field>
                  <Field label={t('fields.relativePhone')} error={relativePhoneError}><input className="input" dir="ltr" inputMode="tel" value={form.emergency_contact_phone} onChange={(e) => update('emergency_contact_phone', toWesternDigits(e.target.value))} /></Field>
                  <Field label={t('fields.relativeJob')}><input className="input" value={form.emergency_contact_relationship} onChange={(e) => update('emergency_contact_relationship', e.target.value)} /></Field>
                  <Field label={t('fields.ministry')}><input className="input" value={form.emergency_contact_address} onChange={(e) => update('emergency_contact_address', e.target.value)} /></Field>
                </div>
              </Section>
            )
            return null
          })}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        busy={deleteBusy}
        hint={t('pages.students.deleteHint')}
      />

      {dirtyCloseDialog}
    </div>
  )
}
