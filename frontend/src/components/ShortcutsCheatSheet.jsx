import { useEffect } from 'react'
import { Keyboard, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import Tooltip from './Tooltip'

function Kbd({ children }) {
  return (
    <kbd className="inline-flex min-w-7 items-center justify-center rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-sm dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-300">
      {children}
    </kbd>
  )
}

/**
 * Shortcut cheat-sheet modal — opened with `?` (Shift+/). Lists every global
 * shortcut: search, theme toggle, g-prefix navigation and this sheet.
 */
export default function ShortcutsCheatSheet({ open, onClose }) {
  const { t } = useLanguage()

  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const rows = [
    { keys: ['/'], desc: t('shortcuts.search') },
    { keys: ['Ctrl', '↑/↓'], desc: t('shortcuts.sidebarNav') },
    { keys: ['⇧', 'T'], desc: t('shortcuts.theme') },
    { keys: ['g', 'd'], desc: t('shortcuts.dashboard') },
    { keys: ['g', 's'], desc: t('shortcuts.students') },
    { keys: ['g', 'u'], desc: t('shortcuts.users') },
    { keys: ['g', 'p'], desc: t('shortcuts.proposals') },
    { keys: ['g', 'a'], desc: t('shortcuts.activityLogs') },
    { keys: ['?'], desc: t('shortcuts.help') },
    { keys: ['Esc'], desc: t('shortcuts.close') },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('shortcuts.title')}
    >
      <div className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="shortcuts-panel relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 backdrop-blur-xl dark:border-neutral-700 dark:bg-neutral-900/90">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-neutral-800">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-[11px] bg-brand-600 text-white">
              <Keyboard className="h-4 w-4" />
            </span>
            {t('shortcuts.title')}
          </h2>
          <Tooltip content={t('shortcuts.close')}>
            <button
              onClick={onClose}
              className="rounded-[11px] p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-neutral-800 dark:hover:text-slate-200"
              aria-label={t('shortcuts.close')}
            >
              <X className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>

        <ul tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.currentTarget.scrollBy({ top: e.key === 'ArrowDown' ? 120 : -120, behavior: 'smooth' }) } }} className="max-h-[60vh] overflow-y-auto p-3 outline-none">
          {rows.map((row) => (
            <li
              key={row.desc}
              className="flex items-center justify-between gap-4 rounded-[11px] px-3 py-2.5 transition hover:bg-slate-50 dark:hover:bg-neutral-800/50"
            >
              <span className="text-sm text-slate-600 dark:text-neutral-300">{row.desc}</span>
              <span className="flex shrink-0 items-center gap-1">
                {row.keys.map((k, i) => (
                  <span key={i} className="flex items-center gap-1">
                    {i > 0 && <span className="text-xs text-slate-400">+</span>}
                    <Kbd>{k}</Kbd>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>

        <div className="border-t border-slate-200 px-5 py-3 text-xs text-slate-400 dark:border-neutral-800 dark:text-neutral-500">
          {t('shortcuts.hint')}
        </div>
      </div>
    </div>
  )
}
