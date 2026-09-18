import { CalendarDays, ChevronDown, Check } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card'

/**
 * Calendar preference switcher (header). 'Auto' follows the UI language
 * (en → Gregorian, Dari/Pashto → Solar Hijri); the other choices force one
 * calendar for every date shown in the app. Mirrors the toggle inside the
 * date picker. Radix HoverCard (like the header user card) so the panel
 * gets both the pull-down entrance and the fade-rise exit animation.
 */
export default function CalendarSwitcher() {
    const {t, calendar, setCalendar, effectiveCalendar} = useLanguage()

    const labelKey =
        calendar === 'auto'
            ? 'calendar.auto'
            : calendar === 'gregorian'
                ? 'calendar.gregorian'
                : calendar === 'shamsi'
                    ? 'calendar.shamsi'
                    : 'calendar.qamari'

    return (
        <HoverCard openDelay={100} closeDelay={200}>
            <HoverCardTrigger asChild>
                <button
                    className="flex items-center gap-1 rounded-full border border-slate-200/70 bg-[rgba(255,255,255,0.85)] backdrop-blur-md shadow-sm px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-700 dark:border-white/10 dark:bg-[rgba(23,23,23,0.88)] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-200"
                    aria-label={t('calendar.label')}
                >
                    <CalendarDays className="h-3.5 w-3.5 opacity-70"/>
                    <span className="hidden sm:inline font-semibold">{t(labelKey)}</span>
                    <ChevronDown className="h-3 w-3 opacity-60"/>
                </button>
            </HoverCardTrigger>

            <HoverCardContent
                align="end"
                sideOffset={8}
                className="w-52 overflow-hidden rounded-[11px] border border-slate-200 bg-[#F8F9FF] p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
            >
                {[
                    {key: 'auto', labelKey: 'calendar.auto'},
                    {key: 'gregorian', labelKey: 'calendar.gregorian'},
                    {key: 'shamsi', labelKey: 'calendar.shamsi'},
                    {key: 'qamari', labelKey: 'calendar.qamari'},
                ].map((c) => (
                    <button
                        key={c.key}
                        role="menuitemradio"
                        aria-checked={calendar === c.key}
                        onClick={() => setCalendar(c.key)}
                        className="flex w-full items-center justify-between gap-2 rounded-[11px] px-3 py-2 text-start text-sm text-slate-700 transition hover:bg-slate-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
                    >
                        <span>{t(c.labelKey)}</span>
                        {calendar === c.key && <Check className="h-4 w-4 text-brand-600 dark:text-brand-400"/>}
                    </button>
                ))}
                <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] leading-snug text-slate-400 dark:border-neutral-700 dark:text-neutral-500">
                    {t('calendar.hint')} · {t('calendar.active')}: {t(labelKey)} ({effectiveCalendar})
                </p>
            </HoverCardContent>
        </HoverCard>
    )
}
