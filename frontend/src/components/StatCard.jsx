import { useLanguage } from '../context/LanguageContext'

const ACCENTS = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
}

// Aurora halo behind each icon chip — a soft two-tone blurred gradient that
// matches the chip's accent. Hidden by default; fades in on card hover.
const GLOWS = {
  brand: 'from-indigo-500/25 to-violet-500/15',
  emerald: 'from-emerald-500/25 to-teal-400/15',
  amber: 'from-amber-500/25 to-orange-400/15',
  rose: 'from-rose-500/25 to-pink-400/15',
  sky: 'from-sky-500/25 to-cyan-400/15',
  violet: 'from-violet-500/25 to-fuchsia-400/15',
}

export default function StatCard({ icon: Icon, label, value, hint, accent = 'brand', delay = 0 }) {
  const { formatNumber } = useLanguage()

  return (
    <div className="card card-hover group p-5 card-entrance" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-neutral-400">{label}</p>
          <p className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {formatNumber(value) ?? '—'}
          </p>
          {hint && <p className="mt-1 text-xs text-slate-400 dark:text-neutral-500">{hint}</p>}
        </div>
        <span className="relative">
          <span
            aria-hidden
            className={`absolute -inset-1 rounded-3xl bg-gradient-to-br blur-md opacity-0 transition-opacity duration-500 group-hover:opacity-100 ${GLOWS[accent] ?? GLOWS.brand}`}
          />
          <span
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${ACCENTS[accent] ?? ACCENTS.brand}`}
          >
            <Icon className="h-5.5 w-5.5" />
          </span>
        </span>
      </div>
    </div>
  )
}
