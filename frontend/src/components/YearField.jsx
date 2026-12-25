import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import Tooltip from './Tooltip'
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

function WheelColumn({ items, index, onChange, ariaLabel, width = 'w-24' }) {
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
    setDrag(clamp(d.drag, ROW_H * (d.startIndex - items.length + 0.5), ROW_H * (d.startIndex + 0.5)))
    const tickRow = clamp(Math.round(d.startIndex - d.drag / ROW_H), 0, items.length - 1)
    const crossed = Math.abs(tickRow - d.lastTickRow)
    for (let i = 0; i < crossed; i++) playTick()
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
    // never fires in real browsers.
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

  const onWheel = (e) => moveTo(index + (e.deltaY > 0 ? 1 : -1))
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveTo(index + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveTo(index - 1) }
  }

  const shift = index * ROW_H - drag
  const aligned = dragging ? clamp(Math.round(index - drag / ROW_H), 0, items.length - 1) : index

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
      <div className="pointer-events-none absolute inset-x-0 rounded-[11px] bg-brand-600/10 dark:bg-brand-400/10" style={{ top: centerY, height: ROW_H }} />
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

export default function YearField({ value, onChange, min = 1990, max = 2100, placeholder, required, calendar, label, westernDigits }) {
  const { t, lang, calendar: ctxCalendar, setCalendar, effectiveCalendar } = useLanguage()

  const pref = calendar ?? ctxCalendar
  const effective = calendar !== undefined ? resolveCalendar(calendar, lang) : effectiveCalendar

  const [open, setOpen] = useState(false)

  const storedNum = Number(value)
  const calValue = storedNum ? gregorianYearToCalendar(storedNum, effective) : null

  let years = Array.from({ length: max - min + 1 }, (_, i) => gregorianYearToCalendar(min + i, effective))
  if (calValue && !years.includes(calValue)) {
    years = [...years, calValue].sort((a, b) => a - b)
  }
  const currentYear = gregorianYearToCalendar(new Date().getFullYear(), effective)
  const currentIdx = years.indexOf(currentYear)
  const defaultIdx = currentIdx >= 0 ? currentIdx : Math.floor(years.length / 2)
  const [idx, setIdx] = useState(defaultIdx)

  useEffect(() => {
    if (open) {
      setIdx(calValue ? clamp(years.indexOf(calValue), 0, years.length - 1) : defaultIdx)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value, effective, calValue])

  const onKeyRef = useRef(() => {})
  onKeyRef.current = () => {
    onChange(String(calendarYearToGregorian(years[idx], effective)))
    setOpen(false)
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'Enter') onKeyRef.current()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const digits = westernDigits ? String : (n) => toLocalDigits(n, lang)

  const done = () => {
    onChange(String(calendarYearToGregorian(years[idx], effective)))
    setOpen(false)
  }

  // Sliding segmented-control thumb
  const segRefs = useRef({})
  const [thumb, setThumb] = useState(null)
  const measureThumb = useCallback(() => {
    const el = segRefs.current[pref]
    if (!el?.parentElement) return
    const r = el.getBoundingClientRect()
    const pr = el.parentElement.getBoundingClientRect()
    setThumb({ left: r.left - pr.left, width: r.width })
  }, [pref])
  useLayoutEffect(() => { measureThumb() }, [measureThumb, open])
  useEffect(() => {
    window.addEventListener('resize', measureThumb)
    return () => window.removeEventListener('resize', measureThumb)
  }, [measureThumb])

  const yearLabel = label || t('fields.graduationYear')
  const display = calValue ? digits(calValue) : (placeholder ?? yearLabel)

  if (!open) {
    return (
      <div className="input flex h-10 items-center gap-1.5 py-0 focus-within:border-brand-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-brand-500/30">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[11px] py-0.5 text-start outline-none"
          aria-haspopup="dialog"
        >
          <span className={`truncate ${value ? '' : 'text-slate-500 dark:text-neutral-500'}`}>{display}</span>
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

  return createPortal(
    <div className="fixed inset-0 z-[70] overflow-y-auto" onMouseMove={(e) => e.stopPropagation()}>
      <div className="fixed inset-0 bg-black/25 backdrop-blur-[2px] dark:bg-black/30" onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="relative flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="relative w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl backdrop-blur-2xl backdrop-saturate-150 sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-800/90">
        <div className="flex items-center justify-between">
          <Tooltip content={t('dash.periodPickerCancel')}>
            <button onClick={() => setOpen(false)} aria-label={t('dash.periodPickerCancel')} className="rounded-[11px] p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800">
              <X className="h-5 w-5" />
            </button>
          </Tooltip>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-neutral-200">{yearLabel}</h3>
          <Tooltip content={t('dash.periodPickerDone')}>
            <button onClick={done} aria-label={t('dash.periodPickerDone')} className="rounded-[11px] p-1.5 text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/50">
              <Check className="h-5 w-5" />
            </button>
          </Tooltip>
        </div>

        {/* Calendar toggle — sliding segmented control */}
        <div
          role="group"
          aria-label={t('calendar.label')}
          className="relative mt-3 grid grid-cols-4 items-center gap-0.5 rounded-full border border-brand-200/60 bg-brand-50 p-0.5 dark:border-brand-800 dark:bg-brand-950"
        >
          <div
            className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-brand-600 shadow-sm transition-all duration-300 ease-out dark:bg-brand-500"
            style={{ left: thumb?.left, width: thumb?.width, opacity: thumb ? 1 : 0 }}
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
              ref={(el) => { segRefs.current[c.key] = el }}
              onClick={() => setCalendar(c.key)}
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

        <div className="mt-3 flex justify-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-500">
          <span className="w-24 text-center">{yearLabel}</span>
        </div>

        <div className="mt-1 flex items-stretch justify-center">
          <WheelColumn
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
          <p className="mt-1 text-center text-sm text-slate-500 dark:text-neutral-500">
            {digits(storedNum)}
          </p>
        )}
        <p className="mt-2 text-center text-xs text-slate-500 dark:text-neutral-500">
          {t('shortcuts.close')}: Esc · {t('auth.login.submit')}: Enter
        </p>
      </div>
      </div>
    </div>,
    document.body,
  )
}