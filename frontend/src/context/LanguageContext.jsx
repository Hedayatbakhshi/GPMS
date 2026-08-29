import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { LANGUAGES, translations } from '../i18n/translations'
import { CALENDAR_KEYS, formatCalendarDate, parseGregorian, resolveCalendar } from '../utils/calendars'

const LanguageContext = createContext(null)

const STORAGE_KEY = 'gpms_lang'
const CALENDAR_STORAGE_KEY = 'gpms_calendar'

// Calendar preference: 'auto' follows the language (en → Gregorian,
// Dari/Pashto → Solar Hijri); the other values force one calendar for
// every date shown in the app (tables, pickers, printed forms).
function detectCalendar() {
  const saved = localStorage.getItem(CALENDAR_STORAGE_KEY)
  if (saved === 'auto' || CALENDAR_KEYS.includes(saved)) return saved
  return 'auto'
}

function detectInitial() {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved && LANGUAGES.some((l) => l.code === saved)) return saved
  // Native Dari/Pashto browsers keep their language; everyone else gets Dari
  // — the institution's primary language — rather than English.
  // navigator.language returns e.g. 'fa-AF' or 'ps' or 'en-US'.
  const locale = (navigator.language || 'fa').slice(0, 2).toLowerCase()
  if (locale === 'fa' || locale === 'ps') return locale
  return 'fa'
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(detectInitial)
  const [calendar, setCalendar] = useState(detectCalendar)

  useEffect(() => {
    const meta = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0]
    document.documentElement.lang = meta.code
    document.documentElement.dir = meta.dir // NFR-035: RTL for Dari/Pashto
    localStorage.setItem(STORAGE_KEY, meta.code)
  }, [lang])

  useEffect(() => {
    localStorage.setItem(CALENDAR_STORAGE_KEY, calendar)
  }, [calendar])

  const t = useCallback(
    (key) => translations[lang]?.[key] ?? translations.en[key] ?? key,
    [lang],
  )

  // Role names arrive from the backend in English (roles.role_name). System
  // roles get translated via roles.<name> keys in translations.js; custom
  // roles created by admins have no translation key and fall back to their
  // stored English name — so they always display something meaningful.
  const tRole = useCallback(
    (name) => {
      if (!name) return ''
      return translations[lang]?.[`roles.${name}`] ?? translations.en[`roles.${name}`] ?? name
    },
    [lang],
  )

  // Permission names arrive from the database (e.g. 'user.create').
  // Translate them via perm.<name> keys; fall back to the raw English name.
  const tPerm = useCallback(
    (name) => {
      if (!name) return ''
      return translations[lang]?.[`perm.${name}`] ?? translations.en[`perm.${name}`] ?? name
    },
    [lang],
  )

  // Permission descriptions — translate via permDesc.<name> keys.
  const tPermDesc = useCallback(
    (name) => {
      if (!name) return ''
      return translations[lang]?.[`permDesc.${name}`] ?? translations.en[`permDesc.${name}`] ?? name
    },
    [lang],
  )

  // Always Western digits (123) — used by every page except the Dashboard.
  const formatNumber = useCallback(
    (n) => {
      if (n === null || n === undefined || n === '') return n
      const num = Number(n)
      if (Number.isNaN(num)) return n
      return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(num)
    },
    [],
  )

  // Locale-aware number formatting: Dari/Pashto use Eastern-Arabic numerals
  // (۰۱۲۳…); English uses Western digits. Used only by the Dashboard.
  const formatNumberLocale = useCallback(
    (n) => {
      if (n === null || n === undefined || n === '') return n
      const num = Number(n)
      if (Number.isNaN(num)) return n
      const locale =
        lang === 'en' ? 'en-US' : lang === 'ps' ? 'ps-AF-u-nu-arabext' : 'fa-AF-u-nu-arabext'
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num)
    },
    [lang],
  )

  // Locale-aware date formatting in the active calendar. 'auto' follows the
  // language (en → Gregorian, Dari/Pashto → Solar Hijri); a forced calendar
  // (via setCalendar) applies everywhere. Date-only strings ('YYYY-MM-DD')
  // are parsed from their parts (not via `new Date()`) so timezones can't
  // shift the day by one.
  const effectiveCalendar = resolveCalendar(calendar, lang)
  const formatDate = useCallback(
    (d) => {
      if (!d) return '—'
      if (!parseGregorian(d)) return String(d)
      return formatCalendarDate(d, effectiveCalendar, lang)
    },
    [effectiveCalendar, lang],
  )

  const dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? 'ltr'

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      tRole,
      tPerm,
      tPermDesc,
      languages: LANGUAGES,
      dir,
      formatNumber,
      formatNumberLocale,
      formatDate,
      calendar,
      setCalendar,
      effectiveCalendar,
    }),
    [lang, t, tRole, tPerm, tPermDesc, dir, formatNumber, formatNumberLocale, formatDate, calendar, effectiveCalendar],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}
