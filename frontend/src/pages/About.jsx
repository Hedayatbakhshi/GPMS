import { useEffect, useState } from 'react'
import { ExternalLink, GitBranch, GraduationCap, Mail, Pencil, Phone } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { PageHeader, Field, FormError } from '../components/ui'
import Modal from '../components/Modal'
import { translateError } from '../utils/translateError'
import { toWesternDigits } from '../utils/validation'

// Placeholder contact details — the DB rows in `about_team_members` override
// these (memberKey links each member to its row; names/roles stay translated).
const TEAM = [
  {
    memberKey: 'bakhshi',
    nameKey: 'pages.about.nameBakhshi',
    roleKey: 'pages.about.roleFrontend',
    initials: 'HB',
    linkedin: 'https://www.linkedin.com/in/hedayatullah-bakhshi',
    github: 'https://github.com/hedayatullah-bakhshi',
    email: 'hedayatullah.bakhshi@gmail.com',
    phone: '+93 7X XXX XXXX',
  },
  {
    memberKey: 'hemat',
    nameKey: 'pages.about.nameHemat',
    roleKey: 'pages.about.roleBackend',
    initials: 'MH',
    linkedin: 'https://www.linkedin.com/in/muhammad-shuaib-hemat',
    github: 'https://github.com/muhammad-shuaib-hemat',
    email: 'muhammadshuaib.hemat@gmail.com',
    phone: '+93 7X XXX XXXX',
  },
]

const CONTACT_KEYS = ['linkedin', 'github', 'email', 'phone']

const CONTACT_ROWS = [
  { key: 'linkedin', getIcon: () => ExternalLink, external: true },
  { key: 'github', getIcon: () => GitBranch, external: true },
  { key: 'email', getIcon: () => Mail, external: false, hrefOf: (v) => `mailto:${v}` },
  { key: 'phone', getIcon: () => Phone, external: false, hrefOf: (v) => `tel:${v.replace(/\s+/g, '')}` },
]

export default function About() {
  const { t } = useLanguage()
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canEdit = hasPermission('system.admin')
  const [contacts, setContacts] = useState({}) // keyed by member_key
  const [editOpen, setEditOpen] = useState(false)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  useEffect(() => {
    api('/about/team')
      .then((res) => {
        const byKey = {}
        ;(res.data ?? []).forEach((m) => {
          byKey[m.member_key] = m
        })
        setContacts(byKey)
      })
      .catch(() => {})
  }, [])

  // Super Admin-only: open the contact editor, pre-filled from the current
  // values (DB first, hardcoded defaults as fallback).
  function openEdit() {
    const f = {}
    TEAM.forEach((member) => {
      const row = contacts[member.memberKey] ?? {}
      const values = {}
      CONTACT_KEYS.forEach((key) => {
        values[key] = row[key] ?? member[key] ?? ''
      })
      f[member.memberKey] = values
    })
    setForm(f)
    setFormError(null)
    setEditOpen(true)
  }

  function setField(memberKey, field, value) {
    setForm((prev) => ({ ...prev, [memberKey]: { ...(prev[memberKey] ?? {}), [field]: value } }))
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      for (const member of TEAM) {
        const row = contacts[member.memberKey]
        const f = form[member.memberKey]
        const identifier = row?.team_member_id ?? member.memberKey
        await api(`/about/team/${identifier}`, {
          method: 'PUT',
          body: {
            linkedin: f.linkedin || null,
            github: f.github || null,
            email: f.email || null,
            phone: f.phone || null,
          },
        })
      }
      const res = await api('/about/team')
      const byKey = {}
      ;(res.data ?? []).forEach((m) => {
        byKey[m.member_key] = m
      })
      setContacts(byKey)
      setEditOpen(false)
      toast.success(t('crud.updated'))
    } catch (err) {
      setFormError(translateError(err, t))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="relative">
      <PageHeader
        title={t('pages.about.title')}
        subtitle={t('pages.about.subtitle')}
        actions={
          canEdit && (
            <button onClick={openEdit} className="btn-ghost">
              <Pencil className="h-4 w-4" />
              {t('crud.edit')}
            </button>
          )
        }
      />

      {/* Intro / hero card */}
      <div className="glass-edge about-card relative z-0 mb-6 rounded-3xl border border-slate-200 bg-white/30 p-6 shadow-md shadow-slate-900/5 backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/30 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30">
            <GraduationCap className="h-7 w-7" />
          </span>
          <div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{t('app.name')}</p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-neutral-400">{t('app.tagline')}</p>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-neutral-300">
              {t('pages.about.intro')}
            </p>
          </div>
        </div>
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-500">
        {t('pages.about.team')}
      </h2>

      <div className="grid gap-4 md:grid-cols-2">
        {TEAM.map((member) => (
          <div
            key={member.nameKey}
            className="glass-edge about-card relative z-0 rounded-3xl border border-slate-200 bg-white/30 p-6 shadow-md shadow-slate-900/5 backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/30"
          >
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-lg font-bold text-white shadow-md shadow-brand-600/30">
                {member.initials}
              </span>
              <div>
                <p className="text-base font-bold text-slate-900 dark:text-white">{t(member.nameKey)}</p>
                <span className="badge mt-1 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  {t(member.roleKey)}
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-1 border-t border-slate-100 pt-4 dark:border-neutral-800">
              {CONTACT_ROWS.map((row) => {
                const Icon = row.getIcon()
                const label = t(`fields.${row.key}`)
                const value = contacts[member.memberKey]?.[row.key] ?? member[row.key] ?? ''
                const href = row.hrefOf ? row.hrefOf(value) : value
                return (
                  <a
                    key={row.key}
                    href={href}
                    target={row.external ? '_blank' : undefined}
                    rel={row.external ? 'noopener noreferrer' : undefined}
                    className="group about-contact relative z-0 -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-neutral-500">
                        {label}
                      </span>
                      <span className="block truncate text-sm text-slate-700 group-hover:text-slate-900 dark:text-neutral-200 dark:group-hover:text-white">
                        {value || '—'}
                      </span>
                    </span>
                  </a>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('crud.edit')}
        wide
        footer={
          <>
            <button onClick={() => setEditOpen(false)} disabled={saving} className="btn-ghost">
              {t('crud.cancel')}
            </button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? t('crud.saving') : t('crud.save')}
            </button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-6">
          <FormError message={formError} />
          {TEAM.map((member) => {
            const f = form[member.memberKey] ?? {}
            return (
              <div key={member.memberKey} className="space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2 dark:border-neutral-800">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-xs font-bold text-white">
                    {member.initials}
                  </span>
                  <p className="text-sm font-semibold text-slate-800 dark:text-neutral-100">{t(member.nameKey)}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('fields.linkedin')}>
                    <input
                      className="input"
                      value={f.linkedin ?? ''}
                      onChange={(e) => setField(member.memberKey, 'linkedin', e.target.value)}
                    />
                  </Field>
                  <Field label={t('fields.github')}>
                    <input
                      className="input"
                      value={f.github ?? ''}
                      onChange={(e) => setField(member.memberKey, 'github', e.target.value)}
                    />
                  </Field>
                  <Field label={t('fields.email')}>
                    <input
                      type="email"
                      className="input"
                      value={f.email ?? ''}
                      onChange={(e) => setField(member.memberKey, 'email', e.target.value)}
                    />
                  </Field>
                  <Field label={t('fields.phone')}>
                    <input
                      className="input"
                      dir="ltr"
                      inputMode="tel"
                      value={f.phone ?? ''}
                      onChange={(e) => setField(member.memberKey, 'phone', toWesternDigits(e.target.value))}
                    />
                  </Field>
                </div>
              </div>
            )
          })}
        </form>
      </Modal>
    </div>
  )
}
