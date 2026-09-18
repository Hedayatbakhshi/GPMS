import { useRef, useState } from 'react'
import { Building2, Camera, Loader2, Mail, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { api, apiUpload } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { PageHeader, StatusBadge } from '../components/ui'

/**
 * My profile — the signed-in user's own record.
 *
 * Read-only apart from the avatar: the API exposes /auth/me (username, email,
 * status, organization, roles, permissions) and /auth/avatar only, so there is
 * no self-service name/email edit to offer here. Everything shown comes from
 * the session user in AuthContext, which keeps it in step with the header.
 */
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

  const details = [
    { icon: UserRound, label: t('fields.username'), value: user?.username },
    { icon: Mail, label: t('fields.email'), value: user?.email },
    { icon: Building2, label: t('fields.organization'), value: user?.organization?.name },
  ]

  return (
    <div>
      <PageHeader title={t('pages.profile.title')} subtitle={t('pages.profile.subtitle')} />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Identity */}
        <div className="card flex flex-col items-center gap-3 p-6 text-center">
          <span className="relative">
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

          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900 dark:text-white">{user?.username}</p>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-neutral-400">
              {user?.organization?.name || t('common.role')}
            </p>
          </div>

          {roles.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1">
              {roles.map((role) => (
                <span key={role} className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  {tRole(role)}
                </span>
              ))}
            </div>
          )}

          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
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
          <p className="text-[11px] text-slate-400 dark:text-neutral-500">{t('pages.profile.avatarHint')}</p>

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp,image/jpg"
            className="hidden"
            onChange={handlePick}
          />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-2">
          {/* Account details */}
          <div className="card p-5">
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('pages.profile.details')}</h2>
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

          {/* Access */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('fields.roles')}</h2>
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
      </div>
    </div>
  )
}
