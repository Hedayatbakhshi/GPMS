import { ExternalLink, GitBranch, GraduationCap, Mail, Phone } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { PageHeader } from '../components/ui'

// Placeholder contact details — replace with the real links/numbers when ready.
const TEAM = [
  {
    nameKey: 'pages.about.nameBakhshi',
    roleKey: 'pages.about.roleFrontend',
    initials: 'HB',
    linkedin: 'https://www.linkedin.com/in/hedayatullah-bakhshi',
    github: 'https://github.com/hedayatullah-bakhshi',
    email: 'hedayatullah.bakhshi@gmail.com',
    phone: '+93 7X XXX XXXX',
  },
  {
    nameKey: 'pages.about.nameHemat',
    roleKey: 'pages.about.roleBackend',
    initials: 'MH',
    linkedin: 'https://www.linkedin.com/in/muhammad-shuaib-hemat',
    github: 'https://github.com/muhammad-shuaib-hemat',
    email: 'muhammadshuaib.hemat@gmail.com',
    phone: '+93 7X XXX XXXX',
  },
]

const CONTACT_ROWS = [
  { key: 'linkedin', getIcon: () => ExternalLink, external: true },
  { key: 'github', getIcon: () => GitBranch, external: true },
  { key: 'email', getIcon: () => Mail, external: false, hrefOf: (m) => `mailto:${m.email}` },
  { key: 'phone', getIcon: () => Phone, external: false, hrefOf: (m) => `tel:${m.phone.replace(/\s+/g, '')}` },
]

export default function About() {
  const { t } = useLanguage()

  return (
    <div className="relative">
      <PageHeader title={t('pages.about.title')} subtitle={t('pages.about.subtitle')} />

      {/* Intro / hero card */}
      <div className="glass-edge about-card relative z-0 mb-6 rounded-3xl border border-slate-200 bg-white/30 p-6 shadow-md shadow-slate-900/5 backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/30 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30">
            <GraduationCap className="h-7 w-7" />
          </span>
          <div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{t('app.name')}</p>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-neutral-400">{t('app.tagline')}</p>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-neutral-300">
              {t('pages.about.intro')}
            </p>
          </div>
        </div>
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400 dark:text-neutral-500">
        {t('pages.about.team')}
      </h2>

      <div className="grid gap-4 md:grid-cols-2">
        {TEAM.map((member) => (
          <div
            key={member.nameKey}
            className="glass-edge about-card relative z-0 rounded-3xl border border-slate-200 bg-white/30 p-6 shadow-md shadow-slate-900/5 backdrop-blur-2xl backdrop-saturate-150 dark:border-neutral-800 dark:bg-neutral-900/30"
          >
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-lg font-bold text-white shadow-md shadow-brand-600/30">
                {member.initials}
              </span>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 dark:text-white">{t(member.nameKey)}</p>
                <span className="badge mt-1 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  {t(member.roleKey)}
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-1 border-t border-slate-100 pt-4 dark:border-neutral-800">
              {CONTACT_ROWS.map((row) => {
                const Icon = row.getIcon()
                const label = t(`fields.${row.key}`)
                const value = member[row.key]
                const href = row.hrefOf ? row.hrefOf(member) : member[row.key]
                return (
                  <a
                    key={row.key}
                    href={href}
                    target={row.external ? '_blank' : undefined}
                    rel={row.external ? 'noopener noreferrer' : undefined}
                    className="group about-contact relative z-0 -mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-neutral-500">
                        {label}
                      </span>
                      <span className="block truncate text-sm text-slate-700 group-hover:text-slate-900 dark:text-neutral-200 dark:group-hover:text-white">
                        {value}
                      </span>
                    </span>
                  </a>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
