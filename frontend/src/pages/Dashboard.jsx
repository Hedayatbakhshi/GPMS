import {useCallback, useEffect, useRef, useState} from 'react'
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
    },
    faculty: {
        icon: Building2,
        titleKey: 'dash.roles.faculty.title',
        subtitleKey: 'dash.roles.faculty.subtitle',
        descKey: 'dash.roles.faculty.desc',
        scopeKey: 'dash.roles.faculty.scope',
        cards: ['programs', 'students', 'supervisors', 'defenses', 'progressPending', 'documents'],
    },
    department: {
        icon: School,
        titleKey: 'dash.roles.department.title',
        subtitleKey: 'dash.roles.department.subtitle',
        descKey: 'dash.roles.department.desc',
        scopeKey: 'dash.roles.department.scope',
        cards: ['programs', 'students', 'proposals', 'defenses', 'progressPending', 'checklists'],
    },
    teaching: {
        icon: ClipboardList,
        titleKey: 'dash.roles.teaching.title',
        subtitleKey: 'dash.roles.teaching.subtitle',
        descKey: 'dash.roles.teaching.desc',
        scopeKey: 'dash.roles.teaching.scope',
        cards: ['students', 'programs', 'proposals', 'progressPending', 'defensesPending', 'checklists'],
    },
    teacher: {
        icon: GraduationCap,
        titleKey: 'dash.roles.teacher.title',
        subtitleKey: 'dash.roles.teacher.subtitle',
        descKey: 'dash.roles.teacher.desc',
        scopeKey: 'dash.roles.teacher.scope',
        cards: ['programsActive', 'students', 'suggestions', 'progressPending', 'defensesCompleted'],
    },
}

// /dashboard responses (stats) are cached for the session,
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
    const {user, roles, justLoggedIn} = useAuth()
    const {t, tRole, formatNumberLocale, formatDate} = useLanguage()
    // Seed the first paint from the session cache for the default range (no
    // from/to) so returning to the dashboard never flashes a full-page
    // skeleton; the mount effect below refreshes the stats in the background.
    const initialDash = _dashCache.get('/dashboard')
    const [data, setData] = useState(() => initialDash?.stats ?? null)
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
            setLoading(false)
        } else {
            setLoading(true)
        }

        api(url)
            .then((dash) => {
                rememberDash(url, { stats: dash.data })
                setData(dash.data)
            })
            .catch((err) => {
                // Stale stats are better than an error flash when we already
                // have something cached to show.
                if (!cached) setError(err.message)
            })
            .finally(() => setLoading(false))
    }, [range.from, range.to])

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
