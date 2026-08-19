import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

const rootFontPx =
  typeof document !== 'undefined'
    ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    : 16
const ROW_H = 2.5 * rootFontPx
const VISIBLE = 5

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

function YearColumn({ items, index, onChange, ariaLabel }) {
  const dragRef = useRef(null)
  const [drag, setDrag] = useState(0)
  const [dragging, setDragging] = useState(false)
  const centerY = Math.floor(VISIBLE / 2) * ROW_H

  const moveTo = (next) => {
    const clamped = clamp(next, 0, items.length - 1)
    if (clamped !== index) onChange(clamped)
  }

  const onPointerDown = (e) => {
    dragRef.current = {
      startY: e.clientY, startIndex: index, drag: 0, velocity: 0,
      lastY: e.clientY, lastT: performance.now(), active: true,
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
    setDrag(clamp(d.drag, -items.length * ROW_H, items.length * ROW_H))
  }

  const endDrag = () => {
    const d = dragRef.current
    dragRef.current = null
    if (!d?.active) return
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
 * Year-only scroll picker. No calendar conversion — graduation year is
 * always a plain year number. Supports localized digits (Eastern-Arabic
 * for Dari/Pashto).
 */
export default function YearField({ value, onChange, min = 1990, max = 2100, placeholder, required }) {
  const { t, lang } = useLanguage()
  const [open, setOpen] = useState(false)
  const years = Array.from({ length: max - min + 1 }, (_, i) => min + i)
  const [idx, setIdx] = useState(() => {
    const v = Number(value)
    return v ? clamp(v - min, 0, years.length - 1) : Math.floor(years.length / 2)
  })

  useEffect(() => {
    if (open) {
      const v = Number(value)
      setIdx(v ? clamp(v - min, 0, years.length - 1) : Math.floor(years.length / 2))
    }
  }, [open, value])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'Enter') {
        onChange(String(years[idx]))
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, idx])

  const digits = (n) => {
    if (lang === 'fa' || lang === 'ps') {
      return String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])
    }
    return String(n)
  }

  const done = () => {
    onChange(String(years[idx]))
    setOpen(false)
  }

  const display = value ? digits(value) : (placeholder ?? t('fields.graduationYear'))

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

      <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6">
        <div className="absolute inset-0 bg-black/25 backdrop-blur-[2px] dark:bg-black/30" onClick={() => setOpen(false)} aria-hidden="true" />
        <div className="relative w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-3xl dark:border-neutral-700 dark:bg-neutral-900/50">
          <div className="flex items-center justify-between">
            <button onClick={() => setOpen(false)} className="rounded-xl p-1.5 text-slate-500 transition hover:bg-slate-100 dark:hover:bg-neutral-800">
              <X className="h-5 w-5" />
            </button>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-neutral-200">{t('fields.graduationYear')}</h3>
            <button onClick={done} className="rounded-xl p-1.5 text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/50">
              <Check className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex justify-center text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-neutral-500">
            <span className="w-24 text-center">{t('dash.periodPickerYear')}</span>
          </div>

          <div className="mt-1 flex items-stretch justify-center">
            <YearColumn
              items={years.map(digits)}
              index={idx}
              onChange={setIdx}
              ariaLabel="year"
            />
          </div>

          <p className="mt-4 text-center text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {digits(years[idx])}
          </p>
          <p className="mt-2 text-center text-xs text-slate-400 dark:text-neutral-500">
            {t('shortcuts.close')}: Esc · {t('auth.login.submit')}: Enter
          </p>
        </div>
      </div>
    </>
  )
}
