import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'

/**
 * Lightweight, dependency-free SVG charts (no recharts). Two primitives:
 *
 *  - DonutChart — a single-ring donut with a center total, used for the
 *    program-status distribution on the dashboard.
 *  - BarChart — animated horizontal bars with labels, used for the
 *    research pipeline.
 *
 * Both animate in on mount with a CSS transition and respect
 * prefers-reduced-motion via the shared CSS.
 */

const TAU = Math.PI * 2

/**
 * DonutChart
 * segments:    [{ label, value, color }] — color is a hex/tailwind-safe value.
 * size:        outer diameter in px. thickness: ring width in px.
 * center:      { value, label } shown in the middle of the ring.
 * showPercent: also show each segment's share of the total in the legend.
 */
export function DonutChart({ segments = [], size = 180, thickness = 22, center, showPercent = false, className = '' }) {
  const { formatNumberLocale } = useLanguage()
  const [ready, setReady] = useState(false)
  const timer = useRef(null)

  useEffect(() => {
    // Kick off the ring-draw transition one frame after mount.
    timer.current = setTimeout(() => setReady(true), 50)
    return () => clearTimeout(timer.current)
  }, [])

  const total = segments.reduce((sum, s) => sum + (s.value || 0), 0)
  const radius = (size - thickness) / 2
  const circumference = TAU * radius
  let acc = 0

  const arcs = segments.map((s) => {
    const frac = total > 0 ? s.value / total : 0
    const arc = { ...s, start: acc, end: acc + frac }
    acc += frac
    return arc
  })

  return (
    <div className={`flex flex-wrap items-center justify-center gap-6 min-w-0 w-full ${className}`}>
      <div className="relative shrink-0 min-w-0 aspect-square" style={{ maxWidth: size, maxHeight: size }} role="img" aria-label="Donut chart">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={thickness}
            className="stroke-slate-100 dark:stroke-neutral-800"
          />
          {total > 0 &&
            arcs.map((a, i) => (
              <circle
                key={a.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={a.color}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max((a.end - a.start) * circumference, 2)} ${circumference}`}
                strokeDashoffset={-a.start * circumference}
                className="donut-arc"
                style={{ transitionDelay: `${i * 80}ms`, opacity: ready ? 1 : 0 }}
              />
            ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{formatNumberLocale(center?.value ?? total)}</span>
          <span className="text-xs text-slate-500 dark:text-neutral-500">{center?.label ?? ''}</span>
        </div>
      </div>

      {/* Legend */}
      <ul className="space-y-2">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="text-slate-600 dark:text-neutral-300">{s.label}</span>
            <span className="ms-auto flex items-center gap-1.5 ps-4 tabular-nums">
              {showPercent && (
                <span className="text-[11px] text-slate-400 dark:text-neutral-500">
                  {Math.round((((s.value || 0) / (total || 1))) * 100)}%
                </span>
              )}
              <span className="font-semibold text-slate-900 dark:text-white">{formatNumberLocale(s.value)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * VerticalBarChart — vertical animated bars with percentages.
 * items: [{ label, value, color }]
 * total: optional total for percentage calculation (defaults to sum of values).
 * showPercent: show percentage labels above bars (default true).
 */
export function VerticalBarChart({ items = [], total, showPercent = true, className = '' }) {
  const { formatNumberLocale } = useLanguage()
  const [ready, setReady] = useState(false)
  const timer = useRef(null)

  useEffect(() => {
    timer.current = setTimeout(() => setReady(true), 80)
    return () => clearTimeout(timer.current)
  }, [])

  const sum = total ?? items.reduce((s, i) => s + (i.value ?? 0), 0)
  const peak = Math.max(1, ...items.map((i) => i.value ?? 0))

  return (
    <div className={`flex flex-col ${className}`}>
      {/* Bars area */}
      <div className="flex flex-1 items-end justify-center gap-4" style={{ height: 180 }}>
        {items.map((item, i) => {
          const val = item.value ?? 0
          const pct = peak > 0 ? (val / peak) * 100 : 0
          const pctOfTotal = sum > 0 ? Math.round((val / sum) * 100) : 0
          return (
            <div key={item.label} className="flex flex-1 flex-col items-center justify-end" style={{ maxWidth: 80 }}>
              {/* Percentage + value */}
              {showPercent && val > 0 && (
                <div className="mb-1 flex flex-col items-center">
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">{pctOfTotal}%</span>
                  <span className="text-[10px] tabular-nums text-slate-500 dark:text-neutral-500">{formatNumberLocale(val)}</span>
                </div>
              )}
              {/* Bar */}
              <div
                className="w-full rounded-t-lg transition-[height] duration-700 ease-out"
                style={{
                  height: ready ? `${pct}%` : '0%',
                  backgroundColor: item.color,
                  transitionDelay: `${i * 100}ms`,
                  minHeight: val > 0 ? 4 : 0,
                }}
              />
            </div>
          )
        })}
      </div>
      {/* Labels */}
      <div className="mt-2 flex justify-center gap-4 border-t border-slate-200 pt-2 dark:border-neutral-700">
        {items.map((item) => (
          <div key={item.label} className="flex flex-1 items-center justify-center gap-1.5" style={{ maxWidth: 80 }}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="truncate text-xs text-slate-600 dark:text-neutral-300">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * BarChart — horizontal animated bars.
 * items: [{ label, value, color, icon?, hint? }]
 * max:   optional override for the 100% scale (defaults to max value).
 */
export function BarChart({ items = [], max, className = '' }) {
  const { formatNumberLocale } = useLanguage()
  const [ready, setReady] = useState(false)
  const timer = useRef(null)

  useEffect(() => {
    timer.current = setTimeout(() => setReady(true), 80)
    return () => clearTimeout(timer.current)
  }, [])

  const peak = max ?? Math.max(1, ...items.map((i) => i.value ?? 0))

  return (
    <div className={`space-y-3 ${className}`}>
      {items.map((item, i) => {
        const pct = Math.max(0, Math.min(100, ((item.value ?? 0) / peak) * 100))
        return (
          <div key={item.label} className="flex items-center gap-3">
            <div className="flex w-28 shrink-0 items-center gap-2 text-sm">
              {item.icon && <span className="shrink-0 text-slate-500 dark:text-neutral-500">{item.icon}</span>}
              <span className="truncate text-slate-600 dark:text-neutral-300" title={item.label}>
                {item.label}
              </span>
            </div>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-neutral-800">
              <div
                className="h-full rounded-full transition-[width] duration-700 ease-out"
                style={{
                  width: ready ? `${pct}%` : '0%',
                  backgroundColor: item.color,
                  transitionDelay: `${i * 90}ms`,
                }}
              />
            </div>
            <span className="w-10 shrink-0 text-end text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatNumberLocale(item.value ?? 0)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
