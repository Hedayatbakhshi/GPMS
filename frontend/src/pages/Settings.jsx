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
              <div className="inline-flex items-center gap-1 rounded-full border border-slate-200/70 bg-white/70 p-1 dark:border-white/10 dark:bg-white/5">
                {CALENDARS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCalendar(key)}
                    aria-pressed={calendar === key}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-200 ${
                      calendar === key
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    {t(CALENDAR_KEY[key])}
                  </button>
                ))}
              </div>
            </Preference>
          </div>
        </div>

        <p className="px-1 text-xs text-slate-500 dark:text-neutral-500">{t('pages.settings.storedLocally')}</p>
      </div>
    </div>
  )
}
