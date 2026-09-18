import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, Languages, Palette } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { PageHeader } from '../components/ui'
import ThemeSwitch from '../components/ThemeSwitch'
import LanguageSwitcher from '../components/LanguageSwitcher'

// Calendar options are exactly the ones CalendarSwitcher offers — same keys,
// same order — so the two controls can never disagree.
const CALENDARS = ['auto', 'gregorian', 'shamsi', 'qamari']
const CALENDAR_KEY = {
  auto: 'calendar.auto',
  gregorian: 'calendar.gregorian',
  shamsi: 'calendar.shamsi',
  qamari: 'calendar.qamari',
}

/** One preference row: icon + label/hint on the start side, control on the end. */
function Preference({ icon: Icon, label, hint, children }) {
  return (
    <div className="flex flex-wrap items-center gap-4 py-4 first:pt-0 last:pb-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-300">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">{hint}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/**
 * Segmented pill control with a sliding highlight. The thumb is measured from
 * the real buttons (offsetLeft/offsetWidth), so it stays correct when labels
 * change width on language switch, on resize, or when fonts finish loading.
 */
function CalendarPill({ value, onChange }) {
  const { t } = useLanguage()
  const trackRef = useRef(null)
  const optionRefs = useRef({})
  const [thumb, setThumb] = useState({ left: 0, width: 0 })
  const [ready, setReady] = useState(false)

  const measure = useCallback(() => {
    const active = optionRefs.current[value]
    if (!active) return
    setThumb({ left: active.offsetLeft, width: active.offsetWidth })
    setReady(true)
  }, [value])

  // Measure before paint so the thumb never flashes at 0/0.
  useLayoutEffect(() => {
    measure()
  }, [measure])

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const track = trackRef.current
    if (!track) return

    const observer = new ResizeObserver(measure)
    observer.observe(track)
    CALENDARS.forEach((key) => {
      const el = optionRefs.current[key]
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [measure])

  return (
    <div
      ref={trackRef}
      className="relative inline-flex items-center gap-1 rounded-full border border-slate-200/70 bg-white/70 p-1 dark:border-white/10 dark:bg-white/5"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-1 left-0 rounded-full bg-slate-900 dark:bg-white ${
          ready ? 'transition-[transform,width] duration-300 ease-out' : 'transition-none'
        }`}
        style={{
          width: `${thumb.width}px`,
          transform: `translateX(${thumb.left}px)`,
          opacity: ready ? 1 : 0,
        }}
      />

      {CALENDARS.map((key) => {
        const selected = value === key
        return (
          <button
            key={key}
            ref={(el) => {
              optionRefs.current[key] = el
            }}
            type="button"
            onClick={() => onChange(key)}
            aria-pressed={selected}
            className={`relative z-10 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-300 ${
              selected
                ? 'text-white dark:text-slate-900'
                : 'text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            {t(CALENDAR_KEY[key])}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Account settings — the preferences this app owns client-side. All three are
 * persisted in localStorage by their contexts (ThemeContext, LanguageContext),
 * so there is nothing to save or submit on this page.
 */
export default function Settings() {
  const { t, calendar, setCalendar } = useLanguage()

  return (
    <div>
      <PageHeader title={t('pages.settings.title')} subtitle={t('pages.settings.subtitle')} />

      <div className="mx-auto w-full max-w-3xl space-y-4">
        <div className="card p-5">
          <div className="divide-y divide-slate-100 dark:divide-neutral-800">
            <Preference icon={Palette} label={t('pages.settings.appearance')} hint={t('pages.settings.appearanceHint')}>
              <ThemeSwitch ariaLabel={t('pages.settings.appearance')} />
            </Preference>

            <Preference icon={Languages} label={t('pages.settings.language')} hint={t('pages.settings.languageHint')}>
              <LanguageSwitcher alwaysExpanded />
            </Preference>

            <Preference icon={CalendarDays} label={t('pages.settings.calendar')} hint={t('pages.settings.calendarHint')}>
              <CalendarPill value={calendar} onChange={setCalendar} />
            </Preference>
          </div>
        </div>

        <p className="px-1 text-xs text-slate-500 dark:text-neutral-500">{t('pages.settings.storedLocally')}</p>
      </div>
    </div>
  )
}
