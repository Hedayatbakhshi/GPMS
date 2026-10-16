import { useEffect, useState } from 'react'
import { ExternalLink, GitBranch, Mail, Pencil } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { PageHeader, Field, FormError } from '../components/ui'
import BetaBanner from '../components/BetaBanner'
import { APP_VERSION } from '../lib/appMeta'
import Modal from '../components/Modal'
import { translateError } from '../utils/translateError'
import { toWesternDigits } from '../utils/validation'

/** WhatsApp brand glyph — lucide ships no brand icons, so the official mark is
 *  inlined and painted with `currentColor` to inherit the contact tile's colour. */
function WhatsAppIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  )
}

// Placeholder contact details — the DB rows in `about_team_members` override
// these (memberKey links each member to its row; names/roles stay translated).
const TEAM = [
  {
    memberKey: 'bakhshi',
    nameKey: 'pages.about.nameBakhshi',
    roleKey: 'pages.about.roleFrontend',
    initials: 'HB',
    linkedin: 'https://www.linkedin.com/in/hedayatullah-bakhshi',
    github: '',
    email: 'hedayatullah.bakhshi@gmail.com',
    phone: '',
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
  { key: 'phone', getIcon: () => WhatsAppIcon, copy: true },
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
  // values (DB first, hardcoded defaults as fallback). Null from DB means
  // cleared — show empty, not the placeholder.
  function openEdit() {
    const f = {}
    TEAM.forEach((member) => {
      const hasRow = member.memberKey in contacts
      const row = contacts[member.memberKey]
      const values = {}
      CONTACT_KEYS.forEach((key) => {
        if (hasRow) values[key] = row?.[key] ?? ''
        else values[key] = member[key] ?? ''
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

  // The WhatsApp row copies on click instead of navigating: partial/placeholder
  // numbers would make a wa.me link unreliable. Mirrors CopyButton's clipboard
  // fallback for non-secure contexts.
  async function copyValue(value) {
    const text = String(value ?? '')
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    toast.success(t('crud.copied'))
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

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
          v{APP_VERSION}
        </span>
        <span className="badge bg-amber-500/15 text-amber-700 dark:text-amber-300">{t('app.beta')}</span>
      </div>

      <div className="mb-4">
        <BetaBanner />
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
                const labels = { linkedin: 'LinkedIn', github: 'GitHub', email: 'Email', phone: t('fields.whatsapp') }
                const label = labels[row.key] ?? row.key
                const hasRow = member.memberKey in contacts
                const value = hasRow ? (contacts[member.memberKey][row.key] ?? '') : (member[row.key] ?? '')
                const href = row.hrefOf ? row.hrefOf(value) : value
                const content = (
                  <>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 text-left">
                      <span className="block text-left text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-neutral-500">
                        {label}
                      </span>
                      <span className="block truncate text-left text-sm text-slate-700 group-hover:text-slate-900 dark:text-neutral-200 dark:group-hover:text-white">
                        {value || '—'}
                      </span>
                    </span>
                  </>
                )
                // WhatsApp row: click copies the number (no navigation). The
                // other rows stay external/mail links.
                if (row.copy) {
                  return (
                    <button
                      key={row.key}
                      type="button"
                      dir="ltr"
                      onClick={() => copyValue(value)}
                      aria-label={t('crud.copy')}
                      className="group about-contact relative z-0 flex w-full items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                    >
                      {content}
                    </button>
                  )
                }
                return (
                  <a
                    key={row.key}
                    dir="ltr"
                    href={href}
                    target={row.external ? '_blank' : undefined}
                    rel={row.external ? 'noopener noreferrer' : undefined}
                    className="group about-contact relative z-0 flex w-full items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                  >
                    {content}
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
                  <Field label={t('fields.whatsapp')}>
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
