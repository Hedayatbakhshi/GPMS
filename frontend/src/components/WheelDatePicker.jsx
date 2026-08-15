import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'

const ROW_H = 40
const VISIBLE = 5

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

const pad = (n) => String(n).padStart(2, '0')

/**
 * One scrolling wheel column (iOS-style). Drag, mouse-wheel, or arrow keys;
 * on release it snaps to the nearest row with a springy transition and a
 * soft tick. The visible window fades at top/bottom (mask) and the selected
 * row sits in a highlighted band.
 */
function WheelColumn({ items, index, onChange, ariaLabel }) {
  const dragRef = useRef(null)
  const [drag, setDrag] = useState(0)
  const [dragging, setDragging] = useState(false)

  const centerY = Math.floor(VISIBLE / 2) * ROW_H

  const moveTo = (next) => {
    const clamped = clamp(next, 0, items.length - 1)
    if (clamped !== index) {
      onChange(clamped)
    }
  }

  const onPointerDown = (e) => {
    dragRef.current = {
      startY: e.clientY,
      startIndex: index,
      drag: 0,
      velocity: 0,
      lastY: e.clientY,
      lastT: performance.now(),
      active: true,
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already inactive */
    }
    setDragging(true)
  }

  const onPointerMove = (e) => {
    const d = dragRef.current
    if (!d?.active) return
    const now = performance.now()
    const dy = e.clientY - d.lastY
    const dt = Math.max(1, now - d.lastT)
    d.velocity = 0.8 * d.velocity + 0.2 * (dy / dt)
    d.lastY = e.clientY
    d.lastT = now
    d.drag = e.clientY - d.startY
    setDrag(clamp(d.drag, -items.length * ROW_H, items.length * ROW_H))
  }

  const endDrag = () => {
    const d = dragRef.current
    dragRef.current = null
    if (!d?.active) return
    // Momentum: keep gliding by the release velocity, then snap.
    const glide = clamp(d.velocity * 140, -3 * ROW_H, 3 * ROW_H)
    const target = d.startIndex - Math.round((d.drag + glide) / ROW_H)
    setDrag(0)
    setDragging(false)
    moveTo(target)
  }

  const onWheel = (e) => {
    moveTo(index + (e.deltaY > 0 ? 1 : -1))
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveTo(index + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveTo(index - 1)
    }
  }

  const shift = index * ROW_H - drag

  return (
    <div
      className="relative w-20 touch-none select-none overflow-hidden outline-none"
      style={{ height: ROW_H * VISIBLE, maskImage: 'linear-gradient(to bottom, transparent, black 28%, black 72%, transparent)' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
      tabIndex={0}
      role="listbox"
      aria-label={ariaLabel}
      aria-activedescendant={`${ariaLabel}-${index}`}
    >
      {/* Selected-row highlight band (behind the list) */}
      <div
        className="pointer-events-none absolute inset-x-0 rounded-xl bg-brand-600/10 dark:bg-brand-400/10"
        style={{ top: centerY, height: ROW_H }}
      />
      <ul
        className="absolute inset-x-0 flex flex-col items-center"
        style={{
          transform: `translateY(${centerY - shift}px)`,
          transition: dragging ? 'none' : 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {items.map((item, i) => (
          <li
            key={item}
            id={`${ariaLabel}-${i}`}
            role="option"
            aria-selected={i === index}
            className={`flex h-10 w-full items-center justify-center text-sm tabular-nums transition-colors ${
              i === index ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-neutral-500'
            }`}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * iOS-style glass date picker popover. Opens with `open`, shows a frosted
 * panel with Day / Month / Year wheels, and calls `onChange('YYYY-MM-DD')`
 * when the user confirms. `labels` supplies localized strings.
 */
export default function WheelDatePicker({ open, value, onClose, onChange, labels = {} }) {
  const [day, setDay] = useState(1)
  const [month, setMonth] = useState(1)
  const [year, setYear] = useState(() => new Date().getFullYear())

  // Sync wheels to `value` each time the picker opens.
  useEffect(() => {
    if (!open) return
    const [y, m, d] = (value || '').split('-').map(Number)
    setYear(y || new Date().getFullYear())
    setMonth(m || new Date().getMonth() + 1)
    setDay(d || 1)
  }, [open, value])

  // Escape closes; lock background scroll while open.
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  const now = new Date()
  const years = Array.from({ length: 13 }, (_, i) => now.getFullYear() - 12 + i)
  const daysInMonth = new Date(year, month, 0).getDate()
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)
  const effDay = Math.min(day, daysInMonth)

  const done = () => {
    onChange(`${year}-${pad(month)}-${pad(effDay)}`)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-black/25 backdrop-blur-[2px] dark:bg-black/30" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-900/50">
        <div className="flex items-center justify-between">
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
            aria-label={labels.cancel ?? 'Cancel'}
          >
            <X className="h-5 w-5" />
          </button>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-neutral-200">{labels.title ?? 'Pick a date'}</h3>
          <button
            onClick={done}
            className="rounded-xl p-1.5 text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/50"
            aria-label={labels.done ?? 'Done'}
          >
            <Check className="h-5 w-5" />
          </button>
        </div>

        {/* Column headers */}
        <div className="mt-3 flex justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-neutral-500">
          <span className="w-20 text-center">{labels.day ?? 'Day'}</span>
          <span className="w-20 text-center">{labels.month ?? 'Month'}</span>
          <span className="w-20 text-center">{labels.year ?? 'Year'}</span>
        </div>

        <div className="mt-1 flex items-stretch justify-center gap-1">
          <WheelColumn items={days} index={effDay - 1} onChange={(i) => setDay(i + 1)} ariaLabel="day" />
          <WheelColumn
            items={Array.from({ length: 12 }, (_, i) => i + 1)}
            index={month - 1}
            onChange={(i) => setMonth(i + 1)}
            ariaLabel="month"
          />
          <WheelColumn items={years} index={years.indexOf(year)} onChange={(i) => setYear(years[i])} ariaLabel="year" />
        </div>

        <p className="mt-4 text-center text-lg font-bold tabular-nums text-slate-900 dark:text-white">
          {pad(effDay)} / {pad(month)} / {year}
        </p>
      </div>
    </div>
  )
}
