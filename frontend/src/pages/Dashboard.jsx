import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  BadgeCheck,
  BookOpen,
  Building2,
  ClipboardList,
  FileText,
  GraduationCap,
  Inbox,
  Landmark,
  Lightbulb,
  ListChecks,
  Loader2,
  School,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import StatCard from '../components/StatCard'

// Role-specific dashboards (roadmap Phase 3): the primary role selects the
// variant. Backend stats are already org-scoped (OrgScopeService), so each
// variant only changes what is emphasized and which actions are surfaced.
const ROLE_KEYS = {
  'University Admin': 'university',
  'Faculty Admin': 'faculty',
  'Department Admin': 'department',
  'Teaching Administration': 'teaching',
  'Supervisor Teacher': 'teacher',
}

const ROLE_CONFIG = {
  university: {
    icon: Landmark,
    titleKey: 'dash.roles.university.title',
    subtitleKey: 'dash.roles.university.subtitle',
    descKey: 'dash.roles.university.desc',
    scopeKey: 'dash.roles.university.scope',
    cards: [
      'students',
      'programs',
      'supervisors',
      'defenses',
      'suggestions',
      'proposals',
      'progressPending',
      'documents',
      'defensesCompleted',
      'checklists',
      'graduated',
      'active',
    ],
    org: ['university', 'faculty', 'department'],
    links: [
      { to: '/universities', label: 'nav.universities', perm: 'university.view', icon: Building2 },
      { to: '/students', label: 'nav.students', perm: 'student.view', icon: Users },
      { to: '/reports', label: 'nav.reports', perm: 'report.view', icon: FileText },
      { to: '/users', label: 'nav.users', perm: 'user.view', icon: UserCheck },
    ],
  },
  faculty: {
    icon: Building2,
    titleKey: 'dash.roles.faculty.title',
    subtitleKey: 'dash.roles.faculty.subtitle',
    descKey: 'dash.roles.faculty.desc',
    scopeKey: 'dash.roles.faculty.scope',
    cards: ['programs', 'students', 'supervisors', 'defenses', 'progressPending', 'documents'],
    org: ['faculty', 'department'],
    links: [
      { to: '/faculties', label: 'nav.faculties', perm: 'faculty.view', icon: Building2 },
      { to: '/departments', label: 'nav.departments', perm: 'department.view', icon: School },
      { to: '/students', label: 'nav.students', perm: 'student.view', icon: Users },
      { to: '/reports', label: 'nav.reports', perm: 'report.view', icon: FileText },
    ],
  },
  department: {
    icon: School,
    titleKey: 'dash.roles.department.title',
    subtitleKey: 'dash.roles.department.subtitle',
    descKey: 'dash.roles.department.desc',
    scopeKey: 'dash.roles.department.scope',
    cards: ['programs', 'students', 'proposals', 'defenses', 'progressPending', 'checklists'],
    org: ['department'],
    links: [
      { to: '/departments', label: 'nav.departments', perm: 'department.view', icon: School },
      { to: '/students', label: 'nav.students', perm: 'student.view', icon: Users },
      { to: '/proposals', label: 'nav.proposals', perm: 'proposal.view', icon: FileText },
      { to: '/defense-evaluations', label: 'nav.defenseEvaluations', perm: 'evaluation.view', icon: Award },
      { to: '/reports', label: 'nav.reports', perm: 'report.view', icon: ListChecks },
    ],
  },
  teaching: {
    icon: ClipboardList,
    titleKey: 'dash.roles.teaching.title',
    subtitleKey: 'dash.roles.teaching.subtitle',
    descKey: 'dash.roles.teaching.desc',
    scopeKey: 'dash.roles.teaching.scope',
    cards: ['students', 'programs', 'proposals', 'progressPending', 'defensesPending', 'checklists'],
    org: ['department'],
    links: [
      { to: '/students', label: 'nav.students', perm: 'student.view', icon: Users },
      { to: '/student-programs', label: 'nav.studentPrograms', perm: 'student-program.view', icon: GraduationCap },
      { to: '/proposals', label: 'nav.proposals', perm: 'proposal.view', icon: FileText },
      { to: '/defense-evaluations', label: 'nav.defenseEvaluations', perm: 'evaluation.view', icon: Award },
      { to: '/reports', label: 'nav.reports', perm: 'report.view', icon: ListChecks },
    ],
  },
  teacher: {
    icon: GraduationCap,
    titleKey: 'dash.roles.teacher.title',
    subtitleKey: 'dash.roles.teacher.subtitle',
    descKey: 'dash.roles.teacher.desc',
    scopeKey: 'dash.roles.teacher.scope',
    cards: ['programsActive', 'students', 'suggestions', 'progressPending', 'defensesCompleted'],
    org: [],
    links: [
      { to: '/suggestion-forms', label: 'nav.suggestionForms', perm: 'suggestion.view', icon: Lightbulb },
      { to: '/proposals', label: 'nav.proposals', perm: 'proposal.view', icon: FileText },
      { to: '/progress-reports', label: 'nav.progressReports', perm: 'progress-report.view', icon: TrendingUp },
      { to: '/defense-evaluations', label: 'nav.defenseEvaluations', perm: 'evaluation.view', icon: Award },
      { to: '/committees', label: 'nav.committees', perm: 'committee.view', icon: Users },
    ],
  },
}

// Org counts shown in the "Organization" strip. Fetches are permission-gated,
// so lower roles only see the levels they can actually view.
const ORG_FETCHES = [
  { key: 'university', perm: 'university.view', path: '/universities?per_page=1', icon: Landmark },
  { key: 'faculty', perm: 'faculty.view', path: '/faculties?per_page=1', icon: Building2 },
  { key: 'department', perm: 'department.view', path: '/departments?per_page=1', icon: School },
]

const ORG_LABELS = {
  university: 'dash.orgUniversities',
  faculty: 'dash.orgFaculties',
  department: 'dash.orgDepartments',
}

// Stat card definitions per key — all values come from /reports/dashboard,
// which is already scoped to the current user's organization.
function buildCard(key, d, t) {
  switch (key) {
    case 'students':
      return { key, icon: Users, label: t('dash.students'), value: d.students.total, accent: 'brand' }
    case 'programs':
      return {
        key,
        icon: ClipboardList,
        label: t('dash.programs'),
        value: d.programs.total,
        hint: `${d.programs.active} ${t('dash.programsActive')}`,
        accent: 'emerald',
      }
    case 'programsActive':
      return {
        key,
        icon: ClipboardList,
        label: t('dash.programsActive'),
        value: d.programs.active,
        hint: `${d.programs.graduated} ${t('dash.programsGraduated')}`,
        accent: 'emerald',
      }
    case 'supervisors':
      return { key, icon: GraduationCap, label: t('dash.supervisors'), value: d.supervisors.total, accent: 'sky' }
    case 'defenses':
      return { key, icon: Award, label: t('dash.defenses'), value: d.defenses.total, accent: 'violet' }
    case 'defensesPending':
      return {
        key,
        icon: Award,
        label: t('dash.defenses'),
        value: d.defenses.pending,
        hint: `${d.defenses.completed} ${t('dash.defensesCompleted')}`,
        accent: 'amber',
      }
    case 'defensesCompleted':
      return {
        key,
        icon: UserCheck,
        label: t('dash.defensesCompleted'),
        value: d.defenses.completed,
        hint:
          d.defenses.average_total_score !== null
            ? `${t('dash.defensesAvg')}: ${d.defenses.average_total_score}`
            : undefined,
        accent: 'violet',
      }
    case 'suggestions':
      return {
        key,
        icon: BadgeCheck,
        label: t('dash.suggestions'),
        value: d.suggestions.total,
        hint: `${d.suggestions.approved} ${t('dash.suggestionsApproved')}`,
        accent: 'emerald',
      }
    case 'proposals':
      return { key, icon: FileText, label: t('dash.proposals'), value: d.proposals.total, accent: 'amber' }
    case 'progressPending':
      return {
        key,
        icon: TrendingUp,
        label: t('dash.progressPending'),
        value: d.progress_reports.pending,
        hint: `${d.progress_reports.total} ${t('nav.progressReports')}`,
        accent: 'rose',
      }
    case 'documents':
      return {
        key,
        icon: Inbox,
        label: t('dash.documents'),
        value: d.documents.total,
        hint: `${d.documents.approved} ${t('dash.documentsApproved')}`,
        accent: 'sky',
      }
    case 'checklists':
      return {
        key,
        icon: ListChecks,
        label: t('dash.checklists'),
        value: d.checklists.total,
        hint: `${d.checklists.completed} ${t('dash.checklistsCompleted')}`,
        accent: 'amber',
      }
    case 'graduated':
      return { key, icon: GraduationCap, label: t('dash.programsGraduated'), value: d.programs.graduated, accent: 'emerald' }
    case 'active':
      return { key, icon: TrendingUp, label: t('dash.programsActive'), value: d.programs.active, accent: 'brand' }
    default:
      return null
  }
}

// Research lifecycle funnel: suggestion → proposal → progress → defense → documents.
const PIPELINE_STEPS = [
  { key: 'suggestion', labelKey: 'dash.pipelineSuggestion', value: (d) => d.suggestions.total, icon: Lightbulb, color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400', glow: 'from-emerald-500/25 to-teal-400/15' },
  { key: 'proposal', labelKey: 'dash.pipelineProposal', value: (d) => d.proposals.total, icon: FileText, color: 'bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400', glow: 'from-sky-500/25 to-cyan-400/15' },
  { key: 'progress', labelKey: 'dash.pipelineProgress', value: (d) => d.progress_reports.total, icon: TrendingUp, color: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400', glow: 'from-amber-500/25 to-orange-400/15' },
  { key: 'defense', labelKey: 'dash.pipelineDefense', value: (d) => d.defenses.total, icon: Award, color: 'bg-violet-100 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400', glow: 'from-violet-500/25 to-fuchsia-400/15' },
  { key: 'document', labelKey: 'dash.pipelineDocument', value: (d) => d.documents.total, icon: BookOpen, color: 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400', glow: 'from-rose-500/25 to-pink-400/15' },
]

export default function Dashboard() {
  const { user, roles, hasPermission } = useAuth()
  const { t } = useLanguage()
  const [data, setData] = useState(null)
  const [org, setOrg] = useState({})
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const roleKey = ROLE_KEYS[roles[0]] ?? 'university'
  const cfg = ROLE_CONFIG[roleKey]

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    const fetches = [
      api('/reports/dashboard'),
      ...ORG_FETCHES.filter((f) => hasPermission(f.perm)).map((f) =>
        api(f.path)
          .then((res) => [f.key, res.data.total])
          .catch(() => null),
      ),
    ]
    Promise.all(fetches)
      .then(([dash, ...orgEntries]) => {
        setData(dash.data)
        setOrg(Object.fromEntries(orgEntries.filter(Boolean)))
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [hasPermission])

  useEffect(load, [load])

  const hour = new Date().getHours()
  const greetingKey = hour < 12 ? 'dash.greetingMorning' : hour < 18 ? 'dash.greetingAfternoon' : 'dash.greetingEvening'

  const cards = data ? cfg.cards.map((k) => buildCard(k, data, t)).filter(Boolean) : []
  const links = cfg.links.filter((l) => hasPermission(l.perm))
  const pipeline = data
    ? PIPELINE_STEPS.map((s) => ({ ...s, label: t(s.labelKey), value: s.value(data) }))
    : []

  const programStatus = data
    ? [
        { label: t('dash.programsActive'), value: data.programs.active, color: 'bg-emerald-500' },
        { label: t('dash.programsGraduated'), value: data.programs.graduated, color: 'bg-brand-500' },
        { label: t('dash.programsSuspended'), value: data.programs.suspended, color: 'bg-amber-500' },
        { label: t('dash.programsWithdrawn'), value: data.programs.withdrawn, color: 'bg-rose-500' },
      ]
    : []
  const totalPrograms = programStatus.reduce((sum, s) => sum + s.value, 0)

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t(cfg.titleKey)}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(cfg.subtitleKey)}</p>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t(greetingKey)}, <span className="font-semibold text-slate-800 dark:text-slate-100">{user?.username}</span>
          {roles[0] ? (
            <span className="badge ms-2 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
              {roles[0]}
            </span>
          ) : null}
        </p>
      </div>

      {loading && (
        <div className="card flex items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          {t('common.loading')}
        </div>
      )}

      {error && (
        <div className="card flex flex-col items-center gap-3 py-16">
          <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
          <button onClick={load} className="btn-ghost">
            {t('common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* Role context */}
          <div
            className="card-entrance relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-r from-brand-50 via-white to-white p-6 dark:border-brand-900 dark:from-brand-950/40 dark:via-slate-900 dark:to-slate-900"
            style={{ animationDelay: '200ms' }}
          >
            <div className="flex flex-wrap items-center gap-5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/25">
                <cfg.icon className="h-7 w-7" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t(cfg.titleKey)}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(cfg.descKey)}</p>
              </div>
              <span className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-700 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300">
                {t(cfg.scopeKey)}
              </span>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(({ key, ...card }, i) => (
              <StatCard key={key} {...card} delay={260 + i * 60} />
            ))}
          </div>

          {/* Organization structure */}
          {cfg.org.filter((k) => org[k] !== undefined).length > 0 && (
            <div className="card p-6">
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('dash.orgStructure')}</h2>
              <div className="mt-4 flex flex-wrap gap-4">
                {cfg.org.map((key, i) => {
                  const f = ORG_FETCHES.find((o) => o.key === key)
                  if (!f || org[key] === undefined) return null
                  const Icon = f.icon
                  return (
                    <div
                      key={key}
                      className="card-entrance flex min-w-40 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60"
                      style={{ animationDelay: `${500 + i * 60}ms` }}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm dark:bg-slate-700 dark:text-brand-300">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t(ORG_LABELS[key])}</p>
                        <p className="text-xl font-bold leading-tight text-slate-900 tabular-nums dark:text-white">
                          {org[key]}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Research pipeline */}
          <div className="card p-6">
            <div>
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('dash.pipeline')}</h2>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('dash.pipelineHint')}</p>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {pipeline.map((s, i) => (
                <div
                  key={s.key}
                  className="card-entrance group flex flex-col items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-5 text-center dark:border-slate-800 dark:bg-slate-800/40"
                  style={{ animationDelay: `${550 + i * 70}ms` }}
                >
                  <span className="relative">
                    <span
                      aria-hidden
                      className={`absolute -inset-1 rounded-2xl bg-gradient-to-br blur-md opacity-0 transition-opacity duration-500 group-hover:opacity-100 ${s.glow}`}
                    />
                    <span className={`relative flex h-11 w-11 items-center justify-center rounded-xl ${s.color}`}>
                      <s.icon className="h-5.5 w-5.5" />
                    </span>
                  </span>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums dark:text-white">{s.value}</p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Program status distribution */}
          <div className="card p-6">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('dash.programStatus')}</h2>
            {totalPrograms > 0 ? (
              <>
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  {programStatus.map(
                    (s) =>
                      s.value > 0 && (
                        <div
                          key={s.label}
                          className={`${s.color} transition-all duration-500`}
                          style={{ width: `${(s.value / totalPrograms) * 100}%` }}
                          title={`${s.label}: ${s.value}`}
                        />
                      ),
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                  {programStatus.map((s) => (
                    <div key={s.label} className="flex items-center gap-2 text-sm">
                      <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                      <span className="text-slate-600 dark:text-slate-300">{s.label}</span>
                      <span className="font-semibold text-slate-900 tabular-nums dark:text-white">{s.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">{t('dash.noData')}</p>
            )}
          </div>

          {/* Quick links */}
          {links.length > 0 && (
            <div>
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('dash.quickLinks')}</h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {links.map((l, i) => (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="card-entrance card card-hover group flex items-center gap-3 p-4"
                    style={{ animationDelay: `${750 + i * 50}ms` }}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-950/60 dark:text-brand-300">
                      <l.icon className="h-5 w-5" />
                    </span>
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{t(l.label)}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
