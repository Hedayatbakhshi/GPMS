import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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

// Ambient aura across the WHOLE card — the accent tint washes the glass
// surface on hover so the card reads as glowing frosted glass (the icon-chip
// glow above is the focused version of the same effect).
const AURAS = {
  brand: 'from-brand-400/15 via-brand-300/5 to-transparent',
  emerald: 'from-emerald-400/15 via-emerald-300/5 to-transparent',
  amber: 'from-amber-400/15 via-amber-300/5 to-transparent',
  rose: 'from-rose-400/15 via-rose-300/5 to-transparent',
  sky: 'from-sky-400/15 via-sky-300/5 to-transparent',
  violet: 'from-violet-400/15 via-violet-300/5 to-transparent',
}

// Counts from 0 → target with an ease-out curve. Starts after `delay` so it
// lines up with the card's entrance animation; skipped entirely for
// non-numeric values and prefers-reduced-motion users.
function useCountUp(target, { duration = 900, delay = 0 } = {}) {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    if (typeof target !== 'number' || !Number.isFinite(target)) {
      setDisplay(target)
      return
    }
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(target)
      return
    }
    let raf = 0
    let timer = 0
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
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [target, duration, delay])

  return display
}

// When `to` is given the card becomes a link (dashboard click-through): the
// whole card navigates to the matching list page and shows a chevron on hover.
export default function StatCard({ icon: Icon, label, value, hint, accent = 'brand', delay = 0, to, entrance = false }) {
  const { formatNumberLocale } = useLanguage()
  const display = useCountUp(value, { delay })

  const body = (
    <>
      {/* Ambient aura — a soft accent wash across the glass, fading in on
          hover (z-index -1 paints it above the card's glass but below its
          content). */}
      <span
        aria-hidden
        className={`card-aura pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-gradient-to-br opacity-0 transition-opacity duration-500 group-hover:opacity-100 ${AURAS[accent] ?? AURAS.brand}`}
      />
      <div className="flex items-start justify-between">
      <div>
        <p className="text-sm font-medium text-slate-500 dark:text-neutral-400">{label}</p>
        <p className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
          {formatNumberLocale(display) ?? '—'}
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
      <span aria-hidden className="dash-handlebar" />
    </>
  )

  const cls = `card dash-card-hover group relative block p-5 ${entrance ? 'dashboard-card-entrance' : 'card-entrance'}`
  // No inline delay when 0 — an inline value would override the CSS
  // row-grouping delays (.stat-grid) that make a whole row rise together.
  const style = delay ? { animationDelay: `${delay}ms` } : undefined

  if (to) {
    return (
      <Link to={to} className={cls} style={style} title={label}>
        {body}
      </Link>
    )
  }
  return (
    <div className={cls} style={style}>
      {body}
    </div>
  )
}
