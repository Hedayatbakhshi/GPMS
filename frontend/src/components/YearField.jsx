import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { calendarYearToGregorian, gregorianYearToCalendar, resolveCalendar, toLocalDigits } from '../utils/calendars'

const rootFontPx =
  typeof document !== 'undefined'
    ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    : 16
const ROW_H = 2.5 * rootFontPx
const VISIBLE = 5

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

// Shared tick sound played each time a wheel snaps to a new value. Created
// lazily so browsers without audio / autoplay-blocked contexts don't break.
let tickAudio
function playTick() {
  try {
    if (!tickAudio) {
      tickAudio = new Audio('/tick.wav')
      tickAudio.preload = 'auto'
    }
    tickAudio.currentTime = 0
    tickAudio.play()
  } catch {
    /* audio unavailable — ignore */
  }
}

function YearColumn({ items, index, onChange, ariaLabel }) {
  const dragRef = useRef(null)
  const [drag, setDrag] = useState(0)
  const [dragging, setDragging] = useState(false)
  const centerY = Math.floor(VISIBLE / 2) * ROW_H

  const moveTo = (next) => {
    const clamped = clamp(next, 0, items.length - 1)
    if (clamped !== index) {
      onChange(clamped)
      playTick()
    }
  }

  const onPointerDown = (e) => {
    dragRef.current = {
      startY: e.clientY, startIndex: index, drag: 0, velocity: 0,
      lastY: e.clientY, lastT: performance.now(), active: true,
      lastTickRow: index,
    }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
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
    // Bound the drag by the actual content: the centred value may travel at
    // most half a row past the first/last row, so an end row can never be
    // dragged far out of the wheel and left dangling — the release simply
    // snaps it back to the end. The centred row is startIndex - drag/ROW_H;
    // its range [-0.5, items.length - 0.5] maps to the drag interval below.
    setDrag(clamp(d.drag, ROW_H * (d.startIndex - items.length + 0.5), ROW_H * (d.startIndex + 0.5)))
    // iPhone-style: tick each time a number crosses into the selected
    // band. The centered number is startIndex - drag/ROW_H rounded, so a
    // tick only fires after a number travels half a row into the band —
    // jiggling within the same selected row stays silent (floor() here
    // would tick on the very first pixel of drag). Clamping to the list
    // keeps the end silent: dragging past the first/last number into the
    // empty overscroll area no longer ticks.
    const tickRow = clamp(Math.round(d.startIndex - d.drag / ROW_H), 0, items.length - 1)
    const crossed = Math.abs(tickRow - d.lastTickRow)
    for (let i = 0; i < crossed; i++) {
      playTick()
    }
    d.lastTickRow = tickRow
  }

  // End of touch/mouse drag: compute momentum-based "glide" offset from
  // the last tracked velocity, then snap to the nearest year row.
  const endDrag = () => {
    const d = dragRef.current
    dragRef.current = null
    if (!d?.active) return
    // velocity * 140 converts px/ms to a px offset over ~140ms of glide
    const glide = clamp(d.velocity * 140, -3 * ROW_H, 3 * ROW_H)
    const target = d.startIndex - Math.round((d.drag + glide) / ROW_H)
    setDrag(0)
    setDragging(false)
    moveTo(target)
  }

  const onWheel = (e) => moveTo(index + (e.deltaY > 0 ? 1 : -1))
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveTo(index + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveTo(index - 1) }
  }

  const shift = index * ROW_H - drag

  return (
    <div
      className="relative w-24 touch-none select-none overflow-hidden outline-none"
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
      <div className="pointer-events-none absolute inset-x-0 rounded-xl bg-brand-600/10 dark:bg-brand-400/10" style={{ top: centerY, height: ROW_H }} />
      <ul
        className="absolute inset-x-0 flex flex-col items-center"
        style={{
          transform: `translateY(${centerY - shift}px)`,
          transition: dragging ? 'none' : 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {items.map((item, i) => (
          <li
            key={`${ariaLabel}-${i}`}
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
 * Year-only scroll picker with calendar conversion, mirroring the date
 * picker. The stored value stays a plain Gregorian year; the control shows
 * and lets the user pick the year in the active calendar (auto by language
 * + toggle), converting on confirm. No month or day — just the year.
 */
export default function YearField({ value, onChange, min = 1990, max = 2100, placeholder, required, calendar, label, westernDigits }) {
  const { t, lang, calendar: ctxCalendar, setCalendar, effectiveCalendar } = useLanguage()

  // Raw preference: an explicit prop wins, otherwise the app-level one.
  const pref = calendar ?? ctxCalendar
  const effective = calendar !== undefined ? resolveCalendar(calendar, lang) : effectiveCalendar

  const [open, setOpen] = useState(false)

  const storedNum = Number(value)
  const calValue = storedNum ? gregorianYearToCalendar(storedNum, effective) : null

  // Year window in the active calendar, derived from the Gregorian bounds.
  // If the stored value falls outside, it is appended so the wheel always
  // shows the actual value (same as the date picker).
  // Build the year list in the active calendar. The stored value is always
  // Gregorian; we convert to the display calendar for the wheel.
  let years = Array.from({ length: max - min + 1 }, (_, i) => gregorianYearToCalendar(min + i, effective))
  // If the stored value falls outside the min/max range in this calendar,
  // append it so the wheel always shows the actual value (never empty).
  if (calValue && !years.includes(calValue)) {
    years = [...years, calValue].sort((a, b) => a - b)
  }
  const defaultIdx = Math.floor(years.length / 2)

  const [idx, setIdx] = useState(defaultIdx)

  useEffect(() => {
    if (open) {
      setIdx(calValue ? clamp(years.indexOf(calValue), 0, years.length - 1) : defaultIdx)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value, effective, calValue])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'Enter') {
        onChange(String(calendarYearToGregorian(years[idx], effective)))
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idx, effective])

  const digits = westernDigits ? String : (n) => toLocalDigits(n, lang)

  // On confirm: convert the selected calendar year back to Gregorian
  // before storing — the backend always expects 'YYYY' in Gregorian.
  const done = () => {
    onChange(String(calendarYearToGregorian(years[idx], effective)))
    setOpen(false)
  }

  const yearLabel = label || t('fields.graduationYear')
  const display = calValue ? digits(calValue) : (placeholder ?? yearLabel)

  if (!open) {
    return (
      <div className="input flex items-center gap-1.5 focus-within:border-brand-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-brand-500/30">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg py-0.5 text-start outline-none"
          aria-haspopup="dialog"
        >
          <span className={`truncate ${value ? '' : 'text-slate-400 dark:text-neutral-500'}`}>{display}</span>
          <span className="shrink-0 text-slate-400 text-xs font-medium">▼</span>
        </button>
        {value && !required && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="shrink-0 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-neutral-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="input flex items-center gap-1.5 focus-within:border-brand-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-brand-500/30">
        <button type="button" onClick={done} className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg py-0.5 text-start outline-none">
          <span className="font-bold text-slate-900 dark:text-white">{digits(years[idx])}</span>
          <span className="shrink-0 text-brand-600 text-xs font-medium">✓</span>
        </button>
      </div>

      {/* Scrollable overlay — same clipping fix as WheelDatePicker. */}
      {/* onMouseMove stops here so the Modal's edge auto-scroll beneath the
          picker never receives events while the wheel is open. */}
      <div className="fixed inset-0 z-[70] overflow-y-auto" onMouseMove={(e) => e.stopPropagation()}>
        <div className="fixed inset-0 bg-black/25 backdrop-blur-[2px] dark:bg-black/30" onClick={() => setOpen(false)} aria-hidden="true" />
        <div className="relative flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6">
        <div className="relative w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white/70 p-5 shadow-2xl backdrop-blur-2xl backdrop-saturate-150 sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-900/85">
          <div className="flex items-center justify-between">
            <button onClick={() => setOpen(false)} aria-label={t('dash.periodPickerCancel')} className="rounded-xl p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800">
              <X className="h-5 w-5" />
            </button>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-neutral-200">{yearLabel}</h3>
            <button onClick={done} aria-label={t('dash.periodPickerDone')} className="rounded-xl p-1.5 text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/50">
              <Check className="h-5 w-5" />
            </button>
          </div>

          {/* Calendar toggle — auto by language, or force Gregorian / Shamsi / Qamari */}
          <div
            role="group"
            aria-label={t('calendar.label')}
            className="mt-3 flex items-center justify-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-800/60"
          >
            {[
              { key: 'auto', label: t('calendar.auto') },
              { key: 'gregorian', label: t('calendar.gregorian') },
              { key: 'shamsi', label: t('calendar.shamsi') },
              { key: 'qamari', label: t('calendar.qamari') },
            ].map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCalendar(c.key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  pref === c.key
                    ? 'bg-white text-brand-700 shadow-sm dark:bg-neutral-700 dark:text-brand-300'
                    : 'text-slate-500 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex justify-center text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-neutral-500">
            <span className="w-24 text-center">{yearLabel}</span>
          </div>

          <div className="mt-1 flex items-stretch justify-center">
            <YearColumn
              items={years.map(digits)}
              index={idx}
              onChange={setIdx}
              ariaLabel={t('dash.periodPickerYear')}
            />
          </div>

          <p className="mt-4 text-center text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {digits(years[idx])}
          </p>
          {calValue && (
            <p className="mt-1 text-center text-sm text-slate-400 dark:text-neutral-500">
              {digits(storedNum)}
            </p>
          )}
          <p className="mt-2 text-center text-xs text-slate-400 dark:text-neutral-500">
            {t('shortcuts.close')}: Esc · {t('auth.login.submit')}: Enter
          </p>
        </div>
        </div>
      </div>
    </>
  )
}