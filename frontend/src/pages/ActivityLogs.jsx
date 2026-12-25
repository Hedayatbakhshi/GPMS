import { useEffect, useState } from 'react'
import { ScrollText, Search, UserRound } from 'lucide-react'
import { api } from '../api/client'
import { useCrud } from '../hooks/useCrud'
import { useLanguage } from '../context/LanguageContext'
import DataTable from '../components/DataTable'
import { PageHeader } from '../components/ui'
import { Combobox } from '../components/ui/combobox'

/** Pretty-print an action code: "student.update" → "student · update". */
function actionParts(action) {
  const [module, op] = String(action ?? '').split('.')
  return { module: module || '—', op: op || '' }
}

/**
 * Translate an action code's module and operation parts.
 */
export function translateAction(action, t) {
  if (!action) return '—'
  const segments = action.split('.')
  const op = segments[segments.length - 1]
  const middle = segments.length > 2 ? segments[segments.length - 2] : ''
  const module = segments.length > 2 ? segments[0] : segments.slice(0, -1).join('.')
  const modKey = `activity.mod.${module}`
  const opKey = `activity.op.${middle ? `${middle}-` : ''}${op}`
  const modLabel = t(modKey) !== modKey ? t(modKey) : module
  const opLabel = t(opKey) !== opKey ? t(opKey) : `${middle ? `${middle} ` : ''}${op}`
  return { module: modLabel, op: opLabel }
}

/**
 * Map an action code + raw English description to a translated description.
 * The backend stores English strings; this helper extracts the entity name
 * from the description and wraps it in the correct translation key.
 */
export function translateDescription(action, description, t) {
  if (!action || !description) return description ?? '—'
  // Actions can have three segments (e.g. "committee.decision.delete") — the op
  // is the LAST segment and everything before it is the module, so a decision's
  // update/delete is not misread as another "opinion/decision was recorded".
  const dot = action.lastIndexOf('.')
  const module = dot === -1 ? action : action.slice(0, dot)
  const op = dot === -1 ? '' : action.slice(dot + 1)

  // Special cases — actions whose description doesn't follow the "verb entity" pattern
  const SPECIAL = {
    'auth.login': (d) => {
      const m = d.match(/User (.+) logged in/)
      return t('activity.desc.logged_in').replace('{entity}', m ? m[1] : d)
    },
    'auth.logout': (d) => {
      const m = d.match(/User (.+) logged out/)
      return t('activity.desc.logged_out').replace('{entity}', m ? m[1] : d)
    },
    'auth.login-failed': (d) => {
      if (d.includes('account inactive')) {
        const m = d.match(/Login denied for (.+):/)
        return t('activity.desc.login_denied').replace('{entity}', m ? m[1] : d)
      }
      const m = d.match(/Failed login for (.+)/)
      return t('activity.desc.failed_login').replace('{entity}', m ? m[1] : d)
    },
    // Self-service password change (POST /auth/password): the account changed
    // its OWN password — distinct from the admin-driven user.change-password,
    // whose description names a target user instead.
    'auth.change-password': (d) => {
      const m = d.match(/User (.+) changed their password/)
      return t('activity.desc.password_changed').replace('{entity}', m ? m[1] : d)
    },
    'auth.change-password-failed': (d) => {
      const m = d.match(/Failed password change for (.+)/)
      return t('activity.desc.password_change_failed').replace('{entity}', m ? m[1] : d)
    },
    'user.change-password': (d) => {
      const m = d.match(/Changed password for user (.+)/)
      return t('activity.desc.changed').replace('{entity}', t('activity.entity.user_password')) + (m ? `: ${m[1]}` : '')
    },
    // The approval row's description is status-shaped, not "verb entity" —
    // render it like the other status rows instead of "Created document approval".
    'document-approval.create': (d) => {
      const m = d.match(/status: (.+)$/i)
      return m
        ? t('activity.desc.status').replace('{entity}', t('activity.entity.approval')).replace('{status}', m[1])
        : d
    },
    // Account-administration rows carry the target username in the
    // description; pass it through as {entity} like the auth handlers do.
    'user.disable': (d) => {
      const m = d.match(/Disabled user (.+)/)
      return t('activity.desc.disabled').replace('{entity}', m ? m[1] : d)
    },
    'user.enable': (d) => {
      const m = d.match(/Enabled user (.+)/)
      return t('activity.desc.enabled').replace('{entity}', m ? m[1] : d)
    },
    'user.assign-organization': (d) => {
      const m = d.match(/Assigned organizational scope (.+) to user (.+)/)
      return t('activity.desc.org_assigned')
        .replace('{scope}', m ? m[1] : '—')
        .replace('{entity}', m ? m[2] : d)
    },
    'user.remove-organization': (d) => {
      const m = d.match(/Removed organizational scope from user (.+)/)
      return t('activity.desc.org_removed').replace('{entity}', m ? m[1] : d)
    },
    'user.force-sign-out': (d) => {
      const m = d.match(/Force-signed-out user (.+) \((\d+) session/)
      return t('activity.desc.force_signed_out')
        .replace('{entity}', m ? m[1] : d)
        .replace('{sessions}', m ? m[2] : '0')
    },
    'user.link-supervisor-teacher': (d) => {
      const m = d.match(/Linked user (.+) to supervisor teacher (\d+)/)
      return t('activity.desc.teacher_linked')
        .replace('{entity}', m ? m[1] : d)
        .replace('{id}', m ? m[2] : '—')
    },
    'user.unlink-supervisor-teacher': (d) => {
      const m = d.match(/Unlinked user (.+)/)
      return t('activity.desc.teacher_unlinked').replace('{entity}', m ? m[1] : d)
    },
    'participants.add': (d) => {
      const m = d.match(/Added participant (.+)/)
      return t('activity.desc.added').replace('{entity}', m ? m[1] : d)
    },
    // "Confirmation: confirmed" — not the usual "X status: Y" shape.
    'participants.update': (d) => {
      const m = d.match(/Confirmation: (.+)$/i)
      return m
        ? t('activity.desc.status').replace('{entity}', t('activity.entity.participant')).replace('{status}', m[1])
        : d
    },
    // "Attached defense referee" — the referee, not the evaluation, is the thing.
    'defense-evaluation.referee': (_d) =>
      t('activity.desc.attached').replace('{entity}', t('activity.entity.defense_referee')),
    // "Recorded fee payment" / "Deleted fee payment" — sentence-shaped rows
    // whose verb is about the payment, not the fee entity.
    'fee.payment': (_d) => t('activity.desc.fee_payment_recorded'),
    'fee.payment-delete': (_d) => t('activity.desc.fee_payment_deleted'),
    // "Scored criterion #1" — the criterion was scored, not the evaluation.
    'defense-evaluation.score': (_d) =>
      t('activity.desc.scored').replace('{entity}', t('activity.entity.criterion')),
    // Role/permission assignment rows name the thing being assigned, not the
    // account — module-based entities would read "Assigned user" / "Removed role".
    'user.assign-role': (_d) => t('activity.desc.assigned').replace('{entity}', t('activity.entity.role')),
    'user.remove-role': (_d) => t('activity.desc.removed').replace('{entity}', t('activity.entity.role')),
    'role.assign-permission': (_d) => t('activity.desc.assigned').replace('{entity}', t('activity.entity.permission')),
    'role.remove-permission': (_d) => t('activity.desc.removed').replace('{entity}', t('activity.entity.permission')),
    // The logged sentences use their own verbs — keep them.
    'receiving-document.create': (_d) => t('activity.desc.received').replace('{entity}', t('activity.entity.receiving_document')),
    'student-program.create': (_d) => t('activity.desc.enrolled').replace('{entity}', t('activity.entity.student')),
  }
  if (SPECIAL[action]) return SPECIAL[action](description)

  // Status-style descriptions: "Defense status: completed", "Checklist status: pending", etc.
  const STATUS_RE = /^(.+) status: (.+)$/i
  const statusMatch = description.match(STATUS_RE)
  if (statusMatch) {
    // Action modules don't always match entity key names ("verification" logs
    // about the verification *form*, "participants" about participant rows).
    const ENTITY_ALIASES = { verification: 'verification_form', participants: 'participant_table' }
    const entityKey = `activity.entity.${(ENTITY_ALIASES[module] ?? module).replace(/-/g, '_')}`
    const STATUS_KEYS = {
      draft: 'fields.statusDraft',
      submitted: 'fields.statusSubmitted',
      under_review: 'fields.statusUnderReview',
      approved: 'fields.statusApproved',
      rejected: 'fields.statusRejected',
      pending: 'fields.statusPending',
      verified: 'fields.statusVerified',
      completed: 'fields.statusCompleted',
      confirmed: 'fields.statusConfirmed',
      not_confirmed: 'fields.statusNotConfirmed',
    }
    const statusKey = STATUS_KEYS[statusMatch[2]]
    const entityLabel = t(entityKey) !== entityKey ? t(entityKey) : statusMatch[1]
    return t('activity.desc.status')
      .replace('{entity}', entityLabel)
      .replace('{status}', statusKey ? t(statusKey) : statusMatch[2])
  }

  // Operation → translation key mapping
  const OP_MAP = {
    'create': 'activity.desc.created',
    'update': 'activity.desc.updated',
    'delete': 'activity.desc.deleted',
    'upload': 'activity.desc.uploaded',
    'score': 'activity.desc.scored',
    'complete': 'activity.desc.completed',
    'decision': 'activity.desc.recorded',
    'opinion': 'activity.desc.recorded',
    'answer': 'activity.desc.answered',
    'assign-role': 'activity.desc.assigned',
    'remove-role': 'activity.desc.removed',
    'assign-permission': 'activity.desc.assigned',
    'remove-permission': 'activity.desc.removed',
    'member-add': 'activity.desc.added',
    'member-remove': 'activity.desc.removed',
    'referee-add': 'activity.desc.added',
    'referee-remove': 'activity.desc.removed',
    'referee': 'activity.desc.attached',
    'librarian-add': 'activity.desc.added',
    'librarian-remove': 'activity.desc.removed',
    'table-create': 'activity.desc.created',
    // Thesis scores have their own sentence ("Thesis scores submitted").
    // Everything else above covers the last-segment ops the backend logs;
    // account/member actions are handled by SPECIAL below the map.
    'thesis-score': 'activity.desc.thesis_score_recorded',
  }

  const descKey = OP_MAP[op]
  if (descKey) {
    // Same aliasing as the status branch: the module in the action code is not
    // always the singular entity the translations are keyed by.
    const ENTITY_ALIASES = { verification: 'verification_form', participants: 'participant_table' }
    const entityKey = `activity.entity.${(ENTITY_ALIASES[module] ?? module).replace(/-/g, '_')}`
    // Use the entity key if it exists, otherwise extract from the description
    const entityName = t(entityKey) !== entityKey ? t(entityKey) : description.replace(/^(Created|Updated|Deleted|Submitted|Uploaded|Received|Changed|Assigned|Removed|Added|Recorded|Answered|Completed|Scored|Attached|Enrolled|Registered)\s+/, '').trim()
    return t(descKey).replace('{entity}', entityName)
  }

  // Fallback — return original English description
  return description
}

function ActionBadge({ action }) {
  const { t } = useLanguage()
  const { module, op } = translateAction(action, t)
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="badge bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">{module}</span>
      <span className="badge bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">{op}</span>
    </span>
  )
}

function TimeCell({ value }) {
  const { formatDate } = useLanguage()
  if (!value) return <span className="text-slate-400">—</span>
  const d = new Date(value)
  return (
    <div className="leading-tight">
      <p className="text-sm text-slate-700 dark:text-neutral-200">{formatDate(d)}</p>
      <p className="text-xs text-slate-500 dark:text-neutral-500">{d.toLocaleTimeString()}</p>
    </div>
  )
}

export default function ActivityLogs() {
  const { t } = useLanguage()
  const crud = useCrud('/activity-logs', { searchable: true, perPage: 20 })
  const [actions, setActions] = useState([])

  // True when the search box or the action filter is active — the empty
  // state then offers a one-click "clear filters" reset.
  const hasActiveFilters = crud.search !== '' || (crud.filters.action ?? '') !== ''

  // Distinct action codes for the filter dropdown.
  useEffect(() => {
    api('/activity-logs/actions')
      .then((res) => setActions(res.data ?? []))
      .catch(() => {})
  }, [])

  const columns = [
    {
      key: 'logged_at',
      header: t('fields.loggedAt'),
      className: 'text-center',
      render: (row) => <TimeCell value={row.logged_at} />,
      sortable: true,
      sortValue: (row) => row.logged_at ?? '',
    },
    {
      key: 'user',
      header: t('fields.user'),
      className: 'text-center',
      render: (row) =>
        row.user ? (
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300">
              <UserRound className="h-4 w-4" />
            </span>
            <span className="text-sm font-medium text-slate-800 dark:text-neutral-100">{row.user.username}</span>
          </div>
        ) : (
          <span className="text-xs text-slate-500 dark:text-neutral-500">{t('activity.system')}</span>
        ),
      sortable: true,
      sortValue: (row) => row.user?.username ?? '',
    },
    {
      key: 'action',
      header: t('fields.action'),
      className: 'text-center',
      render: (row) => <ActionBadge action={row.action} />,
      sortable: true,
      sortValue: (row) => row.action ?? '',
    },
    {
      key: 'affected_record',
      header: t('fields.affectedRecord'),
      className: 'text-center',
      render: (row) => (
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
          {row.affected_record ?? '—'}
        </code>
      ),
      sortable: true,
      sortValue: (row) => row.affected_record ?? '',
    },
    {
      key: 'ip_address',
      header: t('fields.ipAddress'),
      className: 'text-center',
      render: (row) => (
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
          {row.ip_address ?? '—'}
        </code>
      ),
      sortable: true,
      sortValue: (row) => row.ip_address ?? '',
    },
    {
      key: 'description',
      header: t('fields.description'),
      className: 'text-center',
      render: (row) => <span className="text-sm text-slate-600 dark:text-neutral-300">{translateDescription(row.action, row.description, t)}</span>,
    },
  ]

  return (
    <div>
      <PageHeader title={t('pages.activityLogs.title')} subtitle={t('pages.activityLogs.subtitle')} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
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
        <div className="w-48">
          <Combobox
            options={[
              { value: '', label: t('activity.allActions') },
              ...actions.map((a) => ({ value: a, label: a })),
            ]}
            value={crud.filters.action ?? ''}
            onChange={(v) => crud.setFilter('action', v)}
            placeholder={t('activity.allActions')}
            searchPlaceholder={t('crud.search')}
            emptyMessage={t('crud.noResults')}
            aria-label={t('fields.action')}
          />
        </div>
      </div>

      <DataTable
        sticky
        tableId="activity-logs"
        columns={columns}
        rows={crud.rows}
        meta={crud.meta}
        loading={crud.loading}
        refreshing={crud.refreshing}
        error={crud.error}
        onRetry={crud.reload}
        onPage={crud.goToPage}
        onSort={crud.setSort}
        filtered={hasActiveFilters}
        emptyHint={hasActiveFilters ? undefined : t('activity.emptyHint')}
        emptyAction={
          hasActiveFilters
            ? {
                label: t('crud.clearFilters'),
                onClick: () => {
                  crud.setSearch('')
                  crud.setFilter('action', '')
                },
              }
            : undefined
        }
      />

      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-500">
        <ScrollText className="h-3.5 w-3.5" />
        {t('activity.readOnly')}
      </p>
    </div>
  )
}
