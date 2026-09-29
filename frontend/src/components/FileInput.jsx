import { useRef } from 'react'
import { FolderOpen } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

/**
 * Localised stand-in for the native <input type="file">.
 *
 * The browser draws its own «No file chosen / Browse» chrome in the
 * *browser's* language, which the page can never translate — so the input is
 * kept hidden and driven by our own trigger button and file-name line, both
 * of which go through useT() and follow the app's RTL/LTR direction.
 *
 * value    the selected File, or null
 * onChange called with the picked File, or null when nothing is selected
 * accept   native accept filter (e.g. 'application/pdf')
 * label    aria-label for the hidden input (usually the field label)
 */
export default function FileInput({ value, onChange, accept, label }) {
  const { t } = useLanguage()
  const inputRef = useRef(null)

  return (
    <div className="input flex items-center gap-2 py-1.5 text-sm">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        aria-label={label}
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-400/25 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
      >
        <FolderOpen className="h-3.5 w-3.5" />
        {t('fields.chooseFile')}
      </button>
      <span dir="auto" className="min-w-0 flex-1 truncate text-slate-500 dark:text-neutral-400">
        {value ? value.name : t('fields.noFileSelected')}
      </span>
    </div>
  )
}
