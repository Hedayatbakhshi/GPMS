import { useCallback, useEffect, useState } from 'react'
import {
  Award,
  BadgeCheck,
  BookOpen,
  ClipboardList,
  FileText,
  GraduationCap,
  Inbox,
  ListChecks,
  Loader2,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import StatCard from '../components/StatCard'

export default function Dashboard() {
  const { user, roles } = useAuth()
  const { t } = useLanguage()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    api('/reports/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(load, [load])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  const programStatus = data
    ? [
        { label: t('dash.programsActive'), value: data.programs.active, color: 'bg-emerald-500' },
        { label: t('dash.programsGraduated'), value: data.programs.graduated, color: 'bg-brand-500' },
        { label: t('dash.programsSuspended'), value: data.programs.suspended, color: 'bg-amber-500' },
        { label: t('dash.programsWithdrawn'), value: data.programs.withdrawn, color: 'bg-rose-500' },
      ]
    : []
  const totalPrograms = programStatus.reduce((sum, s) => sum + s.value, 0)

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t('dash.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('dash.subtitle')}</p>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {greeting}, <span className="font-semibold text-slate-800 dark:text-slate-100">{user?.username}</span>
          {roles[0] ? (
            <span className="badge ms-2 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">{roles[0]}</span>
          ) : null}
        </p>
      </div>

      {loading && (
        <div className="card flex items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          {t('common.loading')}
        </div>
      )}

      {error && (
        <div className="card flex flex-col items-center gap-3 py-16">
          <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
          <button onClick={load} className="btn-ghost">
            {t('common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Users} label={t('dash.students')} value={data.students.total} accent="brand" />
            <StatCard
              icon={ClipboardList}
              label={t('dash.programs')}
              value={data.programs.total}
              hint={`${data.programs.active} ${t('dash.programsActive')}`}
              accent="emerald"
            />
            <StatCard icon={GraduationCap} label={t('dash.supervisors')} value={data.supervisors.total} accent="sky" />
            <StatCard icon={Award} label={t('dash.defenses')} value={data.defenses.total} accent="violet" />
            <StatCard
              icon={FileText}
              label={t('dash.proposals')}
              value={data.proposals.total}
              accent="amber"
            />
            <StatCard
              icon={BadgeCheck}
              label={t('dash.suggestions')}
              value={data.suggestions.total}
              hint={`${data.suggestions.approved} ${t('dash.suggestionsApproved')}`}
              accent="emerald"
            />
            <StatCard
              icon={TrendingUp}
              label={t('dash.progressPending')}
              value={data.progress_reports.pending}
              accent="rose"
            />
            <StatCard
              icon={Inbox}
              label={t('dash.documents')}
              value={data.documents.total}
              hint={`${data.documents.approved} ${t('dash.documentsApproved')}`}
              accent="sky"
            />
            <StatCard
              icon={UserCheck}
              label={t('dash.defensesCompleted')}
              value={data.defenses.completed}
              hint={
                data.defenses.average_total_score !== null
                  ? `${t('dash.defensesAvg')}: ${data.defenses.average_total_score}`
                  : undefined
              }
              accent="violet"
            />
            <StatCard
              icon={ListChecks}
              label={t('dash.checklists')}
              value={data.checklists.total}
              hint={`${data.checklists.completed} ${t('dash.checklistsCompleted')}`}
              accent="amber"
            />
            <StatCard icon={BookOpen} label={t('dash.programsGraduated')} value={data.programs.graduated} accent="emerald" />
            <StatCard
              icon={TrendingUp}
              label={t('dash.programsActive')}
              value={data.programs.active}
              accent="brand"
            />
          </div>

          {/* Program status distribution */}
          <div className="card p-6">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('dash.programStatus')}</h2>
            {totalPrograms > 0 ? (
              <>
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  {programStatus.map(
                    (s) =>
                      s.value > 0 && (
                        <div
                          key={s.label}
                          className={`${s.color} transition-all duration-500`}
                          style={{ width: `${(s.value / totalPrograms) * 100}%` }}
                          title={`${s.label}: ${s.value}`}
                        />
                      ),
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                  {programStatus.map((s) => (
                    <div key={s.label} className="flex items-center gap-2 text-sm">
                      <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                      <span className="text-slate-600 dark:text-slate-300">{s.label}</span>
                      <span className="font-semibold text-slate-900 tabular-nums dark:text-white">{s.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">{t('dash.noData')}</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
