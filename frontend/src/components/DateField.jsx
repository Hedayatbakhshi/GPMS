import { useState } from 'react'
import { CalendarDays, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { formatCalendarDate, resolveCalendar } from '../utils/calendars'
import WheelDatePicker from './WheelDatePicker'
import Tooltip from './Tooltip'

/**
 * Date input backed by the calendar-aware wheel picker. The stored value
 * stays Gregorian 'YYYY-MM-DD'; the control shows the date in the active
 * calendar (auto by language + toggle). Replaces native type="date" inputs
 * so the Shamsi/Qamari picker works everywhere dates are entered.
 *
 * `required` keeps native semantics: the value can't be cleared (a required
 * field must keep a date, matching the old required date input). Optional
 * fields get a small × to clear the date.
 */
export default function DateField({ value, onChange, className = '', placeholder, labels, required, calendar: calendarProp }) {
  const { t, formatDate, lang } = useLanguage()
  // If an explicit calendar prop is given, use it for display; otherwise fall back to language-based formatting.
  const displayFormat = calendarProp
    ? (v) => formatCalendarDate(v, resolveCalendar(calendarProp, lang), lang)
    : formatDate
  const [open, setOpen] = useState(false)

  return (
    <>
      <div
        className={`input flex h-10 items-center gap-1.5 py-0 focus-within:border-brand-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-brand-500/30 ${className}`}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[11px] py-0.5 text-start outline-none"
          aria-haspopup="dialog"
        >
          <span className={`truncate ${value ? '' : 'text-slate-500 dark:text-neutral-500'}`}>
            {value ? displayFormat(value) : (placeholder ?? t('dash.periodPickerTitle'))}
          </span>
          <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
        {/* Optional fields get a × button to clear the date; required
            fields can't be cleared since they must always have a value. */}
        {value && !required && (
          <Tooltip content={t('crud.clearSelection')}>
            <button
              type="button"
              onClick={() => onChange('')}
              className="shrink-0 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-neutral-700"
              aria-label={t('crud.clearSelection')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        )}
      </div>
      {/* The wheel picker auto-detects the calendar from the active
          language context (Shamsi for Dari/Pashto, Gregorian for English).
          The stored value stays Gregorian; the picker shows it in the
          user's calendar and converts back on selection. */}
      <WheelDatePicker
        open={open}
        value={value}
        onClose={() => setOpen(false)}
        onChange={(v) => {
          onChange(v)
          setOpen(false)
        }}
        labels={labels}
        calendar={calendarProp}
      />
    </>
  )
}
