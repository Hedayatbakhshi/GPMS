import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { LANGUAGES, translations } from '../i18n/translations'

const LanguageContext = createContext(null)

const STORAGE_KEY = 'gpms_lang'

function detectInitial() {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved && LANGUAGES.some((l) => l.code === saved)) return saved
  // Fall back to a browser locale we support (fa/ps) or English.
  const locale = (navigator.language || 'en').slice(0, 2).toLowerCase()
  return LANGUAGES.some((l) => l.code === locale) ? locale : 'en'
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(detectInitial)

  useEffect(() => {
    const meta = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0]
    document.documentElement.lang = meta.code
    document.documentElement.dir = meta.dir // NFR-035: RTL for Dari/Pashto
    localStorage.setItem(STORAGE_KEY, meta.code)
  }, [lang])

  const t = useCallback(
    (key) => translations[lang]?.[key] ?? translations.en[key] ?? key,
    [lang],
  )

  const dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? 'ltr'

  const value = useMemo(
    () => ({ lang, setLang, t, languages: LANGUAGES, dir }),
    [lang, t, dir],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}
