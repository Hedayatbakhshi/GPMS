import { Component } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, RotateCcw } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

// Full-screen branded crash page (same visual family as the 404/403 pages).
function ErrorScreen({ error, onReset }) {
  const { t } = useLanguage()

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-100 px-4 text-center dark:bg-[#121212]">
      {/* Soft rose/brand backdrop blobs */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-rose-200/40 blur-3xl dark:bg-rose-900/20" />
        <div className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-brand-200/40 blur-3xl dark:bg-brand-900/20" />
      </div>
      <span className="relative z-0 mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
        <span className="orbit-ring" aria-hidden="true" />
        <AlertTriangle className="h-8 w-8" />
      </span>
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t('common.error')}</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-neutral-400">
        {error?.message ? String(error.message) : t('common.errorHint')}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button onClick={onReset} className="btn-ghost">
          <RotateCcw className="h-4 w-4" />
          {t('common.retry')}
        </button>
        <Link to="/dashboard" className="btn-primary">
          {t('common.backToDashboard')}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </Link>
      </div>
    </div>
  )
}

/**
 * React error boundary — catches render-time errors anywhere below it and
 * shows the branded crash page instead of a blank screen. Wrapped around the
 * app's <Routes> in App.jsx.
 */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return <ErrorScreen error={this.state.error} onReset={() => this.setState({ error: null })} />
    }
    return this.props.children
  }
}
