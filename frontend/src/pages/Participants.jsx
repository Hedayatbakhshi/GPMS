import { useRef, useState } from 'react'
import { Check, Pencil, Plus, Printer, Search, UserCheck, UserPlus, X } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useDirtyModalForm } from '../hooks/useUnsavedChangesGuard'
import useDirtyModalClose from '../hooks/useDirtyModalClose'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import DataTable from '../components/DataTable'
import Tooltip from '../components/Tooltip'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { Field, FormError, PageHeader, WorkflowStatusBadge } from '../components/ui'
import { Combobox } from '../components/ui/combobox'
import { openPrintWindow } from '../utils/officialForms'
import { buildParticipantsFormHtml } from '../utils/participantsFormPrint'
import { translateError } from '../utils/translateError'
import { useAsyncOptions } from '../hooks/useAsyncOptions'

const EMPTY_PARTICIPANT = { name: '', last_name: '', job: '', workplace: '' }
const CONFIRMATION_OPTIONS = ['pending', 'confirmed', 'not_confirmed']

export default function Participants() {
  const { t, formatDate } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()

  const crud = useCrud('/participant-tables')
  const [form, setForm] = useState({ student_program_id: '' })
  const programOptions = useAsyncOptions('/student-programs?lite=1', { selectedIds: form.student_program_id })
  const programs = programOptions.items
  const [editing, setEditing] = useState(null) // the selected table row
  const [participants, setParticipants] = useState([])
  const [participantForm, setParticipantForm] = useState(EMPTY_PARTICIPANT)
  const [editingParticipant, setEditingParticipant] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)

  // Guard against leaving the page with unsaved edits in the modal.
  const dirty = useDirtyModalForm(form, modalOpen)
  const { requestClose, dialog: dirtyCloseDialog } = useDirtyModalClose(dirty, () => {
    detailReqRef.current += 1
    setModalOpen(false)
  })
  const [saving, setSaving] = useState(false)
  // Field-level errors for comboboxes (trigger is a button; native `required`
  // validation can't fire for them).
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [participantBusy, setParticipantBusy] = useState(false)
  const detailReqRef = useRef(0)

  const canCreate = hasPermission('defense.create')
  const canUpdate = hasPermission('defense.update')

  async function loadParticipants(tableId, reqId = detailReqRef.current) {
    const res = await api(`/participant-tables/${tableId}`)
    if (reqId !== detailReqRef.current) return
    setParticipants(res.data.participants ?? [])
    return res.data
  }

  function openCreate() {
    detailReqRef.current += 1
    setEditing(null)
    setForm({ student_program_id: '' })
    setParticipants([])
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  async function openEdit(row) {
    const reqId = ++detailReqRef.current
    setEditing(row)
    setParticipants([])
    setFormError(null)
    setModalOpen(true)
    try {
      await loadParticipants(row.participant_table_id, reqId)
    } catch (err) {
      if (reqId === detailReqRef.current) setFormError(translateError(err, t))
    }
  }

  // Print the official «جدول شهرت اشتراک‌کننده‌گان دفاع تیزس» sheet for
  // this participant table (FR-203..209 attendance list). Blocked with a
  // warning when the table has no participants — there would be nothing
  // to print but the header.
  async function printOfficialForm(row) {
    try {
      const res = await api(`/participant-tables/${row.participant_table_id}`)
      if (!(res.data.participants ?? []).length) {
        toast.error(t('forms.noParticipants'))
        return
      }
      const ok = openPrintWindow(buildParticipantsFormHtml(res.data, t, document.documentElement.dir, formatDate))
      if (!ok) toast.error(t('forms.popupBlocked'))
    } catch (err) {
      toast.error(translateError(err, t))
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
    try {
      await crud.create({ student_program_id: Number(form.student_program_id) })
      toast.success(t('crud.created'))
      setModalOpen(false)
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  // ---- participants (FR-203..209) ----

  async function addParticipant(e) {
    e.preventDefault()
    if (!editing || !participantForm.name.trim()) return
    setParticipantBusy(true)
    try {
      await api(`/participant-tables/${editing.participant_table_id}/participants`, {
        method: 'POST',
        body: { ...participantForm, confirmation_status: 'pending' },
      })
      toast.success(t('crud.updated'))
      setParticipantForm(EMPTY_PARTICIPANT)
      await loadParticipants(editing.participant_table_id)
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setParticipantBusy(false)
    }
  }

  async function saveParticipant(e) {
    e.preventDefault()
    if (!editing || !editingParticipant) return
    setParticipantBusy(true)
    try {
      const { participant_id, ...fields } = editingParticipant
      await api(`/participant-tables/${editing.participant_table_id}/participants/${participant_id}`, {
        method: 'PUT',
        body: fields,
      })
      toast.success(t('crud.updated'))
      setEditingParticipant(null)
      await loadParticipants(editing.participant_table_id)
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    } finally {
      setParticipantBusy(false)
    }
  }

  async function setConfirmation(participant, value) {
    if (!editing) return
    try {
      await api(`/participant-tables/${editing.participant_table_id}/participants/${participant.participant_id}`, {
        method: 'PUT',
        body: { confirmation_status: value },
      })
      setParticipants((prev) => prev.map((p) => (p.participant_id === participant.participant_id ? { ...p, confirmation_status: value } : p)))
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
    }
  }

  async function handleRemoveParticipant() {
    if (!editing || !removing) return
    setRemoveBusy(true)
    try {
      await api(`/participant-tables/${editing.participant_table_id}/participants/${removing.participant_id}`, { method: 'DELETE' })
      toast.success(t('crud.deleted'))
      setRemoving(null)
      await loadParticipants(editing.participant_table_id)
      await crud.reload()
    } catch (err) {
      toast.error(translateError(err, t))
      setRemoving(null)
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
              <UserCheck className="h-4.5 w-4.5" />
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
      key: 'count',
      header: t('fields.participants'),
      className: 'text-center',
      render: (row) => (
        <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
          {(row.participants ?? []).length}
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
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('pages.participants.title')}
        subtitle={t('pages.participants.subtitle')}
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
                {t('pages.participants.add')}
              </button>
            )}
          </>
        }
      />

      <DataTable
        tableId="participants"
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
        title={editing ? t('pages.participants.edit') : t('pages.participants.add')}
        wide
        footer={
          editing ? (
            <button onClick={requestClose} className="btn-ghost">
              {t('crud.cancel')}
            </button>
          ) : (
            <>
              <button onClick={requestClose} disabled={saving} className="btn-ghost">
                {t('crud.cancel')}
              </button>
              <button onClick={handleSave} disabled={saving} className="btn-primary">
                {saving ? t('crud.saving') : t('crud.save')}
              </button>
            </>
          )
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormError message={formError} />

          {!editing && (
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
              />
            </Field>
          )}

          {editing && (
            <div className="space-y-4">
              <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-neutral-800/60 dark:text-neutral-400">
                {t('pages.participants.manageHint')}
              </p>

              {/* Add participant */}
              {canCreate && (
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-neutral-700">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-neutral-200">
                    <UserPlus className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    {t('fields.addParticipant')}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      className="input text-sm"
                      placeholder={t('fields.name')}
                      value={participantForm.name}
                      onChange={(e) => setParticipantForm((f) => ({ ...f, name: e.target.value }))}
                    />
                    <input
                      className="input text-sm"
                      placeholder={t('fields.lastName')}
                      value={participantForm.last_name}
                      onChange={(e) => setParticipantForm((f) => ({ ...f, last_name: e.target.value }))}
                    />
                    <input
                      className="input text-sm"
                      placeholder={t('fields.job')}
                      value={participantForm.job}
                      onChange={(e) => setParticipantForm((f) => ({ ...f, job: e.target.value }))}
                    />
                    <input
                      className="input text-sm"
                      placeholder={t('fields.workplace')}
                      value={participantForm.workplace}
                      onChange={(e) => setParticipantForm((f) => ({ ...f, workplace: e.target.value }))}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addParticipant}
                    disabled={participantBusy || !participantForm.name.trim()}
                    className="btn-primary mt-3 py-2 text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    {participantBusy ? t('crud.saving') : t('fields.addParticipant')}
                  </button>
                </div>
              )}

              {/* Participant list */}
              {participants.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-neutral-500">{t('pages.participants.noParticipants')}</p>
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 dark:divide-neutral-800 dark:border-neutral-700">
                  {participants.map((p) => {
                    const isEditing = editingParticipant?.participant_id === p.participant_id
                    return (
                      <li key={p.participant_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                        {isEditing ? (
                          <div className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            <input
                              className="input py-1.5 text-sm"
                              value={editingParticipant.name}
                              onChange={(e) => setEditingParticipant((v) => ({ ...v, name: e.target.value }))}
                              aria-label={t('fields.name')}
                            />
                            <input
                              className="input py-1.5 text-sm"
                              value={editingParticipant.last_name}
                              onChange={(e) => setEditingParticipant((v) => ({ ...v, last_name: e.target.value }))}
                              aria-label={t('fields.lastName')}
                            />
                            <input
                              className="input py-1.5 text-sm"
                              value={editingParticipant.job}
                              onChange={(e) => setEditingParticipant((v) => ({ ...v, job: e.target.value }))}
                              aria-label={t('fields.job')}
                            />
                            <input
                              className="input py-1.5 text-sm"
                              value={editingParticipant.workplace}
                              onChange={(e) => setEditingParticipant((v) => ({ ...v, workplace: e.target.value }))}
                              aria-label={t('fields.workplace')}
                            />
                            <div className="flex gap-1 lg:col-span-4">
                              <button type="button" onClick={saveParticipant} disabled={participantBusy} className="btn-primary py-1.5 text-sm">
                                <Check className="h-4 w-4" />
                                {t('crud.save')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingParticipant(null)}
                                className="btn-ghost py-1.5 text-sm"
                              >
                                {t('crud.cancel')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {p.name}
                                {p.last_name ? ` ${p.last_name}` : ''}
                              </p>
                              <p className="truncate text-xs text-slate-500 dark:text-neutral-500">
                                {[p.job, p.workplace].filter(Boolean).join(' · ') || '—'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="w-36">
                                <Combobox
                                  options={CONFIRMATION_OPTIONS.map((s) => ({
                                    value: s,
                                    label: t(
                                      s === 'pending'
                                        ? 'fields.statusPending'
                                        : s === 'confirmed'
                                          ? 'fields.statusConfirmed'
                                          : 'fields.statusNotConfirmed',
                                    ),
                                  }))}
                                  value={p.confirmation_status ?? 'pending'}
                                  onChange={(v) => setConfirmation(p, v)}
                                  placeholder={t('fields.confirmationStatus')}
                                  searchPlaceholder={t('crud.search')}
                                  emptyMessage={t('crud.noResults')}
                                  aria-label={t('fields.confirmationStatus')}
                                  searchable={false}
                                />
                              </div>
                              <WorkflowStatusBadge status={p.confirmation_status ?? 'pending'} />
                              {canUpdate && (
                                <>
                                  <Tooltip content={t('crud.edit')}>
                                    <button
                                      onClick={() => setEditingParticipant({ ...p })}
                                      className="btn-ghost p-1.5"
                                      aria-label={t('crud.edit')}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  </Tooltip>
                                  <Tooltip content={t('crud.delete')}>
                                    <button
                                      onClick={() => setRemoving(p)}
                                      className="p-1.5 text-rose-500 transition hover:bg-rose-50 rounded-lg dark:hover:bg-rose-950/40"
                                      aria-label={t('crud.delete')}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </Tooltip>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={handleRemoveParticipant}
        busy={removeBusy}
        hint={t('crud.confirmDeleteHint')}
      />

      {/* Unsaved-changes confirmation (see useUnsavedChangesGuard) */}
      {dirtyCloseDialog}
    </div>
  )
}
