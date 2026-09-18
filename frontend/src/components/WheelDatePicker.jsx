import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import Tooltip from './Tooltip'
import {
  calendarMonthLength,
  calendarMonthName,
  formatCalendarDate,
  fromCalendarParts,
  gregorianToIso,
  gregorianYearToCalendar,
  parseGregorian,
  resolveCalendar,
  toCalendarParts,
  toLocalDigits,
} from '../utils/calendars'

// h-10 = 2.5rem. The root font-size is scaled globally (currently 17px), so
// the row height must be computed from it — a hardcoded 40px drifts from the
// real rem-based row height and the numbers misalign with the center band.
const rootFontPx =
  typeof document !== 'undefined'
    ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    : 16
const ROW_H = 2.5 * rootFontPx
const VISIBLE = 5

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

// Empty fields open aligned to the current date (today), not Jan 1.
function todayGregorian() {
  const t = new Date()
  return { year: t.getFullYear(), month: t.getMonth() + 1, day: t.getDate() }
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

/**
 * One scrolling wheel column (iOS-style). Drag, mouse-wheel, click/tap, or
 * arrow keys; on release it snaps to the nearest row with a springy
 * transition and a soft tick. The visible window fades at top/bottom (mask)
 * and the selected row sits in a highlighted band.
 */
function WheelColumn({ items, index, onChange, ariaLabel, width = 'w-20' }) {
  const dragRef = useRef(null)
  const [drag, setDrag] = useState(0)
  const [dragging, setDragging] = useState(false)
  // A real drag ends with a synthetic click under the pointer — swallow it
  // so releasing a drag never re-selects the row the press started on.
  const suppressClickRef = useRef(false)

  const centerY = Math.floor(VISIBLE / 2) * ROW_H

  const moveTo = (next) => {
    const clamped = clamp(next, 0, items.length - 1)
    if (clamped !== index) {
      onChange(clamped)
      playTick()
    }
  }

  // Tap / click on a visible row selects it directly (no drag needed).
  const onRowClick = (e, i) => {
    e.stopPropagation()
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    moveTo(i)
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
      lastTickRow: index,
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

  const endDrag = (e) => {
    const d = dragRef.current
    dragRef.current = null
    if (!d?.active) return
    // Release pointer capture so the following click isn't retargeted.
    try {
      e?.currentTarget?.releasePointerCapture?.(e?.pointerId)
    } catch {
      /* ignore */
    }
    // Tap (not a drag): select the row under the pointer directly. This
    // runs on pointer-up with coordinates because setPointerCapture
    // retargets the follow-up click to the container, so a row onClick
    // never fires in real browsers (jsdom tests pass without this).
    if (Math.abs(d.drag) <= 8 && typeof e?.clientY === 'number') {
      const rect = e?.currentTarget?.getBoundingClientRect?.()
      // rect.height is 0 in jsdom — skip coordinate picking there and let
      // the row onClick handle it (real browsers always have a layout box).
      if (rect && rect.height > 0) {
        const y = e.clientY - rect.top
        const ulTop = centerY - d.startIndex * ROW_H
        const tapped = clamp(Math.round((y - ulTop - ROW_H / 2) / ROW_H), 0, items.length - 1)
        suppressClickRef.current = true
        setDrag(0)
        setDragging(false)
        moveTo(tapped)
        return
      }
    }
    // A real drag (not a tap) is followed by a click under the pointer —
    // mark it so the row click handler swallows it instead of jumping.
    if (Math.abs(d.drag) > 8) suppressClickRef.current = true
    // Momentum: keep gliding by the release velocity, then snap.
    const glide = clamp(d.velocity * 140, -3 * ROW_H, 3 * ROW_H)
    const target = d.startIndex - Math.round((d.drag + glide) / ROW_H)
    setDrag(0)
    setDragging(false)
    moveTo(target)
  }

  // Fallback for clicks that reach the container (pointer capture retargets
  // row taps here): swallow post-drag/tap clicks, otherwise ignore — taps
  // are already handled in endDrag via coordinates.
  const onContainerClick = (e) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      e.stopPropagation()
    }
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

  // The row currently sitting in the center band. While dragging, this tracks
  // the drag offset live so the number under the band lights up as it passes
  // (iPhone-style); when not dragging it's simply the committed index, which
  // wheel / arrow navigation updates immediately.
  const aligned = dragging
    ? clamp(Math.round(index - drag / ROW_H), 0, items.length - 1)
    : index

  return (
    <div
      className={`relative ${width} touch-none select-none overflow-hidden outline-none`}
      style={{ height: ROW_H * VISIBLE, maskImage: 'linear-gradient(to bottom, transparent, black 28%, black 72%, transparent)' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={onContainerClick}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
      tabIndex={0}
      role="listbox"
      aria-label={ariaLabel}
      aria-activedescendant={`${ariaLabel}-${aligned}`}
    >
      {/* Selected-row highlight band (behind the list) */}
      <div
        className="pointer-events-none absolute inset-x-0 rounded-[11px] bg-brand-600/10 dark:bg-brand-400/10"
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
            key={`${ariaLabel}-${i}`}
            id={`${ariaLabel}-${i}`}
            role="option"
            aria-selected={i === aligned}
            onClick={(e) => onRowClick(e, i)}
            className={`flex h-10 w-full cursor-pointer items-center justify-center text-sm tabular-nums transition-colors ${
              i === aligned ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-neutral-500 dark:hover:text-neutral-200'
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
 * iOS-style glass date picker popover with Gregorian / Solar Hijri (Shamsi)
 * / Lunar Hijri (Qamari) wheels. It opens with `open`, shows Day / Month /
 * Year wheels in the active calendar and calls `onChange('YYYY-MM-DD')`
 * (always Gregorian — the calendar is a display choice) when confirmed.
 *
 * The calendar is chosen "auto by language" (en → Gregorian, Dari/Pashto →
 * Shamsi) with a toggle in the header. The toggle updates the global
 * preference (via `onCalendarChange`, falling back to the app context), so
 * the chosen calendar applies everywhere dates are shown.
 *
 * A field that pins an explicit `calendar` is "locked": its picker shows
 * that calendar only and the toggle is hidden, because the calendar is the
 * field's identity (e.g. the side-by-side Shamsi and Gregorian birth-date
 * fields each have their own dedicated input).
 */
export default function WheelDatePicker({ open, value, onClose, onChange, labels = {}, calendar, onCalendarChange }) {
  const { t, lang, calendar: ctxCalendar, setCalendar, effectiveCalendar } = useLanguage()

  // Raw preference: an explicit prop wins, otherwise the app-level one.
  const pref = calendar ?? ctxCalendar
  const locked = calendar !== undefined
  const effective = calendar !== undefined ? resolveCalendar(calendar, lang) : effectiveCalendar
  const changeCalendar = onCalendarChange ?? setCalendar

  const [selected, setSelected] = useState(() => parseGregorian(value) ?? todayGregorian())

  // Sliding segmented-control thumb: measure the active segment and glide the
  // pill to it whenever the calendar preference (or window size) changes.
  const segRefs = useRef({})
  const [thumb, setThumb] = useState(null)
  const measureThumb = useCallback(() => {
    const el = segRefs.current[pref]
    if (!el?.parentElement) return
    const r = el.getBoundingClientRect()
    const pr = el.parentElement.getBoundingClientRect()
    setThumb({ left: r.left - pr.left, width: r.width })
  }, [pref])
  useLayoutEffect(() => {
    measureThumb()
  }, [measureThumb, open])
  useEffect(() => {
    window.addEventListener('resize', measureThumb)
    return () => window.removeEventListener('resize', measureThumb)
  }, [measureThumb])

  // Sync wheels to `value` each time the picker opens; empty values align
  // to today so the panel never opens on Jan 1.
  useEffect(() => {
    if (!open) return
    setSelected(parseGregorian(value) ?? todayGregorian())
  }, [open, value])

  // Escape closes, Enter confirms; lock background scroll while open.
  // The document listener is attached once while open, so it must read the
  // latest `done` (fresh `selected`) via a ref instead of a captured closure.
  const onKeyRef = useRef(() => {})
  onKeyRef.current = () => {
    onChange(gregorianToIso(selected))
    onClose()
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Enter') onKeyRef.current()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  const labelsAll = {
    title: t('dash.periodPickerTitle'),
    day: t('dash.periodPickerDay'),
    month: t('dash.periodPickerMonth'),
    year: t('dash.periodPickerYear'),
    cancel: t('dash.periodPickerCancel'),
    done: t('dash.periodPickerDone'),
    ...labels,
  }

  if (!open) return null

  const digits = (n) => toLocalDigits(n, lang)
  const calParts = toCalendarParts(selected, effective)
  const monthLength = calendarMonthLength(effective, calParts.year, calParts.month)
  const effDay = Math.min(calParts.day, monthLength)

  // Year window: Gregorian 1950–2100 mapped into the active calendar
  // (e.g. Shamsi ≈ 1328–1478). If the selected date's year falls outside
  // the window, it is appended so the wheel always shows the actual value.
  const minYear = gregorianYearToCalendar(1950, effective)
  const maxYear = gregorianYearToCalendar(2100, effective)
  const years = []
  for (let y = minYear; y <= maxYear; y++) years.push(y)
  if (!years.includes(calParts.year)) years.push(calParts.year)
  years.sort((a, b) => a - b)
  const yearIndex = clamp(years.indexOf(calParts.year), 0, years.length - 1)

  const days = Array.from({ length: monthLength }, (_, i) => digits(i + 1))
  const months = Array.from({ length: 12 }, (_, i) => calendarMonthName(effective, lang, i + 1))

  const setParts = (nextParts) => {
    setSelected(fromCalendarParts(nextParts, effective))
  }

  const done = () => {
    onChange(gregorianToIso(selected))
    onClose()
  }

  return createPortal(
    // Scrollable overlay: on short windows the whole panel scrolls into
    // view instead of being edge-clipped by flex centering.
    // onMouseMove stops here so the Modal's edge auto-scroll beneath the
    // picker never receives events while the date wheel is open.
    <div className="fixed inset-0 z-[70] overflow-y-auto" onMouseMove={(e) => e.stopPropagation()}>
      <div className="fixed inset-0 bg-black/25 backdrop-blur-[2px] dark:bg-black/30" onClick={onClose} aria-hidden="true" />
      <div className="relative flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="relative w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl backdrop-blur-2xl backdrop-saturate-150 sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-800/90">
        <div className="flex items-center justify-between">
          <Tooltip content={labelsAll.cancel}>
            <button
              onClick={onClose}
              className="rounded-[11px] p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
              aria-label={labelsAll.cancel}
            >
              <X className="h-5 w-5" />
            </button>
          </Tooltip>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-neutral-200">{labelsAll.title}</h3>
          <Tooltip content={labelsAll.done}>
            <button
              onClick={done}
              className="rounded-[11px] p-1.5 text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/50"
              aria-label={labelsAll.done}
            >
              <Check className="h-5 w-5" />
            </button>
          </Tooltip>
        </div>

        {/* Calendar toggle — auto by language, or force Gregorian / Shamsi /
            Qamari. A horizontal segmented control (iOS-style): segments share
            the row width equally and the selected pill glides between them.
            Hidden for locked (explicit-calendar) fields, whose calendar is
            not a choice. */}
        {!locked && (
        <div
          role="group"
          aria-label={t('calendar.label')}
          className="relative mt-3 grid grid-cols-4 items-center gap-0.5 rounded-full border border-brand-200/60 bg-brand-50 p-0.5 dark:border-brand-800 dark:bg-brand-950"
        >
          {/* Sliding selected pill */}
          <div
            className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-brand-600 shadow-sm transition-all duration-300 ease-out dark:bg-brand-500"
            style={{
              left: thumb?.left,
              width: thumb?.width,
              opacity: thumb ? 1 : 0,
            }}
          />
          {[
            { key: 'auto', label: t('calendar.auto') },
            { key: 'gregorian', label: t('calendar.gregorian') },
            { key: 'shamsi', label: t('calendar.shamsi') },
            { key: 'qamari', label: t('calendar.qamari') },
          ].map((c) => (
            <button
              key={c.key}
              type="button"
              ref={(el) => {
                segRefs.current[c.key] = el
              }}
              onClick={() => changeCalendar(c.key)}
              className={`relative z-10 min-w-0 truncate px-1 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                pref === c.key
                  ? 'text-white dark:text-white'
                  : 'text-brand-700 hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-100'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        )}

        {/* Column headers */}
        <div className="mt-3 flex justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-500">
          <span className="w-20 text-center">{labelsAll.day}</span>
          <span className="w-28 text-center">{labelsAll.month}</span>
          <span className="w-20 text-center">{labelsAll.year}</span>
        </div>

        <div className="mt-1 flex items-stretch justify-center gap-1">
          <WheelColumn
            items={days}
            index={effDay - 1}
            onChange={(i) => setParts({ ...calParts, day: i + 1 })}
            ariaLabel="day"
          />
          <WheelColumn
            items={months}
            index={calParts.month - 1}
            onChange={(i) => setParts({ ...calParts, month: i + 1 })}
            ariaLabel="month"
            width="w-28"
          />
          <WheelColumn
            items={years.map(digits)}
            index={yearIndex}
            onChange={(i) => setParts({ ...calParts, year: years[i] })}
            ariaLabel="year"
          />
        </div>

        <p className="mt-4 text-center text-lg font-bold tabular-nums text-slate-900 dark:text-white">
          {formatCalendarDate(gregorianToIso(selected), effective, lang)}
        </p>
        <p className="mt-1 text-center text-sm text-slate-500 dark:text-neutral-500">
          {/* Gregorian ISO reference — all digits converted so the line never
              mixes Latin and Eastern-Arabic numerals (e.g. ۲۰۲۶-01-01). */}
          {digits(gregorianToIso(selected))}
        </p>
        <p className="mt-2 text-center text-xs text-slate-500 dark:text-neutral-500">
          {t('shortcuts.close')}: Esc · {t('dash.periodPickerDone')}: Enter
        </p>
      </div>
      </div>
    </div>,
    document.body,
  )
}
