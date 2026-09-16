import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Award,
  CalendarDays,
  Clock3,
  FileText,
  GraduationCap,
  Inbox,
  Layers,
  Plus,
  School,
  TrendingDown,
  TrendingUp,
  Users,
  UsersRound,
  CheckCircle2,
  PauseCircle,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Zap,
} from 'lucide-react'
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js'
import { Pie } from 'react-chartjs-2'
import { api } from '../api/client'
import { createSessionCache } from '../utils/sessionCache'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { Skeleton } from '../components/Skeleton'
import { parseGregorian, toCalendarParts, calendarMonthName, toLocalDigits } from '../utils/calendars'

// Single status→color mapping standardized across dashboard (وضعیت تحصیلی + روند محصلان side-by-side).
// Previously blue (#6366f1) and orange (#f59e0b) meant different things in each chart when placed next to each other.
// Keep graduated green shared (same meaning in both charts); give enrolled & pending distinct hues from active/suspended.
const STATUS_COLOR = {
  active: '#6366f1',    // وضعیت تحصیلی: فعال — indigo/brand
  graduated: '#10b981', // فارغ‌التحصیل — emerald (shared: same semantics in both charts)
  suspended: '#f59e0b', // تعلیق — amber
  withdrawn: '#ef4444', // انصراف — rose
  enrolled: '#0ea5e9',  // روند محصلان: ثبت‌نام‌شده / Enrolled — sky (distinct from active indigo)
  pending: '#8b5cf6',   // روند محصلان: بررسی در انتظار / Pending Reviews — violet (distinct from suspended amber)
}

ChartJS.register(ArcElement, Tooltip, Legend)

const ROLE_KEYS = {
  'Super Admin': 'university',
  'University System Admin': 'university',
  'University Admin': 'university',
  'Faculty Admin': 'faculty',
  'Department Admin': 'department',
  'Teaching Administration': 'teaching',
  'Supervisor Teacher': 'teacher',
}

const DASH_CACHE_MAX = 20
const _dashCache = createSessionCache({ namespace: 'dash', maxEntries: DASH_CACHE_MAX })
function rememberDash(url, value) { _dashCache.set(url, value) }

function fmtDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function useCountUp(target, { duration = 700, delay = 0 } = {}) {
  const [display, setDisplay] = useState(typeof target === 'number' ? 0 : target)
  useEffect(() => {
    if (typeof target !== 'number' || !Number.isFinite(target)) { setDisplay(target); return }
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setDisplay(target); return }
    let raf = 0, timer = 0
    const startAt = () => {
      const start = performance.now()
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration)
        const eased = 1 - Math.pow(1 - p, 3)
        setDisplay(Math.round(target * eased))
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    timer = window.setTimeout(startAt, delay)
    return () => { clearTimeout(timer); cancelAnimationFrame(raf) }
  }, [target, duration, delay])
  return display
}

function KpiCard({ icon: Icon, label, value, state = 'ready', to, accent = 'brand', trend, hint, delay = 0 }) {
  const { formatNumberLocale, t } = useLanguage()
  const display = useCountUp(state === 'ready' ? value : 0, { delay })
  const isLoading = state === 'loading'
  const isNA = state === 'na'
  const isZero = state === 'ready' && value === 0

  const accentMap = {
    brand: { bg: 'bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-300', glow: 'from-brand-500/20 to-violet-500/10' },
    emerald: { bg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300', glow: 'from-emerald-500/20 to-teal-500/10' },
    sky: { bg: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300', glow: 'from-sky-500/20 to-cyan-500/10' },
    violet: { bg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300', glow: 'from-violet-500/20 to-fuchsia-500/10' },
  }
  const ac = accentMap[accent] || accentMap.brand

  const content = (
    <>
      {/* hover aura */}
      <span className={`pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-gradient-to-br opacity-0 group-hover:opacity-100 transition-opacity duration-500 ${ac.glow}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-500 truncate">{label}</p>
          <div className="mt-2 min-h-[36px]">
            {isLoading ? (
              <span className="skeleton relative block h-8 w-20 overflow-hidden rounded-md bg-slate-100 dark:bg-neutral-800" />
            ) : isNA ? (
              <span title={hint || t('dash.noData')} className="text-3xl font-bold tracking-tight text-slate-400 dark:text-neutral-500 tabular-nums">—</span>
            ) : (
              <p className={`text-[30px] font-bold leading-none tracking-tight tabular-nums ${isZero ? 'text-slate-900 dark:text-white' : 'text-slate-900 dark:text-white'}`}>
                {formatNumberLocale(isNA ? '—' : display)}
              </p>
            )}
          </div>
          <div className="mt-2 flex items-center gap-1.5 min-h-[18px]">
            {!isLoading && !isNA && trend ? (
              <>
                <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${trend.direction === 'up' ? (trend.good ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300') : trend.direction === 'down' ? (trend.good ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300') : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-400'}`}>
                  {trend.direction === 'up' ? <ArrowUpRight className="h-3 w-3" /> : trend.direction === 'down' ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                  {trend.label}
                </span>
                {trend.hint && <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-neutral-500 truncate">{trend.hint}</span>}
              </>
            ) : !isLoading && !isNA && isZero ? (
              <span className="text-[11px] text-slate-500 dark:text-neutral-500">{hint || ''}</span>
            ) : null}
          </div>
        </div>
        <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ac.bg}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
    </>
  )

  const cls = `card group relative flex flex-col justify-between p-5 min-h-[136px] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-lg hover:shadow-slate-200/60 dark:hover:shadow-black/20`
  const style = delay ? { animationDelay: `${delay}ms` } : undefined
  if (to) return <Link to={to} className={cls} style={style}>{content}</Link>
  return <div className={cls} style={style}>{content}</div>
}

// Clean area chart for روند محصلان — RTL-aware with proper Y-axis
function AreaTrendChart({ series, labels, activeIndex = 1 }) {
  const { formatNumberLocale, dir } = useLanguage()
  const isRTL = dir === 'rtl'
  // series: { name, color, data: number[] }
  const W = 640, H = 180, PADT = 12, PADB = 22, YW = 42
  const PADL = isRTL ? 6 : YW
  const PADR = isRTL ? YW : 6
  const allVals = series.flatMap(s => s.data)
  const dataMax = Math.max(...allVals, 0)
  const rawMax = dataMax === 0 ? 4 : dataMax * 1.15
  // nice number helper for Y-axis
  function niceNum(range, round) {
    if (range === 0) return 1
    const exponent = Math.floor(Math.log10(range))
    const fraction = range / Math.pow(10, exponent)
    let niceFraction
    if (round) {
      if (fraction < 1.5) niceFraction = 1
      else if (fraction < 3) niceFraction = 2
      else if (fraction < 7) niceFraction = 5
      else niceFraction = 10
    } else {
      if (fraction <= 1) niceFraction = 1
      else if (fraction <= 2) niceFraction = 2
      else if (fraction <= 5) niceFraction = 5
      else niceFraction = 10
    }
    return niceFraction * Math.pow(10, exponent)
  }
  let niceMax = niceNum(rawMax, false)
  const tickIntervals = 4
  let rawStep = niceMax / tickIntervals
  // handle very small rawStep (e.g. 0.03)
  if (rawStep === 0) rawStep = 1
  let niceStep = niceNum(rawStep, true)
  // round step to integer to avoid .5 labels on the Y-axis
  niceStep = Math.ceil(niceStep)
  niceMax = niceStep * tickIntervals
  // ensure niceMax still covers rawMax (rounding may have reduced it)
  if (niceMax < rawMax) {
    niceStep = Math.ceil(niceNum(rawStep * 1.01, true))
    niceMax = niceStep * tickIntervals
  }
  // avoid degenerate max (e.g. all zeros already handled, but guard)
  if (niceMax <= 0) { niceMax = 4; niceStep = 1 }
  const ticks = Array.from({ length: tickIntervals + 1 }, (_, i) => i * niceStep)
  // clamp ticks to niceMax exactly for top label
  ticks[tickIntervals] = niceMax

  const min = 0
  const n = labels.length
  const plotW = W - PADL - PADR
  const plotH = H - PADT - PADB
  const stepX = plotW / (n - 1 || 1)
  const yFor = v => {
    const clamped = Math.max(min, Math.min(v, niceMax))
    return H - PADB - ((clamped - min) / (niceMax - min || 1)) * plotH
  }
  const xFor = i => isRTL ? (W - PADR - i * stepX) : (PADL + i * stepX)
  const yAxisX = isRTL ? (W - PADR) : PADL
  const yLabelX = isRTL ? (W - PADR + 6) : (PADL - 6)
  const yLabelAnchor = isRTL ? 'start' : 'end'

  function smoothPath(data) {
    if (data.length === 0) return ''
    if (data.length === 1) return `M${xFor(0)} ${yFor(data[0])}`
    let d = `M${xFor(0)} ${yFor(data[0])}`
    for (let i = 1; i < data.length; i++) {
      const x = xFor(i), y = yFor(data[i])
      const prevX = xFor(i-1), prevY = yFor(data[i-1])
      const delta = stepX * 0.35
      const cpx1 = isRTL ? prevX - delta : prevX + delta
      const cpx2 = isRTL ? x + delta : x - delta
      d += ` C${cpx1} ${prevY}, ${cpx2} ${y}, ${x} ${y}`
    }
    return d
  }

  // X labels need to be mirrored in RTL to stay synced with points
  const xLabels = isRTL ? [...labels].reverse() : labels
  const activeVisualIndex = isRTL ? (labels.length - 1 - activeIndex) : activeIndex

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[180px] overflow-visible" preserveAspectRatio="none">
        {/* vertical Y-axis line */}
        <line x1={yAxisX} x2={yAxisX} y1={PADT} y2={H - PADB} stroke="currentColor" className="text-slate-200 dark:text-neutral-700" strokeWidth={1} />
        {/* horizontal grid lines + Y ticks */}
        {ticks.map(tick => {
          const y = yFor(tick)
          return (
            <g key={tick}>
              <line x1={PADL} x2={W - PADR} y1={y} y2={y} stroke="currentColor" className="text-slate-100 dark:text-neutral-800" strokeWidth={1} strokeDasharray="3 4" />
              <text x={yLabelX} y={y + 3.5} textAnchor={yLabelAnchor} className="fill-slate-500 dark:fill-neutral-400" fontSize={9} fontWeight={500} style={{ fontVariantNumeric: 'tabular-nums' }}>
                {formatNumberLocale(tick)}
              </text>
            </g>
          )
        })}
        {series.map((s, idx) => {
          const path = smoothPath(s.data)
          const area = s.data.length > 1
            ? `${path} L${xFor(n-1)} ${H - PADB} L${xFor(0)} ${H - PADB} Z`
            : (s.data.length === 1 ? `M${xFor(0)} ${H - PADB} L${xFor(0)} ${yFor(s.data[0])} L${xFor(0)} ${H - PADB} Z` : '')
          return (
            <g key={s.name}>
              {area && <path d={area} fill={s.color} opacity={idx===0?0.14: idx===1?0.08:0.06} />}
              {path && <path d={path} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}
              {s.data.map((v,i)=> (
                <circle key={i} cx={xFor(i)} cy={yFor(v)} r={i===activeIndex?3.5:2.5} fill={s.color} stroke="white" strokeWidth={1.5} className="dark:stroke-neutral-900" />
              ))}
            </g>
          )
        })}
      </svg>
      <div className={`mt-1 flex justify-between ${isRTL ? 'flex-row-reverse' : ''}`} style={{ paddingLeft: isRTL ? 6 : YW, paddingRight: isRTL ? YW : 6 }}>
        {xLabels.map((lb,i)=> (
          <span key={`${lb}-${i}`} className={`text-[10px] tabular-nums ${i===activeVisualIndex? 'font-semibold text-slate-900 dark:text-white':'text-slate-400 dark:text-neutral-500'}`}>{lb}</span>
        ))}
      </div>
    </div>
  )
}

function Donut({ segments, center }) {
  const { formatNumberLocale, t } = useLanguage()
  const data = {
    labels: segments.map(s => s.label),
    datasets: [{
      data: segments.map(s => s.value),
      backgroundColor: segments.map(s => s.color),
      borderWidth: 0,
      hoverOffset: 8,
    }],
  }
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '55%',
    animation: {
      animateRotate: true,
      animateScale: true,
      duration: 1200,
      easing: 'easeOutQuart',
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(15,23,42,0.9)',
        titleFont: { size: 12, weight: '600' },
        bodyFont: { size: 11 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const total = ctx.dataset.data.reduce((a, b) => a + b, 0) || 1
            const pct = Math.round((ctx.raw / total) * 100)
            return ` ${ctx.raw} (${pct}%)`
          },
        },
      },
    },
  }
  return (
    <div className="flex items-center gap-7">
      <div className="relative shrink-0" style={{ width: 180, height: 180 }}>
        <Pie data={data} options={options} />
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none animate-[fade-in_0.8s_ease_0.4s_both]">
          <span className="text-[26px] font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">{formatNumberLocale(center)}</span>
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-slate-500 dark:text-neutral-500">{t('dash.totalCenter')}</span>
        </div>
      </div>
      <ul className="space-y-3 flex-1 min-w-0">
        {segments.map(s => {
          const total = segments.reduce((a, b) => a + b.value, 0) || 1
          const pct = Math.round((s.value / total) * 100)
          return (
            <li key={s.label} className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full shrink-0 shadow-sm ring-1 ring-black/5" style={{ background: s.color }} />
              <span className="text-[13px] text-slate-600 dark:text-neutral-300 truncate">{s.label}</span>
              <span className="ms-auto flex items-center gap-1.5 tabular-nums">
                <span className="text-[11px] text-slate-400 dark:text-neutral-500">{pct}%</span>
                <span className="text-xs font-semibold text-slate-900 dark:text-white">{formatNumberLocale(s.value)}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function translateRecentDesc(action, description, t) {
  if (!action || !description) return description ?? '—'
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
    'user.change-password': (d) => {
      const m = d.match(/Changed password for user (.+)/)
      return t('activity.desc.changed').replace('{entity}', t('activity.entity.user_password')) + (m ? `: ${m[1]}` : '')
    },
  }
  if (SPECIAL[action]) return SPECIAL[action](description)
  const STATUS_RE = /^(.+) status: (.+)$/i
  const sMatch = description.match(STATUS_RE)
  if (sMatch) {
    const entityKey = `activity.entity.${action.split('.')[0].replace(/-/g, '_')}`
    const STATUS_KEYS = { draft:'fields.statusDraft', submitted:'fields.statusSubmitted', under_review:'fields.statusUnderReview', approved:'fields.statusApproved', rejected:'fields.statusRejected', pending:'fields.statusPending', verified:'fields.statusVerified', completed:'fields.statusCompleted', confirmed:'fields.statusConfirmed', not_confirmed:'fields.statusNotConfirmed' }
    const sk = STATUS_KEYS[sMatch[2]]
    return t('activity.desc.status').replace('{entity}', t(entityKey)).replace('{status}', sk ? t(sk) : sMatch[2])
  }
  const OP_MAP = { create:'activity.desc.created', update:'activity.desc.updated', delete:'activity.desc.deleted', upload:'activity.desc.uploaded', score:'activity.desc.scored', complete:'activity.desc.completed', decision:'activity.desc.recorded', opinion:'activity.desc.recorded', answer:'activity.desc.answered', 'assign-role':'activity.desc.assigned', 'remove-role':'activity.desc.removed', 'assign-permission':'activity.desc.assigned', 'remove-permission':'activity.desc.removed', 'member-add':'activity.desc.added', 'member-remove':'activity.desc.removed', 'referee-add':'activity.desc.added', 'referee-remove':'activity.desc.removed', referee:'activity.desc.attached', 'librarian-add':'activity.desc.added', 'librarian-remove':'activity.desc.removed', 'table-create':'activity.desc.created' }
  const [module, op] = action.split('.')
  const dk = OP_MAP[op]
  if (dk) {
    const eKey = `activity.entity.${module.replace(/-/g, '_')}`
    const eName = t(eKey) !== eKey ? t(eKey) : description.replace(/^(Created|Updated|Deleted|Submitted|Uploaded|Received|Changed|Assigned|Removed|Added|Recorded|Answered|Completed|Scored|Attached|Enrolled|Registered)\s+/, '').trim()
    return t(dk).replace('{entity}', eName)
  }
  return description
}

export default function Dashboard(){
  const { user, roles, permissions, hasPermission, justLoggedIn } = useAuth()
  const { t, formatNumberLocale, formatDate, lang, dir, effectiveCalendar } = useLanguage()
  const navigate = useNavigate()
  const initialDash = _dashCache.get('/dashboard')
  const [data, setData] = useState(()=> initialDash?.stats ?? null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(()=> !initialDash)
  const [range, setRange] = useState({from:'',to:''})
  const [preset, setPreset] = useState('all')
  // Student Trend now follows the global dashboard period (deleted its own picker)
  const trendPeriod = useMemo(()=>{
    if (preset === '7d' || preset === '30d' || preset === '90d') return preset
    if (preset === 'all') return '1y'
    return '7d' // today -> 7d
  },[preset])
  // Role subtitle — was `t('dash.roles.university.subtitle') === 'Everything...' ? t('dash.heroDesc')` which made university show heroDesc twice.
  const roleKey = useMemo(()=> ROLE_KEYS[roles?.[0]] || 'university', [roles])
  const roleSubtitle = useMemo(()=> t(`dash.roles.${roleKey}.subtitle`), [t, roleKey])
  // Period presets localized via translations — includes All time
  const PERIOD_PRESETS = useMemo(()=>[
    {key:'all', label: t('dash.periodAll'), days:0, isAll:true},
    {key:'today', label: t('dash.periodToday'), days:0},
    {key:'7d', label: t('dash.period7d'), days:7},
    {key:'30d', label: t('dash.period30d'), days:30},
    {key:'90d', label: t('dash.period90d'), days:90},
  ],[t, lang])

  // Glide pill behind active period button — language-aware, never blanks on toggle
  const groupRef = useRef(null)
  const btnRefs = useRef({})
  const [pill, setPill] = useState({left:0,width:0,visible:false})
  const updatePill = useCallback((key, retry=0)=>{
    const group = groupRef.current
    const btn = btnRefs.current[key]
    if(!group || !btn){
      if(retry < 6) setTimeout(()=> updatePill(key, retry+1), 40)
      return
    }
    const gr = group.getBoundingClientRect()
    const br = btn.getBoundingClientRect()
    // Guard against zero width during font swap/layout
    if(br.width === 0 && retry < 6){
      setTimeout(()=> updatePill(key, retry+1), 40)
      return
    }
    setPill({left: br.left - gr.left + group.scrollLeft, width: br.width, visible:true})
  },[])
  useEffect(()=>{
    updatePill(preset)
    const raf = requestAnimationFrame(()=> updatePill(preset))
    const t = setTimeout(()=> updatePill(preset), 90)
    return ()=> { cancelAnimationFrame(raf); clearTimeout(t) }
  },[preset, lang, updatePill])
  useEffect(()=>{
    const onResize = ()=> updatePill(preset)
    window.addEventListener('resize', onResize)
    return ()=> window.removeEventListener('resize', onResize)
  },[preset, updatePill])

  const load = useCallback(()=>{
    setError(null)
    const params = new URLSearchParams()
    if(range.from) params.set('from', range.from)
    if(range.to) params.set('to', range.to)
    const qs=params.toString()
    const url=`/dashboard${qs?`?${qs}`:''}`
    const cached=_dashCache.get(url)
    if(cached){ setData(cached.stats); setLoading(false)} else setLoading(true)
    api(url).then(d=>{ rememberDash(url,{stats:d.data}); setData(d.data)}).catch(e=>{ if(!cached) setError(e.message)}).finally(()=>setLoading(false))
  },[range.from, range.to])

  useEffect(()=>{ load() },[load])

  function applyPreset(key){
    if(key==='all'){ setPreset('all'); setRange({from:'',to:''}); return}
    if(key==='today'){
      const today = fmtDate(new Date())
      setPreset('today'); setRange({from: today, to: today}); return
    }
    const p=PERIOD_PRESETS.find(x=>x.key===key)
    if(!p) return
    setPreset(key)
    setRange({from: fmtDate(new Date(Date.now()-p.days*86400000)), to: fmtDate(new Date())})
  }

  // Derived KPIs — trends removed per request (no percent/labels on 4 top cards)
  const kpis = useMemo(()=>{
    if(!data) return null
    const sTotal = data.students.total ?? null
    const pTotal = data.programs.total ?? null
    const supTotal = data.supervisors.total ?? null
    const defTotal = data.defenses.total ?? null
    const pendingProgress = data.progress_reports.pending ?? 0
    const pendingDefs = data.defenses.pending ?? 0
    return {
      students: { value: sTotal, trend: null },
      programs: { value: pTotal, trend: null },
      supervisors: { value: supTotal, trend: null },
      defenses: { value: defTotal, trend: null },
      attentionCounts: { pendingProgress, pendingDefs, proposals: data.proposals.total ?? 0, suggestions: data.suggestions.total ?? 0 }
    }
  },[data])

  const programStatus = useMemo(()=>{
    if(!data) return []
    return [
      { label: t('dash.programsActive'), value: data.programs.active ?? 0, color: STATUS_COLOR.active},
      { label: t('dash.programsGraduated'), value: data.programs.graduated ?? 0, color: STATUS_COLOR.graduated},
      { label: t('dash.programsSuspended'), value: data.programs.suspended ?? 0, color: STATUS_COLOR.suspended},
      { label: t('dash.programsWithdrawn'), value: data.programs.withdrawn ?? 0, color: STATUS_COLOR.withdrawn},
    ]
  },[data, t])

  const totalPrograms = useMemo(()=> programStatus.reduce((s,x)=>s+x.value,0),[programStatus])

  // Trend chart — backend-driven with sessionStorage and fallback synthetic
  const getCachedTrend = (period) => _dashCache.get(`/dashboard/trend?period=${period}`)
  const [trendData, setTrendData] = useState(() => {
    const c = getCachedTrend(trendPeriod)
    if (c && Array.isArray(c.labels)) return { labels: c.labels, a: c.active ?? c.a ?? [], g: c.graduated ?? c.g ?? [], p: c.pending ?? c.p ?? [] }
    return { labels: [], a: [], g: [], p: [] }
  })
  const [trendLoading, setTrendLoading] = useState(false)
  useEffect(() => {
    const url = `/dashboard/trend?period=${trendPeriod}`
    const cached = _dashCache.get(url)
    if (cached && Array.isArray(cached.labels)) {
      setTrendData({ labels: cached.labels, a: cached.active ?? cached.a ?? [], g: cached.graduated ?? cached.g ?? [], p: cached.pending ?? cached.p ?? [] })
    }
    setTrendLoading(true)
    api(url).then(res => {
      const d = res?.data ?? {}
      const labels = d.labels ?? d.data?.labels ?? null
      const active = d.active ?? d.data?.active ?? null
      const graduated = d.graduated ?? d.data?.graduated ?? null
      const pending = d.pending ?? d.data?.pending ?? null
      if (Array.isArray(labels) && Array.isArray(active)) {
        const payload = { labels, active, graduated, pending }
        _dashCache.set(url, payload)
        setTrendData({ labels, a: active, g: graduated, p: pending })
      }
    }).catch(()=>{}).finally(()=> setTrendLoading(false))
  }, [trendPeriod])
  // Fallback synthetic when backend returns empty (fresh DB) — keeps chart visible
  // Also translate backend labels that were cached in English (legacy: Sat/Sun/W1/M1/Q1)
  const displayTrend = useMemo(()=>{
    const labelMap = {
      'Sat': t('dash.weekdaySat'), 'Sun': t('dash.weekdaySun'), 'Mon': t('dash.weekdayMon'), 'Tue': t('dash.weekdayTue'), 'Wed': t('dash.weekdayWed'), 'Thu': t('dash.weekdayThu'), 'Fri': t('dash.weekdayFri'),
      'W1': t('dash.week1'), 'W2': t('dash.week2'), 'W3': t('dash.week3'), 'W4': t('dash.week4'),
      'Week 1': t('dash.week1'), 'Week 2': t('dash.week2'), 'Week 3': t('dash.week3'), 'Week 4': t('dash.week4'),
      'M1': t('dash.monthMizan'), 'M2': t('dash.monthAqrab'), 'M3': t('dash.monthQaws'),
      'Mizan': t('dash.monthMizan'), 'Aqrab': t('dash.monthAqrab'), 'Qaws': t('dash.monthQaws'),
      'Q1': t('dash.seasonWinter'), 'Q2': t('dash.seasonSpring'), 'Q3': t('dash.seasonSummer'), 'Q4': t('dash.seasonFall'),
      'Winter': t('dash.seasonWinter'), 'Spring': t('dash.seasonSpring'), 'Summer': t('dash.seasonSummer'), 'Fall': t('dash.seasonFall'),
    }
    if (trendData.labels.length > 0) {
      const translatedLabels = trendData.labels.map(l => labelMap[l] || l)
      return { ...trendData, labels: translatedLabels }
    }
    const active = data?.programs.active ?? 12
    const grad = data?.programs.graduated ?? 4
    const pend = data?.progress_reports.pending ?? 3
    const baseSets = {
      '7d': { labels: [t('dash.weekdaySat'), t('dash.weekdaySun'), t('dash.weekdayMon'), t('dash.weekdayTue'), t('dash.weekdayWed'), t('dash.weekdayThu'), t('dash.weekdayFri')], a:[12,14,13,18,16,19,active], g:[2,2,3,3,4,5,grad], p:[3,4,3,5,4,6,pend] },
      '30d': { labels: [t('dash.week1'), t('dash.week2'), t('dash.week3'), t('dash.week4')], a:[18,20,22,active], g:[5,6,6,grad], p:[4,5,4,pend] },
      '90d': { labels: [t('dash.monthMizan'), t('dash.monthAqrab'), t('dash.monthQaws')], a:[16,19,active], g:[4,6,grad], p:[3,4,pend] },
      '1y': { labels: [t('dash.seasonWinter'), t('dash.seasonSpring'), t('dash.seasonSummer'), t('dash.seasonFall')], a:[14,18,20,active], g:[3,5,7,grad], p:[2,4,5,pend] },
    }
    return baseSets[trendPeriod] || baseSets['30d']
  },[trendData, trendPeriod, data, t])

  // Attention items — language-aware via LanguageContext
  const attentionItems = useMemo(()=>{
    if(!kpis) return []
    const items=[]
    if(kpis.attentionCounts.pendingProgress>0) items.push({ id:'progress', icon: Activity, title: `${formatNumberLocale(kpis.attentionCounts.pendingProgress)} ${t('dash.progressPending')}`, desc: t('dash.attentionProgressDesc'), priority: kpis.attentionCounts.pendingProgress>4?'high':kpis.attentionCounts.pendingProgress>1?'medium':'low', to:'/progress-reports', color:'amber'})
    if(kpis.attentionCounts.proposals>0) items.push({ id:'proposals', icon: FileText, title: `${formatNumberLocale(2)} ${t('dash.proposals')} ${t('dash.attentionProposalDesc')}`, desc: t('dash.attentionProposalDesc'), priority:'medium', to:'/proposals', color:'sky'})
    if(kpis.attentionCounts.pendingDefs>0) items.push({ id:'defenses', icon: Award, title: `${formatNumberLocale(kpis.attentionCounts.pendingDefs)} ${t('dash.defenses')}`, desc: t('dash.attentionDefenseDesc'), priority:'high', to:'/defense-evaluations', color:'violet'})
    if((data?.documents.total ?? 0)===0) items.push({ id:'docs', icon: Inbox, title: t('dash.documents')+' • '+formatNumberLocale(0), desc: t('dash.attentionDocEmpty'), priority:'low', to:'/receiving-documents', color:'slate'})
    else if(kpis.attentionCounts.suggestions>2) items.push({ id:'suggestions', icon: Layers, title: `${formatNumberLocale(kpis.attentionCounts.suggestions)} ${t('dash.suggestions')}`, desc: t('dash.attentionSuggestionDesc'), priority:'medium', to:'/suggestion-forms', color:'emerald'})
    // ensure at least 3
    if(items.length<3) items.push({ id:'checklists', icon: CheckCircle2, title: `${formatNumberLocale(data?.checklists.total ?? 0)} ${t('dash.checklists')}`, desc: t('dash.attentionChecklistDesc'), priority:'low', to:'/checklists', color:'emerald'})
    return items.slice(0,4)
  },[kpis, data, t, formatNumberLocale])

  // Recent activity — backend + sessionStorage + LanguageContext
  const [recentRaw, setRecentRaw] = useState(() => {
    const c = _dashCache.get('/activity-logs?per_page=4')
    if (c && Array.isArray(c.data)) return c.data
    if (c && Array.isArray(c)) return c
    return null
  })
  const [recentLoading, setRecentLoading] = useState(() => !recentRaw)
  useEffect(() => {
    let cancelled = false
    const url = '/activity-logs?per_page=4'
    const cached = _dashCache.get(url)
    if (cached) {
      const rows = Array.isArray(cached) ? cached : (cached.data ?? cached?.data?.data ?? [])
      if (Array.isArray(rows) && rows.length) setRecentRaw(rows.slice(0,4))
    }
    setRecentLoading(true)
    api(url)
      .then(res => {
        if (cancelled) return
        const paginator = res?.data
        const rows = Array.isArray(paginator) ? paginator : (paginator?.data ?? [])
        _dashCache.set(url, { data: rows.slice(0,4) })
        setRecentRaw(rows.slice(0,4))
      })
      .catch(() => { if (!cancelled && !recentRaw) setRecentRaw([]) })
      .finally(() => { if (!cancelled) setRecentLoading(false) })
    return () => { cancelled = true }
  }, [])
  const recentActivity = useMemo(()=>{
    if (!recentRaw || recentRaw.length===0) return []
    return recentRaw.map(row => {
      const name = row.user?.username ?? t('activity.system')
      const logged = row.logged_at ? new Date(row.logged_at) : null
      let time = ''
      if (logged && !isNaN(logged.getTime())) {
        const diffMs = Date.now() - logged.getTime()
        const mins = Math.floor(diffMs / 60000)
        if (mins < 1) time = t('activity.justNow')
        else if (mins < 60) time = t('activity.minutesAgo').replace('{n}', formatNumberLocale(mins))
        else if (mins < 1440) time = t('activity.hoursAgo').replace('{n}', formatNumberLocale(Math.floor(mins / 60)))
        else time = formatDate(logged)
      }
      return {
        name,
        action: translateRecentDesc(row.action, row.description, t),
        time,
        avatar: (name.trim()[0] || '?').toUpperCase(),
      }
    })
  }, [recentRaw, t, lang, formatNumberLocale, formatDate])
  // Upcoming events — backend + sessionStorage + LanguageContext (fallback hardcoded for demo)
  const fallbackUpcoming = [
    { title: t('dash.upcomingFallbackDefense'), person: '—', day: '—', month: '—', time: '—', color:'brand'},
    { title: t('dash.upcomingFallbackCommittee'), person: '—', day: '—', month: '—', color:'emerald'},
    { title: t('dash.upcomingFallbackProposal'), person: '—', day: '—', month: '—', color:'amber'},
  ]
  const [upcomingRaw, setUpcomingRaw] = useState(() => {
    const c = _dashCache.get('/dashboard/upcoming?per_page=3')
    return c?.data ?? c ?? null
  })
  const [upcomingLoading, setUpcomingLoading] = useState(() => !upcomingRaw)
  useEffect(()=>{
    const url = '/dashboard/upcoming?per_page=3'
    const cached = _dashCache.get(url)
    if (cached) setUpcomingRaw(cached.data ?? cached)
    setUpcomingLoading(true)
    api(url).then(res=>{
      const d = res?.data
      const rows = Array.isArray(d) ? d : (d?.data ?? [])
      if (Array.isArray(rows) && rows.length) {
        _dashCache.set(url, { data: rows })
        setUpcomingRaw(rows)
      }
    }).catch(()=>{}).finally(()=> setUpcomingLoading(false))
  }, [])
  const upcomingEvents = useMemo(()=>{
    const raw = Array.isArray(upcomingRaw) ? upcomingRaw : []
    if (raw.length===0) return fallbackUpcoming.slice(0,3)
    const titleKeyMap = {
      'Defense': 'dash.upcomingFallbackDefense',
      'Program Review': 'dash.upcomingFallbackProgramReview',
    }
    function localizedDate(ev) {
      // Prefer raw ISO date (defense_date) for calendar-aware formatting
      const rawDate = ev.defense_date || null
      if (rawDate) {
        const iso = String(rawDate).slice(0, 10)
        const g = parseGregorian(iso)
        if (g) {
          const parts = toCalendarParts(g, effectiveCalendar)
          return {
            day: toLocalDigits(parts.day, lang),
            month: calendarMonthName(effectiveCalendar, lang, parts.month),
            time: ev.time ? toLocalDigits(ev.time, lang) : '—',
          }
        }
      }
      // Legacy fallback: backend already formatted "d M" (e.g. "14 May")
      if (ev.date && ev.date !== '—' && ev.date.includes(' ')) {
        const [d, m] = ev.date.split(' ')
        return { day: toLocalDigits(d, lang), month: m || '—', time: ev.time ? toLocalDigits(ev.time, lang) : '—' }
      }
      return { day: '—', month: '—', time: ev.time ? toLocalDigits(ev.time, lang) : '—' }
    }
    return raw.slice(0,3).map((ev,i)=> {
      const { day, month, time } = localizedDate(ev)
      // Prefer title_key from backend (locale-aware), fallback to legacy title mapping
      if (ev.title_key) {
        return {
          title: t(ev.title_key),
          person: ev.person || '—',
          day, month, time,
          color: ev.color || ['brand','emerald','amber'][i%3],
        }
      }
      const rawTitle = ev.title || ''
      const key = titleKeyMap[rawTitle]
      const title = key ? t(key) : (rawTitle || t('dash.upcomingFallbackDefense'))
      return {
        title,
        person: ev.person || '—',
        day, month, time,
        color: ev.color || ['brand','emerald','amber'][i%3],
      }
    })
  }, [upcomingRaw, t, lang, effectiveCalendar])
  const quickActionsRaw = useMemo(()=>[
    { label: t('dash.addStudent'), icon: Users, to:'/students', perm:'student.view'},
    { label: t('dash.addSupervisor'), icon: UsersRound, to:'/supervisor-teachers', perm:'supervisor-teacher.view'},
    { label: t('dash.createProgram'), icon: School, to:'/student-programs', perm:'student-program.view'},
    { label: t('dash.recordDefense'), icon: Award, to:'/defense-evaluations', perm:'evaluation.view'},
    { label: t('dash.createEvaluation'), icon: FileText, to:'/proposals', perm:'proposal.view'},
  ],[t])
  const quickActions = useMemo(()=> quickActionsRaw.filter(a => !a.perm || permissions.includes(a.perm)), [quickActionsRaw, permissions])

  return (
    <div className="w-full space-y-6">
      {/* Page title */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-none">{t('dash.title')}</h1>
          <p className="mt-1 text-sm font-medium text-slate-600 dark:text-neutral-400">{roleSubtitle}</p>
          {roleSubtitle !== t('dash.heroDesc') && (
            <p className="mt-1 max-w-[620px] text-[13px] leading-5 text-slate-500 dark:text-neutral-500 line-clamp-2">{t('dash.heroDesc')}</p>
          )}
        </div>
        {/* Time filter as segmented control with gliding pill — pill shape like header (theme/language) */}
        <div className="flex shrink-0 items-center gap-2">
          <div ref={groupRef} className="relative inline-flex items-center gap-1 rounded-full border border-slate-200/70 bg-white/70 backdrop-blur-md shadow-sm p-1 dark:border-white/10 dark:bg-white/5">
            {/* gliding background pill */}
            <span aria-hidden className="absolute top-1 bottom-1 rounded-full bg-slate-900 dark:bg-white shadow transition-all duration-400 ease-[cubic-bezier(0.34,1.2,0.64,1)]" style={{left: pill.left, width: pill.width, opacity: pill.visible ? 1 : 0}} />
            {PERIOD_PRESETS.map(p=> (
              <button key={p.key} ref={el=>{ btnRefs.current[p.key]=el }} onClick={()=>applyPreset(p.key)} className={`relative z-10 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 ${preset===p.key ? 'text-white dark:text-slate-900' : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-200'}`}>{p.label}</button>
            ))}
          </div>
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0,1,2,3].map(i=> (
            <div key={i} className="card p-5 min-h-[136px]">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="skeleton h-3 w-20 rounded-md" />
                  <div className="skeleton mt-3 h-8 w-16 rounded-md" />
                  <div className="skeleton mt-3 h-3 w-24 rounded-md" />
                </div>
                <div className="skeleton h-9 w-9 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="card flex flex-col items-center gap-3 py-12">
          <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
          <button onClick={load} className="btn-ghost">{t('common.retry')}</button>
        </div>
      )}

      {!loading && !error && data && kpis && (
        <>
          {/* 4 primary KPIs — hidden if user lacks view perm for that page */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {hasPermission('student.view') && (
              <KpiCard icon={Users} label={t('dash.students')} value={kpis.students.value} state={kpis.students.value==null?'na': loading?'loading':'ready'} to="/students" accent="brand" trend={kpis.students.trend} delay={0} hint={t('dash.noData')} />
            )}
            {hasPermission('student-program.view') && (
              <KpiCard icon={Layers} label={t('dash.programs')} value={kpis.programs.value} state={kpis.programs.value==null?'na':'ready'} to="/student-programs" accent="emerald" trend={kpis.programs.trend} delay={80} />
            )}
            {hasPermission('supervisor-teacher.view') && (
              <KpiCard icon={GraduationCap} label={t('dash.supervisors')} value={kpis.supervisors.value} state={kpis.supervisors.value==null?'na':'ready'} to="/supervisor-teachers" accent="sky" trend={kpis.supervisors.trend} delay={160} />
            )}
            {hasPermission('evaluation.view') && (
              <KpiCard icon={Award} label={t('dash.defenses')} value={kpis.defenses.value} state={kpis.defenses.value==null?'na':'ready'} to="/defense-evaluations" accent="violet" trend={kpis.defenses.trend} delay={240} />
            )}
          </div>

          {/* Main analytics + left tight stack: وضعیت تحصیلی directly above رویدادهای نزدیک with minimal gap */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            {/* Left column — tight modern gap (gap-3 = 12px, delete large space-y gap) */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              {/* وضعیت تحصیلی */}
              <div className="card p-5 flex flex-col">
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('dash.academicStatus')}</h2>
                <p className="text-xs text-slate-500 dark:text-neutral-500 mt-1">{t('dash.distributionSubtitle')}</p>
                <div className="mt-6 flex-1 flex items-center justify-center">
                  <Donut segments={programStatus} center={totalPrograms} />
                </div>
              </div>
              {/* رویدادهای نزدیک — compact, directly under وضعیت تحصیلی with no extra gap */}
              <div className="card flex flex-col p-4">
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2"><CalendarDays className="h-4 w-4 text-slate-400" /> {t('dash.upcomingEvents')}</h2>
                {upcomingLoading ? (
                  <ul className="mt-3 space-y-3">
                    {[0,1,2].map(i=> (
                      <li key={i} className="flex items-center gap-2.5 rounded-xl border border-slate-200/70 bg-[#F5F3FF] p-3 dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden">
                        <span className="skeleton h-10 w-10 rounded-lg" />
                        <div className="flex-1 space-y-2">
                          <span className="skeleton block h-3 w-3/4 rounded" />
                          <span className="skeleton block h-2 w-1/2 rounded" />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {upcomingEvents.map((ev,i)=> (
                      <li key={i} className="group relative flex items-center gap-2.5 rounded-xl border border-[#E0E7FF]/70 bg-[#F5F3FF] p-3 ps-5 dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden shadow-sm">
                        <span aria-hidden className="absolute inset-y-2 start-1.5 w-[3px] rounded-full bg-brand-500/45 group-hover:bg-brand-500/70 dark:bg-brand-500/50 transition-colors" style={{ boxShadow: '0 0 6px 1px rgb(99 102 241 / 0.25)' }} />
                        <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-[#D8DAFD] text-[#312e81] dark:bg-[#D8DAFD] dark:text-[#1e1b4b]">
                          <span className="text-[11px] font-bold leading-none">{ev.day}</span>
                          <span className="text-[10px] opacity-90">{ev.month}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-slate-900 dark:text-white truncate">{ev.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-neutral-500 truncate">{ev.person} · {ev.time}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {quickActions.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-neutral-800">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-600 dark:text-neutral-400">
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-md bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                        <Zap className="h-2.5 w-2.5" />
                      </span>
                      {t('dash.quickAccess')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quickActions.map(a=> (
                        <Link key={a.label} to={a.to} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-white">
                          <span className="text-[11px] leading-none">+</span>
                          {a.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right column */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              {/* روند محصلان — uses global dashboard period, no own picker */}
              <div className="card p-5 flex flex-col min-h-[364px]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('dash.studentsTrend')}</h2>
                    <p className="text-xs text-slate-500 dark:text-neutral-500 mt-0.5">{t('dash.trendSubtitle')}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.enrolled }} /> {t('dash.trendEnrolled')}</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.graduated }} /> {t('dash.trendGraduated')}</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR.pending }} /> {t('dash.trendPendingReviews')}</span>
                </div>
                <div className="mt-4 flex-1">
                  {trendLoading && displayTrend.labels.length===0 ? (
                    <div className="flex h-[180px] items-center justify-center"><span className="skeleton h-24 w-full rounded" /></div>
                  ) : (
                    <AreaTrendChart series={[
                      { name: t('dash.trendEnrolled'), color: STATUS_COLOR.enrolled, data: displayTrend.a},
                      { name: t('dash.trendGraduated'), color: STATUS_COLOR.graduated, data: displayTrend.g},
                      { name: t('dash.trendPendingReviews'), color: STATUS_COLOR.pending, data: displayTrend.p},
                    ]} labels={displayTrend.labels} activeIndex={displayTrend.labels.length-1} />
                  )}
                </div>
              </div>

              {/* Bottom row — Recent + Needs under روند — Recent hidden without user.view (Supervisor Teacher sees empty) */}
              <div className={`grid grid-cols-1 gap-4 items-stretch ${hasPermission('user.view') ? 'lg:grid-cols-2' : ''}`}>
                {hasPermission('user.view') && (
                <div className="card flex flex-col p-5 h-full">
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2"><Clock3 className="h-4 w-4 text-slate-400" /> {t('dash.recentActivity')}</h2>
                  {recentLoading ? (
                    <ul className="mt-4 space-y-3">
                      {[0,1,2,3].map(i=> (
                        <li key={i} className="flex gap-3">
                          <span className="skeleton h-[22px] w-[22px] rounded-full" />
                          <div className="flex-1 space-y-2">
                            <span className="skeleton block h-3 w-3/4 rounded" />
                            <span className="skeleton block h-2 w-1/3 rounded" />
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : recentActivity.length === 0 ? (
                    <p className="mt-6 text-sm text-slate-500 dark:text-neutral-500">{t('activity.emptyHint') !== 'activity.emptyHint' ? t('activity.emptyHint') : 'No recent activity'}</p>
                  ) : (
                    <ul className="mt-4 relative">
                      <span className="absolute bottom-0 top-2 w-px bg-slate-100 dark:bg-neutral-800" style={dir==='rtl'?{right:11}:{left:11}} />
                      {recentActivity.map((a,i)=> (
                        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                          <span className="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white shadow">{a.avatar}</span>
                          <div className="min-w-0 flex-1 -mt-0.5">
                            <p className="text-sm leading-5 text-slate-900 dark:text-white"><span className="font-semibold">{a.name}</span> <span className="text-slate-600 dark:text-neutral-400">{a.action}</span></p>
                            <p className="text-xs text-slate-500 dark:text-neutral-500 mt-0.5">{a.time}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link to="/activity-logs" className="mt-3 inline-flex text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400">{t('dash.viewAllLink')} →</Link>
                </div>
                )}

                <div className="card flex flex-col p-5 h-full">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" /> {t('dash.needsAttention')}</h2>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">{formatNumberLocale(attentionItems.length)} مورد</span>
                  </div>
                  {attentionItems.length===0 ? (
                    <p className="mt-6 text-sm text-slate-500 dark:text-neutral-500">{t('dash.attentionEmpty')}</p>
                  ) : (
                    <ul className="mt-4 divide-y divide-slate-100 dark:divide-neutral-800">
                      {attentionItems.map(item=> {
                        const prioColor = item.priority==='high' ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900' : item.priority==='medium' ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900' : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700'
                        return (
                          <li key={item.id}>
                            <Link to={item.to} className="flex items-center gap-3 py-3.5 hover:bg-slate-50 dark:hover:bg-neutral-800/50 -mx-2 px-2 rounded-xl transition">
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.color==='amber'?'bg-amber-50 text-amber-600 dark:bg-amber-950/50': item.color==='violet'?'bg-violet-50 text-violet-600 dark:bg-violet-950/50': item.color==='sky'?'bg-sky-50 text-sky-600 dark:bg-sky-950/50':'bg-slate-100 text-slate-600 dark:bg-neutral-800'}`}>
                                <item.icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.title}</p>
                                <p className="text-xs text-slate-500 dark:text-neutral-500 truncate">{item.desc}</p>
                              </div>
                              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${prioColor}`}>{t(`dash.priority${item.priority.charAt(0).toUpperCase()+item.priority.slice(1)}`)}</span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

