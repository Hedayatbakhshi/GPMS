import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import Tooltip from './Tooltip'

/**
 * Small copy-to-clipboard button for codes (registration numbers, subject
 * codes, usernames…). Shows a checkmark briefly after copying, with a
 * clipboard fallback for non-secure contexts.
 */
export default function CopyButton({ value, className = '' }) {
  const { t } = useLanguage()
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const timeoutRef = useRef(null)

  // Clear any pending reset timer on unmount.
  useEffect(() => () => window.clearTimeout(timeoutRef.current), [])

  async function handleCopy(e) {
    e.stopPropagation()
    e.preventDefault()
    const text = String(value ?? '')
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Fallback for older browsers / non-secure contexts.
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(true)
    toast.success(t('crud.copied'))
    window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Tooltip content={copied ? t('crud.copied') : t('crud.copy')}>
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex shrink-0 items-center justify-center rounded-[11px] p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-neutral-800 dark:hover:text-brand-400 ${className}`}
        aria-label={t('crud.copy')}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </Tooltip>
  )
}
