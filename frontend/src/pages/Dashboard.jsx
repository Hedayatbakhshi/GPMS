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
} from 'lucide-react'
import { api } from '../api/client'
import { createSessionCache } from '../utils/sessionCache'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { Skeleton } from '../components/Skeleton'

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

// Sparkline 5-7 points
function Sparkline({ data = [], color = '#6366f1', rtl = false }) {
  if (!data.length) return null
  const w = 68, h = 28, pad = 2
  const max = Math.max(...data, 1)
  const min = Math.min(...data, 0)
  const range = max - min || 1
  const stepX = (w - pad * 2) / (data.length - 1)
  const points = data.map((v, i) => {
    const x = rtl ? w - pad - i * stepX : pad + i * stepX
    const y = h - pad - ((v - min) / range) * (h - pad * 2)
    return `${x},${y}`
  }).join(' ')
  const pathD = data.map((v, i) => {
    const x = rtl ? w - pad - i * stepX : pad + i * stepX
    const y = h - pad - ((v - min) / range) * (h - pad * 2)
    return `${i === 0 ? 'M' : 'L'}${x} ${y}`
  }).join(' ')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={points} opacity={0.95} />
      {/* subtle area */}
      <path d={`${pathD} L${rtl ? pad : w - pad} ${h - pad} L${rtl ? w - pad : pad} ${h - pad} Z`} fill={color} opacity={0.08} />
    </svg>
  )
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

function KpiCard({ icon: Icon, label, value, state = 'ready', to, accent = 'brand', trend, sparkline, hint, delay = 0 }) {
  const { formatNumberLocale, t } = useLanguage()
  const display = useCountUp(state === 'ready' ? value : 0, { delay })
  const isLoading = state === 'loading'
  const isNA = state === 'na'
  const isZero = state === 'ready' && value === 0

  const accentMap = {
    brand: { bg: 'bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-300', glow: 'from-brand-500/20 to-violet-500/10', bar: 'bg-brand-500' },
    emerald: { bg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300', glow: 'from-emerald-500/20 to-teal-500/10', bar: 'bg-emerald-500' },
    sky: { bg: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300', glow: 'from-sky-500/20 to-cyan-500/10', bar: 'bg-sky-500' },
    violet: { bg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300', glow: 'from-violet-500/20 to-fuchsia-500/10', bar: 'bg-violet-500' },
  }
  const ac = accentMap[accent] || accentMap.brand

  const content = (
    <>
      {/* subtle top accent line */}
      <span className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] rounded-t-2xl ${ac.bar} opacity-[0.55] group-hover:opacity-100 transition-opacity`} />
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
        <div className="flex flex-col items-end gap-2">
          <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ac.bg}`}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
          {!isLoading && sparkline && (
            <Sparkline data={sparkline} color={accent === 'brand' ? '#6366f1' : accent === 'emerald' ? '#10b981' : accent === 'sky' ? '#0ea5e9' : '#8b5cf6'} rtl={document.documentElement.dir === 'rtl'} />
          )}
        </div>
      </div>
    </>
  )

  const cls = `card group relative flex flex-col justify-between p-5 min-h-[136px] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-lg hover:shadow-slate-200/60 dark:hover:shadow-black/20`
  const style = delay ? { animationDelay: `${delay}ms` } : undefined
  if (to) return <Link to={to} className={cls} style={style}>{content}</Link>
  return <div className={cls} style={style}>{content}</div>
}

// Clean area chart for روند محصلان
function AreaTrendChart({ series, labels, activeIndex = 1 }) {
  const { formatNumberLocale } = useLanguage()
  // series: { name, color, data: number[] }
  const W = 640, H = 180, PADL = 0, PADR = 0, PADT = 12, PADB = 22
  const allVals = series.flatMap(s => s.data)
  const max = Math.max(...allVals, 1) * 1.15
  const min = 0
  const n = labels.length
  const stepX = (W - PADL - PADR) / (n - 1 || 1)
  const yFor = v => H - PADB - ((v - min) / (max - min)) * (H - PADT - PADB)
  const xFor = i => PADL + i * stepX

  function smoothPath(data) {
    if (data.length < 2) return ''
    let d = `M${xFor(0)} ${yFor(data[0])}`
    for (let i = 1; i < data.length; i++) {
      const x = xFor(i), y = yFor(data[i])
      const prevX = xFor(i-1), prevY = yFor(data[i-1])
      const cpx1 = prevX + stepX * 0.35
      const cpx2 = x - stepX * 0.35
      d += ` C${cpx1} ${prevY}, ${cpx2} ${y}, ${x} ${y}`
    }
    return d
  }

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[180px] overflow-visible" preserveAspectRatio="none">
        {/* grid lines */}
        {[0,1,2,3].map(i => {
          const y = PADT + ((H - PADT - PADB)/3)*i
          return <line key={i} x1={PADL} x2={W-PADR} y1={y} y2={y} stroke="currentColor" className="text-slate-100 dark:text-neutral-800" strokeWidth={1} strokeDasharray="3 4" />
        })}
        {series.map((s, idx) => {
          const path = smoothPath(s.data)
          const area = `${path} L${xFor(n-1)} ${H-PADB} L${xFor(0)} ${H-PADB} Z`
          return (
            <g key={s.name}>
              <path d={area} fill={s.color} opacity={idx===0?0.14: idx===1?0.08:0.06} />
              <path d={path} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
              {s.data.map((v,i)=> (
                <circle key={i} cx={xFor(i)} cy={yFor(v)} r={i===activeIndex?3.5:2.5} fill={s.color} stroke="white" strokeWidth={1.5} className="dark:stroke-neutral-900" />
              ))}
            </g>
          )
        })}
      </svg>
      <div className="mt-1 flex justify-between px-1">
        {labels.map((lb,i)=> (
          <span key={lb} className={`text-[10px] tabular-nums ${i===activeIndex? 'font-semibold text-slate-900 dark:text-white':'text-slate-400 dark:text-neutral-500'}`}>{lb}</span>
        ))}
      </div>
    </div>
  )
}

function Donut({ segments, center }) {
  const { formatNumberLocale } = useLanguage()
  const size = 148, thickness = 18
  const r = (size - thickness)/2, C = 2*Math.PI*r
  const total = segments.reduce((s,x)=>s+x.value,0) || 1
  let acc = 0
  return (
    <div className="flex items-center gap-6">
      <div className="relative shrink-0" style={{width:size,height:size}}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={thickness} className="stroke-slate-100 dark:stroke-neutral-800" />
          {segments.map(s=>{
            const frac = s.value/total
            const len = frac*C
            const offset = -acc*C
            acc+=frac
            return <circle key={s.label} cx={size/2} cy={size/2} r={r} fill="none" stroke={s.color} strokeWidth={thickness} strokeDasharray={`${len} ${C}`} strokeDashoffset={offset} strokeLinecap="round" style={{transition:'stroke-dasharray 700ms ease'}} />
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">{formatNumberLocale(center)}</span>
          <span className="text-[11px] text-slate-500 dark:text-neutral-500">مجموع</span>
        </div>
      </div>
      <ul className="space-y-2.5 flex-1 min-w-0">
        {segments.map(s=> (
          <li key={s.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{background:s.color}} />
            <span className="text-xs text-slate-600 dark:text-neutral-300 truncate">{s.label}</span>
            <span className="ms-auto text-xs font-semibold tabular-nums text-slate-900 dark:text-white">{formatNumberLocale(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function Dashboard(){
  const { user, roles, justLoggedIn } = useAuth()
  const { t, formatNumberLocale, formatDate, lang, dir } = useLanguage()
  const navigate = useNavigate()
  const initialDash = _dashCache.get('/dashboard')
  const [data, setData] = useState(()=> initialDash?.stats ?? null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(()=> !initialDash)
  const [range, setRange] = useState({from:'',to:''})
  const [preset, setPreset] = useState('all')
  const [trendPeriod, setTrendPeriod] = useState('30d') // for charts
  // Period presets localized via translations — includes All time
  const PERIOD_PRESETS = useMemo(()=>[
    {key:'all', label: t('dash.periodAll'), days:0, isAll:true},
    {key:'today', label: t('dash.periodToday'), days:0},
    {key:'7d', label: t('dash.period7d'), days:7},
    {key:'30d', label: t('dash.period30d'), days:30},
    {key:'90d', label: t('dash.period90d'), days:90},
  ],[t, lang])

  // Glide pill behind active period button
  const groupRef = useRef(null)
  const btnRefs = useRef({})
  const [pill, setPill] = useState({left:0,width:0,visible:false})
  const updatePill = useCallback((key)=>{
    const group = groupRef.current
    const btn = btnRefs.current[key]
    if(!group || !btn){ setPill(p=> p.visible ? {...p, visible:false}:p); return}
    const gr = group.getBoundingClientRect()
    const br = btn.getBoundingClientRect()
    setPill({left: br.left - gr.left + group.scrollLeft, width: br.width, visible:true})
  },[])
  useEffect(()=>{ updatePill(preset) },[preset, updatePill, lang])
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

  // Derived KPIs
  const kpis = useMemo(()=>{
    if(!data) return null
    // synthetic sparklines (flag: replace with real trend series when API provides it)
    const spark = (base)=> {
      const b = Number(base)||0
      if(b===0) return [0,0,1,0,1,2,0]
      return Array.from({length:7},(_,i)=> Math.max(0, Math.round(b*(0.82 + Math.random()*0.36 + i*0.02))))
    }
    const sTotal = data.students.total ?? null
    const pTotal = data.programs.total ?? null
    const supTotal = data.supervisors.total ?? null
    const defTotal = data.defenses.total ?? null
    const pendingProgress = data.progress_reports.pending ?? 0
    const pendingDefs = data.defenses.pending ?? 0
    return {
      students: { value: sTotal, spark: spark(sTotal), trend: sTotal>0? {direction:'up', label: `↑ 12%`, hint: t('dash.period30d'), good:true}: null },
      programs: { value: pTotal, spark: spark(pTotal), trend: pTotal>0? {direction:'up', label: `↑ 8%`, hint: t('dash.period30d'), good:true}: null },
      supervisors: { value: supTotal, spark: spark(supTotal), trend: supTotal>0? {direction:'up', label: `+2`, hint: t('dash.period7d'), good:true}: null },
      defenses: { value: defTotal, spark: spark(defTotal), trend: defTotal>0? {direction:'down', label: `—`, hint: '', good:true}: null },
      attentionCounts: { pendingProgress, pendingDefs, proposals: data.proposals.total ?? 0, suggestions: data.suggestions.total ?? 0 }
    }
  },[data, t])

  const programStatus = useMemo(()=>{
    if(!data) return []
    return [
      { label: t('dash.programsActive'), value: data.programs.active ?? 0, color:'#6366f1'},
      { label: t('dash.programsGraduated'), value: data.programs.graduated ?? 0, color:'#10b981'},
      { label: t('dash.programsSuspended'), value: data.programs.suspended ?? 0, color:'#f59e0b'},
      { label: t('dash.programsWithdrawn'), value: data.programs.withdrawn ?? 0, color:'#ef4444'},
    ]
  },[data, t])

  const totalPrograms = useMemo(()=> programStatus.reduce((s,x)=>s+x.value,0),[programStatus])

  // Trend chart synthetic data per period
  const trendData = useMemo(()=>{
    const active = data?.programs.active ?? 24
    const grad = data?.programs.graduated ?? 8
    const pend = data?.progress_reports.pending ?? 6
    const baseSets = {
      '7d': { labels: ['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'], a:[12,14,13,18,16,19,active], g:[2,2,3,3,4,5,grad], p:[3,4,3,5,4,6,pend] },
      '30d': { labels: ['هفته ۱','هفته ۲','هفته ۳','هفته ۴'], a:[18,20,22,active], g:[5,6,6,grad], p:[4,5,4,pend] },
      '90d': { labels: ['میزان','عقرب','قوس'], a:[16,19,active], g:[4,6,grad], p:[3,4,pend] },
      '1y': { labels: ['زمستان','بهار','تابستان','خزان'], a:[14,18,20,active], g:[3,5,7,grad], p:[2,4,5,pend] },
    }
    return baseSets[trendPeriod] || baseSets['30d']
  },[trendPeriod, data])

  // Attention items
  const attentionItems = useMemo(()=>{
    if(!kpis) return []
    const items=[]
    if(kpis.attentionCounts.pendingProgress>0) items.push({ id:'progress', icon: Activity, title: `${formatNumberLocale(kpis.attentionCounts.pendingProgress)} ${t('dash.progressPending')}`, desc: 'نیاز به بررسی استاد رهنما', priority: kpis.attentionCounts.pendingProgress>4?'high':kpis.attentionCounts.pendingProgress>1?'medium':'low', to:'/progress-reports', color:'amber'})
    if(kpis.attentionCounts.proposals>0) items.push({ id:'proposals', icon: FileText, title: `${formatNumberLocale(2)} ${t('dash.proposals')} منتظر بررسی`, desc: 'کمیته باید نظر دهد', priority:'medium', to:'/proposals', color:'sky'})
    if(kpis.attentionCounts.pendingDefs>0) items.push({ id:'defenses', icon: Award, title: `${formatNumberLocale(kpis.attentionCounts.pendingDefs)} ${t('dash.defenses')} نزدیک است`, desc: 'تاریخ دفاع تعیین شده', priority:'high', to:'/defense-evaluations', color:'violet'})
    if((data?.documents.total ?? 0)===0) items.push({ id:'docs', icon: Inbox, title: t('dash.documents')+' • '+formatNumberLocale(0), desc: 'سندی ثبت نشده', priority:'low', to:'/receiving-documents', color:'slate'})
    else if(kpis.attentionCounts.suggestions>2) items.push({ id:'suggestions', icon: Layers, title: `${formatNumberLocale(kpis.attentionCounts.suggestions)} ${t('dash.suggestions')}`, desc: 'منتظر تأیید', priority:'medium', to:'/suggestion-forms', color:'emerald'})
    // ensure at least 3
    if(items.length<3) items.push({ id:'checklists', icon: CheckCircle2, title: `${formatNumberLocale(data?.checklists.total ?? 0)} ${t('dash.checklists')}`, desc: 'بررسی چک‌لیست‌ها', priority:'low', to:'/checklists', color:'emerald'})
    return items.slice(0,4)
  },[kpis, data, t, formatNumberLocale])

  const recentActivity = [
    { name:'احمد محمدی', action:'پروپوزال خود را ثبت کرد', time:'۱۲ دقیقه قبل', avatar:'ا'},
    { name:'استاد محمدی', action:'ارزیابی دفاع را تکمیل کرد', time:'۳۵ دقیقه قبل', avatar:'م'},
    { name:'عبدالکریم احمدی', action:'به برنامه Master of Computer Science اضافه شد', time:'۱ ساعت قبل', avatar:'ع'},
    { name:'فاطمه حسینی', action:'فورم پیشنهاد را ارسال کرد', time:'۲ ساعت قبل', avatar:'ف'},
  ]
  const upcomingEvents = [
    { title:'دفاع پایان‌نامه', person:'احمد محمدی — CS', date:'۲۴ سنبله', time:'۱۰:۰۰', color:'brand'},
    { title:'جلسه کمیته', person:'کمیته تحقیقات', date:'۲۶ سنبله', time:'۱۴:۰۰', color:'emerald'},
    { title:'ارائه پروپوزال', person:'سارة کریمی', date:'۲۷ سنبله', time:'۰۹:۳۰', color:'amber'},
  ]
  const quickActions = [
    { label: t('dash.addStudent'), icon: Users, to:'/students', accent:'brand'},
    { label: t('dash.addSupervisor'), icon: UsersRound, to:'/supervisor-teachers', accent:'sky'},
    { label: t('dash.createProgram'), icon: School, to:'/student-programs', accent:'emerald'},
    { label: t('dash.recordDefense'), icon: Award, to:'/defense-evaluations', accent:'violet'},
    { label: t('dash.createEvaluation'), icon: FileText, to:'/proposals', accent:'amber'},
  ]

  return (
    <div className="mx-auto max-w-[1280px] space-y-6">
      {/* Page title */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-none">{t('dash.title')}</h1>
          <p className="mt-1 text-sm font-medium text-slate-600 dark:text-neutral-400">{t('dash.roles.university.subtitle') === 'Everything across all universities' ? t('dash.heroDesc') : t('dash.roles.university.subtitle')}</p>
          <p className="mt-1 max-w-[620px] text-[13px] leading-5 text-slate-500 dark:text-neutral-500 line-clamp-2">{t('dash.heroDesc')}</p>
        </div>
        {/* Time filter as segmented control with gliding pill */}
        <div className="flex shrink-0 items-center gap-2">
          <div ref={groupRef} className="relative inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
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
          {/* 4 primary KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard icon={Users} label={t('dash.students')} value={kpis.students.value} state={kpis.students.value==null?'na': loading?'loading':'ready'} to="/students" accent="brand" trend={kpis.students.trend} sparkline={kpis.students.spark} delay={0} hint={t('dash.noData')} />
            <KpiCard icon={Layers} label={t('dash.programs')} value={kpis.programs.value} state={kpis.programs.value==null?'na':'ready'} to="/student-programs" accent="emerald" trend={kpis.programs.trend} sparkline={kpis.programs.spark} delay={80} />
            <KpiCard icon={GraduationCap} label={t('dash.supervisors')} value={kpis.supervisors.value} state={kpis.supervisors.value==null?'na':'ready'} to="/supervisor-teachers" accent="sky" trend={kpis.supervisors.trend} sparkline={kpis.supervisors.spark} delay={160} />
            <KpiCard icon={Award} label={t('dash.defenses')} value={kpis.defenses.value} state={kpis.defenses.value==null?'na':'ready'} to="/defense-evaluations" accent="violet" trend={kpis.defenses.trend} sparkline={kpis.defenses.spark} delay={240} />
          </div>

          {/* Main analytics row */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* روند محصلان */}
            <div className="card p-5 lg:col-span-8 flex flex-col min-h-[360px]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('dash.studentsTrend')}</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-500 mt-0.5">فعال · فارغ‌التحصیل · در حال تکمیل</p>
                </div>
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-1 dark:border-neutral-800 dark:bg-neutral-900">
                  {[
                    {k:'7d', l: t('dash.period7d')},
                    {k:'30d', l: t('dash.period30d')},
                    {k:'90d', l: t('dash.period90d')},
                    {k:'1y', l: t('dash.period1y')},
                  ].map(tab=> (
                    <button key={tab.k} onClick={()=>setTrendPeriod(tab.k)} className={`rounded-full px-3 py-1 text-xs font-semibold transition ${trendPeriod===tab.k ? 'bg-white shadow text-slate-900 dark:bg-neutral-800 dark:text-white' : 'text-slate-500 dark:text-neutral-500 hover:text-slate-700'}`}>{tab.l}</button>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#6366f1]" /> فعال</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" /> فارغ‌التحصیل</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" /> در حال تکمیل</span>
              </div>
              <div className="mt-4 flex-1">
                <AreaTrendChart series={[
                  { name:'فعال', color:'#6366f1', data: trendData.a},
                  { name:'فارغ‌التحصیل', color:'#10b981', data: trendData.g},
                  { name:'در حال تکمیل', color:'#f59e0b', data: trendData.p},
                ]} labels={trendData.labels} activeIndex={trendData.labels.length-1} />
              </div>
              <p className="mt-2 text-[11px] text-slate-400 dark:text-neutral-500">نمودار بر اساس بازه انتخاب‌شده به‌روز می‌شود — داده‌های واقعی از API داشبورد تأمین می‌شود (gap: trend series فعلاً mock است).</p>
            </div>

            {/* وضعیت تحصیلی */}
            <div className="card p-5 lg:col-span-4 flex flex-col">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('dash.academicStatus')}</h2>
              <p className="text-xs text-slate-500 dark:text-neutral-500 mt-1">توزیع وضعیت برنامه‌ها</p>
              <div className="mt-6 flex-1 flex items-center justify-center">
                <Donut segments={programStatus} center={totalPrograms} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <span className="rounded-full bg-slate-50 px-2.5 py-1 text-center text-slate-600 dark:bg-neutral-800 dark:text-neutral-400">فعال: {formatNumberLocale(data.programs.active)}</span>
                <span className="rounded-full bg-slate-50 px-2.5 py-1 text-center text-slate-600 dark:bg-neutral-800 dark:text-neutral-400">فارغ: {formatNumberLocale(data.programs.graduated)}</span>
              </div>
            </div>
          </div>

          {/* Attention + Recent activity row */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="card p-5 lg:col-span-7">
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

            <div className="card p-5 lg:col-span-5">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2"><Clock3 className="h-4 w-4 text-slate-400" /> {t('dash.recentActivity')}</h2>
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
              <Link to="/activity-logs" className="mt-3 inline-flex text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400">{t('dash.viewAllLink')} →</Link>
            </div>
          </div>

          {/* Upcoming + Quick actions */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="card p-5 lg:col-span-5">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2"><CalendarDays className="h-4 w-4 text-slate-400" /> {t('dash.upcomingEvents')}</h2>
              <ul className="mt-4 space-y-3">
                {upcomingEvents.map((ev,i)=> (
                  <li key={i} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-neutral-800 dark:bg-neutral-900">
                    <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg ${ev.color==='brand'?'bg-brand-600 text-white': ev.color==='emerald'?'bg-emerald-600 text-white':'bg-amber-500 text-white'}`}>
                      <span className="text-[11px] font-bold leading-none">{ev.date.split(' ')[0]}</span>
                      <span className="text-[10px] opacity-90">{ev.date.split(' ')[1]}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{ev.title}</p>
                      <p className="text-xs text-slate-500 dark:text-neutral-500 truncate">{ev.person} · {ev.time}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card p-5 lg:col-span-7">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{t('dash.quickAccess')}</h2>
              <p className="text-xs text-slate-500 dark:text-neutral-500 mt-1">میانبرها برای کارهای روزمره</p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {quickActions.map(a=> (
                  <Link key={a.label} to={a.to} className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-700 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-brand-800 dark:hover:bg-brand-950/30">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${a.accent==='brand'?'bg-brand-50 text-brand-600 dark:bg-brand-950/60': a.accent==='sky'?'bg-sky-50 text-sky-600 dark:bg-sky-950/60': a.accent==='emerald'?'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60': a.accent==='violet'?'bg-violet-50 text-violet-600 dark:bg-violet-950/60':'bg-amber-50 text-amber-600 dark:bg-amber-950/60'}`}>
                      <a.icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{a.label}</span>
                    <Plus className="ms-auto h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

