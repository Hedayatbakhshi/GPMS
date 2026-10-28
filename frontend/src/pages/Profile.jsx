import { useRef, useState } from 'react'
import { Building2, Camera, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { api, apiUpload } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { Field, FormError, PageHeader, StatusBadge } from '../components/ui'
import { translateError } from '../utils/translateError'

/**
 * My profile — the signed-in user's own record.
 *
 * Editable in two places: the avatar and the password (POST /auth/password).
 * The rest (username, email, organization, status, roles) is read-only — the
 * API exposes /auth/me and /auth/avatar only, so there is no self-service
 * name/email edit to offer here. Everything shown comes from the session user
 * in AuthContext, which keeps it in step with the header.
 */

/** Tile header: brand icon chip + title (+ optional hint). Shared by every
 *  tile so their headers read as one system. */
function SectionHeader({ icon: Icon, title, hint }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-300">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">{hint}</p>}
      </div>
    </div>
  )
}

export default function Profile() {
  const { user, roles, permissions, refreshUser } = useAuth()
  const { t, tRole, formatNumberLocale } = useLanguage()
  const toast = useToast()
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)

  const avatarSrc = user?.avatar_path ? `/storage/${user.avatar_path}` : (user?.avatar_url || null)

  async function handlePick(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-picking the same file
    if (!file) return
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('avatar', file)
      await apiUpload('/auth/avatar', fd)
      await refreshUser()
      toast.success(t('common.avatarUpdated'))
    } catch (err) {
      toast.error(err?.message || t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    setBusy(true)
    try {
      await api('/auth/avatar', { method: 'POST', body: { remove_avatar: true } })
      await refreshUser()
      toast.success(t('common.avatarRemoved'))
    } catch (err) {
      toast.error(err?.message || t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  // Change password — POST /auth/password. The backend re-verifies the current
  // password and rotates it; these client-side guards just mirror its rules
  // (required, min 8, confirmation match) for instant feedback.
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [pwError, setPwError] = useState(null)
  const [pwSaving, setPwSaving] = useState(false)
  const [pwSuccess, setPwSuccess] = useState(false)

  async function handleChangePassword(e) {
    e.preventDefault()
    setPwError(null)
    setPwSuccess(false)

    if (!pwForm.current || !pwForm.next || !pwForm.confirm) {
      setPwError(t('validation.required'))
      return
    }
    if (pwForm.next.length < 8) {
      setPwError(t('pages.profile.passwordTooShort'))
      return
    }
    if (pwForm.next !== pwForm.confirm) {
      setPwError(t('pages.profile.passwordsMismatch'))
      return
    }

    setPwSaving(true)
    try {
      await api('/auth/password', {
        method: 'POST',
        body: {
          current_password: pwForm.current,
          password: pwForm.next,
          password_confirmation: pwForm.confirm,
        },
      })
      setPwForm({ current: '', next: '', confirm: '' })
      setPwSuccess(true)
      toast.success(t('pages.profile.passwordChanged'))
    } catch (err) {
      setPwError(translateError(err, t))
    } finally {
      setPwSaving(false)
    }
  }

  const details = [
    { icon: UserRound, label: t('fields.username'), value: user?.username },
    { icon: Mail, label: t('fields.email'), value: user?.email },
    { icon: Building2, label: t('fields.organization'), value: user?.organization?.name },
  ]

  return (
    // Centered column: a full-width identity banner on top, then a balanced
    // two-column tile grid — details + access stacked on one side, the password
    // tile on the other — so no tile is stretched by a wide, near-empty form.
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader title={t('pages.profile.title')} subtitle={t('pages.profile.subtitle')} />

      <div className="space-y-4">
        {/* Identity banner — avatar + account summary with the avatar actions inline */}
        <div className="card dash-card-hover p-5 sm:p-6">
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-start">
            <span className="relative shrink-0">
              <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-white shadow-sm">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={user?.username} className="h-full w-full object-cover" />
                ) : (
                  <UserRound className="h-8 w-8" />
                )}
              </span>
              {busy && (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </span>
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold text-slate-900 dark:text-white">{user?.username}</p>
              <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-neutral-400">
                {user?.organization?.name || t('common.role')}
              </p>
              {roles.length > 0 && (
                <div className="mt-2 flex flex-wrap justify-center gap-1 sm:justify-start">
                  {roles.map((role) => (
                    <span key={role} className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                      {tRole(role)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="btn-ghost">
                <Camera className="h-4 w-4" />
                {t('pages.profile.uploadAvatar')}
              </button>
              {avatarSrc && (
                <button
                  type="button"
                  onClick={handleRemove}
                  disabled={busy}
                  className="btn-ghost text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                  {t('pages.profile.removeAvatar')}
                </button>
              )}
            </div>
          </div>
          <p className="mt-4 text-center text-[11px] text-slate-400 dark:text-neutral-500 sm:text-start">
            {t('pages.profile.avatarHint')}
          </p>

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp,image/jpg"
            className="hidden"
            onChange={handlePick}
          />
        </div>

        {/* Tile grid — details + access stacked on one side, password on the other */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-4">
            {/* Account details */}
            <div className="card dash-card-hover p-5">
              <SectionHeader icon={UserRound} title={t('pages.profile.details')} />
              <dl className="mt-4 divide-y divide-slate-100 dark:divide-neutral-800">
                {details.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-center gap-3 py-3.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <dt className="text-sm text-slate-500 dark:text-neutral-400">{label}</dt>
                    <dd
                      dir="ltr"
                      className="ms-auto min-w-0 truncate text-sm font-medium text-slate-900 dark:text-white rtl:text-right"
                    >
                      {value || '—'}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center gap-3 py-3.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <dt className="text-sm text-slate-500 dark:text-neutral-400">{t('fields.status')}</dt>
                  <dd className="ms-auto">
                    <StatusBadge status={user?.status} />
                  </dd>
                </div>
              </dl>
            </div>

            {/* Access — roles + permission count */}
            <div className="card dash-card-hover p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionHeader icon={ShieldCheck} title={t('fields.roles')} />
                <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  {t('pages.profile.permissions').replace('{n}', formatNumberLocale(permissions.length))}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {roles.length === 0 && <p className="text-sm text-slate-500 dark:text-neutral-500">—</p>}
                {roles.map((role) => (
                  <span
                    key={role}
                    className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  >
                    {tRole(role)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Change password — self-service (POST /auth/password) */}
          <div className="card dash-card-hover p-5">
            <SectionHeader
              icon={KeyRound}
              title={t('pages.profile.changePassword')}
              hint={t('pages.profile.changePasswordHint')}
            />

            <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
              <FormError message={pwError} />
              {pwSuccess && (
                <p
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-1.5 rounded-[11px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {t('pages.profile.passwordChanged')}
                </p>
              )}
              <Field label={t('fields.currentPassword')} required>
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={pwForm.current}
                  onChange={(e) => { setPwSuccess(false); setPwForm((f) => ({ ...f, current: e.target.value })) }}
                  required
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('fields.newPassword')} hint={t('fields.newPasswordHint')} required>
                  <input
                    className="input"
                    type="password"
                    autoComplete="new-password"
                    value={pwForm.next}
                    onChange={(e) => { setPwSuccess(false); setPwForm((f) => ({ ...f, next: e.target.value })) }}
                    required
                  />
                </Field>
                <Field label={t('fields.confirmPassword')} required>
                  <input
                    className="input"
                    type="password"
                    autoComplete="new-password"
                    value={pwForm.confirm}
                    onChange={(e) => { setPwSuccess(false); setPwForm((f) => ({ ...f, confirm: e.target.value })) }}
                    required
                  />
                </Field>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={pwSaving || !pwForm.current || !pwForm.next || !pwForm.confirm}
                  className="btn-primary"
                >
                  {pwSaving ? t('crud.saving') : t('pages.profile.updatePassword')}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
