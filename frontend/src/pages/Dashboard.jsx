import {useCallback, useEffect, useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {
    Award,
    BadgeCheck,
    Building2,
    CalendarRange,
    ClipboardList,
    FileText,
    GraduationCap,
    Inbox,
    Landmark,
    Lightbulb,
    ListChecks,
    School,
    TrendingUp,
    UserCheck,
    Users,
} from 'lucide-react'
import {api, SESSION_CLEAR_EVENT} from '../api/client'
import {useAuth} from '../context/AuthContext'
import {useLanguage} from '../context/LanguageContext'
import StatCard from '../components/StatCard'
import WheelDatePicker from '../components/WheelDatePicker'

import {SkeletonPage} from '../components/Skeleton'

// Role-specific dashboards (roadmap Phase 3): the primary role selects the
// variant. Backend stats are already org-scoped (OrgScopeService), so each
// variant only changes what is emphasized and which actions are surfaced.
const ROLE_KEYS = {
    'Super Admin': 'university',
    'University System Admin': 'university',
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
            // Universities management is Super Admin only (see components/nav.js).
            {to: '/universities', label: 'nav.universities', perm: 'system.admin', icon: Building2},
            {to: '/students', label: 'nav.students', perm: 'student.view', icon: Users},
            {to: '/users', label: 'nav.users', perm: 'user.view', icon: UserCheck},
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
            {to: '/faculties', label: 'nav.faculties', perm: 'faculty.view', icon: Building2},
            {to: '/departments', label: 'nav.departments', perm: 'department.view', icon: School},
            {to: '/students', label: 'nav.students', perm: 'student.view', icon: Users},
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
            {to: '/departments', label: 'nav.departments', perm: 'department.view', icon: School},
            {to: '/students', label: 'nav.students', perm: 'student.view', icon: Users},
            {to: '/proposals', label: 'nav.proposals', perm: 'proposal.view', icon: FileText},
            {to: '/defense-evaluations', label: 'nav.defenseEvaluations', perm: 'evaluation.view', icon: Award},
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
            {to: '/students', label: 'nav.students', perm: 'student.view', icon: Users},
            {to: '/student-programs', label: 'nav.studentPrograms', perm: 'student-program.view', icon: GraduationCap},
            {to: '/proposals', label: 'nav.proposals', perm: 'proposal.view', icon: FileText},
            {to: '/defense-evaluations', label: 'nav.defenseEvaluations', perm: 'evaluation.view', icon: Award},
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
            {to: '/suggestion-forms', label: 'nav.suggestionForms', perm: 'suggestion.view', icon: Lightbulb},
            {to: '/proposals', label: 'nav.proposals', perm: 'proposal.view', icon: FileText},
            {to: '/progress-reports', label: 'nav.progressReports', perm: 'progress-report.view', icon: TrendingUp},
            {to: '/defense-evaluations', label: 'nav.defenseEvaluations', perm: 'evaluation.view', icon: Award},
            {to: '/committees', label: 'nav.committees', perm: 'committee.view', icon: Users},
        ],
    },
}

// Org counts shown in the "Organization" strip. Fetches are permission-gated,
// so lower roles only see the levels they can actually view. The university
// count is a system-level concept — it uses system.admin (Super Admin only),
// not university.view (which scoped admins hold for dropdown fetches).
const ORG_FETCHES = [
    {key: 'university', perm: 'system.admin', path: '/universities?per_page=1', icon: Landmark},
    {key: 'faculty', perm: 'faculty.view', path: '/faculties?per_page=1', icon: Building2},
    {key: 'department', perm: 'department.view', path: '/departments?per_page=1', icon: School},
]

const ORG_LABELS = {
    university: 'dash.orgUniversities',
    faculty: 'dash.orgFaculties',
    department: 'dash.orgDepartments',
}

// /dashboard responses (stats + org counts) are cached for the session,
// stale-while-revalidate style: returning to the dashboard paints the
// last-known stats instantly while the mount effect refreshes them in the
// background — the same behaviour the CRUD tables got from useCrud. Entries
// are keyed by the exact request URL (the date range) and never expire for
// display; the cache is only bounded by count.
const DASH_CACHE_MAX = 20
const _dashCache = new Map()

function rememberDash(url, value) {
    _dashCache.set(url, { ...value, ts: Date.now() })
    if (_dashCache.size > DASH_CACHE_MAX) {
        const oldest = _dashCache.keys().next().value
        if (oldest !== undefined) _dashCache.delete(oldest)
    }
}

// Stat card definitions per key — all values come from /dashboard,
// which is already scoped to the current user's organization.
function buildCard(key, d, t, fmt) {
    // `to` makes the card click-through — it navigates to the entity's list
    // page (the pages keep their own filters, so the count is just the entry).
    switch (key) {
        case 'students':
            return {
                key,
                icon: Users,
                label: t('dash.students'),
                value: d.students.total,
                accent: 'brand',
                to: '/students'
            }
        case 'programs':
            return {
                key,
                icon: ClipboardList,
                label: t('dash.programs'),
                value: d.programs.total,

                accent: 'emerald',
                to: '/student-programs',
            }
        case 'programsActive':
            return {
                key,
                icon: ClipboardList,
                label: t('dash.programsActive'),
                value: d.programs.active,

                accent: 'emerald',
                to: '/student-programs',
            }
        case 'supervisors':
            return {
                key,
                icon: GraduationCap,
                label: t('dash.supervisors'),
                value: d.supervisors.total,
                accent: 'sky',
                to: '/supervisor-teachers',
            }
        case 'defenses':
            return {
                key,
                icon: Award,
                label: t('dash.defenses'),
                value: d.defenses.total,
                accent: 'violet',
                to: '/defense-evaluations'
            }
        case 'defensesPending':
            return {
                key,
                icon: Award,
                label: t('dash.defenses'),
                value: d.defenses.pending,

                accent: 'amber',
                to: '/defense-evaluations',
            }
        case 'defensesCompleted':
            return {
                key,
                icon: UserCheck,
                label: t('dash.defensesCompleted'),
                value: d.defenses.completed,

                accent: 'violet',
                to: '/defense-evaluations',
            }
        case 'suggestions':
            return {
                key,
                icon: BadgeCheck,
                label: t('dash.suggestions'),
                value: d.suggestions.total,

                accent: 'emerald',
                to: '/suggestion-forms',
            }
        case 'proposals':
            return {
                key,
                icon: FileText,
                label: t('dash.proposals'),
                value: d.proposals.total,
                accent: 'amber',
                to: '/proposals'
            }
        case 'progressPending':
            return {
                key,
                icon: TrendingUp,
                label: t('dash.progressPending'),
                value: d.progress_reports.pending,

                accent: 'rose',
                to: '/progress-reports',
            }
        case 'documents':
            return {
                key,
                icon: Inbox,
                label: t('dash.documents'),
                value: d.documents.total,

                accent: 'sky',
                to: '/receiving-documents',
            }
        case 'checklists':
            return {
                key,
                icon: ListChecks,
                label: t('dash.checklists'),
                value: d.checklists.total,

                accent: 'amber',
                to: '/checklists',
            }
        case 'graduated':
            return {
                key,
                icon: GraduationCap,
                label: t('dash.programsGraduated'),
                value: d.programs.graduated,
                accent: 'emerald',
                to: '/student-programs',
            }
        case 'active':
            return {
                key,
                icon: TrendingUp,
                label: t('dash.programsActive'),
                value: d.programs.active,
                accent: 'brand',
                to: '/student-programs'
            }
        default:
            return null
    }
}

// Quick period presets for the dashboard date filter (rolling window).
const PERIOD_PRESETS = [
    {key: '7d', label: '7D', days: 7},
    {key: '30d', label: '30D', days: 30},
    {key: '90d', label: '90D', days: 90},
]

function fmtDate(d) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

export default function Dashboard() {
    const {user, roles, hasPermission, justLoggedIn} = useAuth()
    const {t, tRole, formatNumberLocale, formatDate} = useLanguage()
    // Seed the first paint from the session cache for the default range (no
    // from/to) so returning to the dashboard never flashes a full-page
    // skeleton; the mount effect below refreshes the stats in the background.
    const initialDash = _dashCache.get('/dashboard')
    const [data, setData] = useState(() => initialDash?.stats ?? null)
    const [org, setOrg] = useState(() => initialDash?.org ?? {})
    const [error, setError] = useState(null)
    const [loading, setLoading] = useState(() => !initialDash)
    // Optional created_at window (inclusive) that scopes every dashboard stat.
    const [range, setRange] = useState({from: '', to: ''})
    const [preset, setPreset] = useState('all') // '7d' | '30d' | '90d' | 'all' | 'custom'
    // Which wheel picker is open: 'from' | 'to' | null (iOS-style glass picker).
    const [picker, setPicker] = useState(null)
    const groupRef = useRef(null)
    const btnRefs = useRef({})
    const [tabBar, setTabBar] = useState({ left: 0, width: 0, visible: false })
    const [hoveredBtn, setHoveredBtn] = useState(null)

    const roleKey = ROLE_KEYS[roles[0]] ?? 'university'
    const cfg = ROLE_CONFIG[roleKey]

    const load = useCallback(() => {
        setError(null)
        const params = new URLSearchParams()
        if (range.from) params.set('from', range.from)
        if (range.to) params.set('to', range.to)
        const qs = params.toString()
        const url = `/dashboard${qs ? `?${qs}` : ''}`

        // Cached stats (any age) paint instantly — this is a background
        // refresh; a truly new request (first visit or a never-seen range)
        // shows the skeleton until it lands.
        const cached = _dashCache.get(url)
        if (cached) {
            setData(cached.stats)
            setOrg(cached.org)
            setLoading(false)
        } else {
            setLoading(true)
        }

        const fetches = [
            api(url),
            ...ORG_FETCHES.filter((f) => hasPermission(f.perm)).map((f) =>
                api(f.path)
                    .then((res) => [f.key, res.data.total])
                    .catch(() => null),
            ),
        ]
        Promise.all(fetches)
            .then(([dash, ...orgEntries]) => {
                const org = Object.fromEntries(orgEntries.filter(Boolean))
                rememberDash(url, { stats: dash.data, org })
                setData(dash.data)
                setOrg(org)
            })
            .catch((err) => {
                // Stale stats are better than an error flash when we already
                // have something cached to show.
                if (!cached) setError(err.message)
            })
            .finally(() => setLoading(false))
    }, [hasPermission, range.from, range.to])

    useEffect(load, [load])

    function applyPreset(key) {
        if (key === 'all') {
            setPreset('all')
            setRange({from: '', to: ''})
            return
        }
        const p = PERIOD_PRESETS.find((x) => x.key === key)
        if (!p) return
        setPreset(key)
        setRange({from: fmtDate(new Date(Date.now() - p.days * 86400000)), to: fmtDate(new Date())})
    }

    function toggleCustom() {
        if (preset === 'custom') {
            setPreset('all')
            setRange({from: '', to: ''})
        } else {
            setPreset('custom')
        }
    }

    function onCustomChange(field, value) {
        setRange((r) => ({...r, [field]: value}))
        setPreset('custom')
    }

    const hour = new Date().getHours()
    const greetingKey = hour < 12 ? 'dash.greetingMorning' : hour < 18 ? 'dash.greetingAfternoon' : 'dash.greetingEvening'

    const cards = data ? cfg.cards.map((k) => buildCard(k, data, t, formatNumberLocale)).filter(Boolean) : []
    const links = cfg.links.filter((l) => hasPermission(l.perm))

    // Track active/hovered period button for the gliding handlebar
    const updateBar = useCallback((key) => {
        const group = groupRef.current
        if (!group) return
        const btn = btnRefs.current[key]
        if (!btn) {
            setTabBar((b) => (b.visible ? { ...b, visible: false } : b))
            return
        }
        const gr = group.getBoundingClientRect()
        const br = btn.getBoundingClientRect()
        setTabBar({
            left: br.left - gr.left + group.scrollLeft,
            width: br.width,
            visible: true,
        })
    }, [])

    useEffect(() => {
        updateBar(hoveredBtn ?? (preset === 'custom' ? 'custom' : preset))
    }, [preset, hoveredBtn, updateBar])



    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="page-title">{t(cfg.titleKey)}</h1>
                    <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">{t(cfg.subtitleKey)}</p>
                </div>
            </div>

            {/* Period filter — glassy segmented presets + expandable custom range */}
            <div className="flex flex-wrap items-center gap-2">
                <div
                    ref={groupRef}
                    role="group"
                    aria-label={t('dash.periodLabel')}
                    className="relative inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-white/40 p-1 shadow-sm backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/40"
                >
                    <CalendarRange className="ms-2 me-1 h-4 w-4 shrink-0 text-slate-400"/>
                    {PERIOD_PRESETS.map((p) => (
                        <button
                            key={p.key}
                            ref={(el) => { btnRefs.current[p.key] = el }}
                            onClick={() => applyPreset(p.key)}
                            onMouseEnter={() => setHoveredBtn(p.key)}
                            onMouseLeave={() => setHoveredBtn(null)}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                preset === p.key
                                    ? 'text-brand-600 dark:text-brand-400'
                                    : 'text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                    <button
                        ref={(el) => { btnRefs.current['all'] = el }}
                        onClick={() => applyPreset('all')}
                        onMouseEnter={() => setHoveredBtn('all')}
                        onMouseLeave={() => setHoveredBtn(null)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            preset === 'all'
                                ? 'text-brand-600 dark:text-brand-400'
                                : 'text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                        }`}
                    >
                        {t('dash.periodAll')}
                    </button>
                    <button
                        ref={(el) => { btnRefs.current['custom'] = el }}
                        onClick={toggleCustom}
                        onMouseEnter={() => setHoveredBtn('custom')}
                        onMouseLeave={() => setHoveredBtn(null)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            preset === 'custom'
                                ? 'text-brand-600 dark:text-brand-400'
                                : 'text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                        }`}
                    >
                        {t('dash.periodCustom')}
                    </button>
                    {/* Gliding handlebar under the active button */}
                    <span
                        aria-hidden="true"
                        className="period-handlebar"
                        style={{
                            left: tabBar.left,
                            width: tabBar.width,
                            opacity: tabBar.visible ? 1 : 0,
                        }}
                    />
                </div>

                {/* Custom range — glass pill with from/to triggers that open the wheel picker */}
                {preset === 'custom' && (
                    <div
                        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/40 px-3 py-1.5 shadow-sm backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/40">
                        <button
                            onClick={() => setPicker('from')}
                            aria-label={t('dash.periodFrom')}
                            className="rounded-full px-2 py-0.5 text-sm font-medium text-slate-700 outline-none transition hover:bg-white/60 focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-neutral-200 dark:hover:bg-neutral-800/60"
                        >
                            {range.from ? formatDate(range.from) : t('dash.periodFrom')}
                        </button>
                        <span aria-hidden="true" className="text-slate-400">
              —
            </span>
                        <button
                            onClick={() => setPicker('to')}
                            aria-label={t('dash.periodTo')}
                            className="rounded-full px-2 py-0.5 text-sm font-medium text-slate-700 outline-none transition hover:bg-white/60 focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-neutral-200 dark:hover:bg-neutral-800/60"
                        >
                            {range.to ? formatDate(range.to) : t('dash.periodTo')}
                        </button>
                    </div>
                )}
            </div>

            {/* iOS-style glass wheel picker for the custom range */}
            <WheelDatePicker
                open={picker !== null}
                value={picker === 'from' ? range.from : range.to}
                onClose={() => setPicker(null)}
                onChange={(val) => picker && onCustomChange(picker, val)}
                labels={{
                    title: t('dash.periodPickerTitle'),
                    day: t('dash.periodPickerDay'),
                    month: t('dash.periodPickerMonth'),
                    year: t('dash.periodPickerYear'),
                    cancel: t('dash.periodPickerCancel'),
                    done: t('dash.periodPickerDone'),
                }}
            />

            {loading && <SkeletonPage/>}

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
                    {/* Stat cards — animate one grid row at a time (see .stat-grid
              in index.css), instead of every card popping individually. */}
                    <div className="stat-grid grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {cards.map(({key, ...card}) => (
                            <StatCard key={key} {...card} entrance={justLoggedIn} />
                        ))}
                    </div>

                    {/* Organization structure */}
                    {cfg.org.filter((k) => org[k] !== undefined).length > 0 && (
                        <div className="card p-6">
                            <h2 className="text-base font-semibold text-slate-800 dark:text-neutral-100">{t('dash.orgStructure')}</h2>
                            {/* Org counts rise as one group — a single row of pills (the
                  stagger is removed; see .org-strip in index.css). */}
                            <div className="org-strip mt-4 flex flex-wrap gap-4">
                                {cfg.org.map((key) => {
                                    const f = ORG_FETCHES.find((o) => o.key === key)
                                    if (!f || org[key] === undefined) return null
                                    const Icon = f.icon
                                    return (
                                        <div
                                            key={key}
                                            className="dashboard-card-entrance dash-card-hover relative flex min-w-40 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-neutral-700 dark:bg-neutral-800/60"
                                        >
                      <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm dark:bg-neutral-700 dark:text-brand-300">
                        <Icon className="h-4.5 w-4.5"/>
                      </span>
                                            <div>
                                                <p className="text-xs text-slate-600 dark:text-neutral-400">{t(ORG_LABELS[key])}</p>
                                                <p className="text-xl font-bold leading-tight text-slate-900 tabular-nums dark:text-white">
                                                    {formatNumberLocale(org[key])}
                                                </p>
                                            </div>
                                            <span aria-hidden className="dash-handlebar" />
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}

                    {/* Quick links */}
                    {links.length > 0 && (
                        <div className="card p-6">
                            <h2 className="text-base font-semibold text-slate-800 dark:text-neutral-100">{t('dash.quickLinks')}</h2>
                            {/* Quick links animate one grid row at a time (see
                  .quicklinks-grid in index.css). */}
                            <div className="mt-4">
                            <div
                                className="quicklinks-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                                {links.map((l) => (
                                    <Link
                                        key={l.to}
                                        to={l.to}
                                        className="dashboard-card-entrance dash-card-hover group relative flex items-center gap-3 p-4"
                                    >
                    <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-950/60 dark:text-brand-300">
                      <l.icon className="h-5 w-5"/>
                    </span>
                                        <span
                                            className="text-sm font-medium text-slate-700 dark:text-neutral-200">{t(l.label)}</span>
                                        <span aria-hidden className="dash-handlebar" />
                                    </Link>
                                ))}
                            </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    )
}

// Dashboard stats are user-scoped — clear the cache when the session ends so
// a different account signing in never sees the previous user's numbers.
if (typeof window !== 'undefined') {
    window.addEventListener(SESSION_CLEAR_EVENT, () => {
        _dashCache.clear()
    })
}
