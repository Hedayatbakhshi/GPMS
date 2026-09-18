import { Fragment, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import Sidebar, { readWidth } from './Sidebar'
import Header from './Header'
import BetaBanner from './BetaBanner'
import ShortcutsCheatSheet from './ShortcutsCheatSheet'
import { RouteSkeleton } from './Skeleton'
import { NAV_SECTIONS } from './nav'

// Account-level pages: every signed-in user has them, they belong to no
// section and carry no permission gate, so they are listed separately from
// NAV_SECTIONS. Used for both the browser-tab title and the breadcrumb.
const STANDALONE_PAGES = {
  '/about': 'nav.about',
  '/profile': 'nav.profile',
  '/settings': 'nav.settings',
}

// Route → translation key for the browser-tab title (reuses the sidebar nav
// labels, so titles are localized in all three languages automatically).
const ROUTE_TITLES = {
  ...STANDALONE_PAGES,
  ...Object.fromEntries(
    NAV_SECTIONS.flatMap((s) => s.items.map((i) => [i.to, i.label])),
  ),
}

// g-prefix navigation map: press `g` then a letter (e.g. g d → dashboard).
// Browsers don't reserve these, so they can never conflict.
const GO_KEYS = {
  d: '/dashboard',
  s: '/students',
  u: '/users',
  p: '/proposals',
  a: '/activity-logs',
}

function isEditable(el) {
  const tag = el?.tagName
  return el?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

// Shown only while a lazy route's chunk is loading on first visit. Kept to
// the page area — the shell stays mounted, so navigation feels instant.
function PageLoader() {
  return <RouteSkeleton className="min-h-[50vh]" />
}

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024)
  const [sheetOpen, setSheetOpen] = useState(false)
  // Sidebar width is owned here so the brand island can collapse with it.
  const [sidebarWidth, setSidebarWidth] = useState(readWidth)
  const [sidebarResizing, setSidebarResizing] = useState(false)
  const location = useLocation()

  // Persist the current route so post-login can return here.
  useEffect(() => {
    if (location.pathname && location.pathname !== '/login') {
      localStorage.setItem('gpms_last_route', location.pathname)
    }
  }, [location.pathname])
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { justLoggedIn } = useAuth()
  const shellEntrance = justLoggedIn

  // Gate page/card entrance animations to the shell's initial paint only
  // (first load or after login). `html.shell-entering` is present for a
  // short window on mount — the index.css gate disables the animations
  // once it's removed, so navigating between pages no longer replays the
  // ~0.5-1s fade that made tables feel slow to appear.
  useEffect(() => {
    const el = document.documentElement
    el.classList.add('shell-entering')
    const t = setTimeout(() => el.classList.remove('shell-entering'), 6000)
    return () => {
      clearTimeout(t)
      el.classList.remove('shell-entering')
    }
  }, [])

  // Breadcrumb trail derived from the current route: Dashboard / section /
  // page. Reuses the sidebar nav labels, so it's localized automatically.
  const crumbs = useMemo(() => {
    if (location.pathname === '/dashboard') return [{ label: 'nav.dashboard', to: '/dashboard' }]
    const standalone = STANDALONE_PAGES[location.pathname]
    if (standalone) {
      return [
        { label: 'nav.dashboard', to: '/dashboard' },
        { label: standalone },
      ]
    }
    for (const section of NAV_SECTIONS) {
      const item = section.items.find((i) => i.to === location.pathname)
      if (item) {
        return [
          { label: 'nav.dashboard', to: '/dashboard' },
          { label: section.key },
          { label: item.label },
        ]
      }
    }
    return []
  }, [location.pathname])

  // Keep the browser tab title in sync with the current route (localized).
  useEffect(() => {
    const label = ROUTE_TITLES[location.pathname]
    document.title = label ? `${t(label)} · ${t('app.short')}` : t('app.short')
  }, [location.pathname, t])
  // Pending `g` prefix — the next letter navigates within a short window.
  const goPrefix = useRef(false)
  const goTimer = useRef(null)

  // Close the mobile drawer on navigation (desktop sidebar stays open).
  useEffect(() => {
    if (window.innerWidth < 1024) setSidebarOpen(false)
  }, [location.pathname])

  // "/" and Ctrl/Cmd+K are now handled inline by Header's search input
  // (no global palette). Keep isEditable helper for other shortcuts.

  // Keyboard shortcuts:
  //   ?  (Shift+/)  → shortcuts cheat-sheet
  //   g <letter>    → navigate (g d = dashboard, g r = reports, ...)
  // Both are ignored while typing in editable fields and never collide with
  // browser/OS bindings (unlike bare keys or Ctrl/Alt combos).
  useEffect(() => {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return

      // `?` — help sheet.
      if (e.key === '?' && e.shiftKey) {
        if (isEditable(e.target)) return
        e.preventDefault()
        setSheetOpen((o) => !o)
        return
      }

      if (isEditable(e.target)) return

      // `g` — arm the prefix (1.5s window).
      if (e.key.toLowerCase() === 'g' && !e.shiftKey) {
        goPrefix.current = true
        clearTimeout(goTimer.current)
        goTimer.current = setTimeout(() => {
          goPrefix.current = false
        }, 1500)
        return
      }

      // Second key of the `g x` chord.
      if (goPrefix.current) {
        const to = GO_KEYS[e.key.toLowerCase()]
        goPrefix.current = false
        clearTimeout(goTimer.current)
        if (to && to !== location.pathname) {
          e.preventDefault()
          navigate(to)
          setSheetOpen(false)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(goTimer.current)
    }
  }, [navigate, location.pathname])

  return (
    // Merged shell: one continuous chrome instead of three floating islands.
    // The sidebar is a fixed, full-height column and the header a sticky bar
    // starting at its edge, so the two read as a single surface. The sidebar
    // is a sibling of the page (never inside a desktop-only wrapper) — which
    // is what lets the same instance double as the phone drawer.
    // `--sb-offset` is the sidebar's slot and is ALWAYS the sidebar's width:
    // from lg up the sidebar is a permanent column (rail or full), so the page
    // offset must match it whether or not the phone drawer happens to be open.
    <div
      className="isolate min-h-screen print:block"
      style={{ '--sb-offset': `${sidebarWidth}px` }}
    >
      <Sidebar
        open={sidebarOpen}
        onToggle={() => setSidebarOpen((o) => !o)}
        onClose={() => setSidebarOpen(false)}
        width={sidebarWidth}
        onWidthChange={setSidebarWidth}
        onResizingChange={setSidebarResizing}
        entrance={shellEntrance}
      />

      {/* Page column — offset by the sidebar's slot. Transitioned on the same
          300ms curve as the sidebar's own slide so opening/closing re-centers
          the page in one motion, and suppressed while dragging the resize
          handle so the offset tracks the pointer 1:1. `ps-8` (not `gutter`)
          is what the collapse handle pokes into. */}
      <div
        className={`flex min-h-screen min-w-0 flex-col print:ms-0 ${
          sidebarResizing
            ? ''
            : 'transition-[margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
        } lg:ms-[var(--sb-offset)]`}
      >
        <Header onMenuClick={() => setSidebarOpen((o) => !o)} menuOpen={sidebarOpen} entrance={shellEntrance} />

        <main className="flex-1 px-3 py-6 sm:px-4 lg:pe-6 lg:ps-8 print:p-0">
          {/* NOT keyed by pathname: keeping this div mounted means the
              page-entrance animation isn't replayed on every navigation
              (the gate in index.css also disables it outside the initial
              shell-entering window). Lazy routes suspend only inside the
              Suspense boundary below. */}
          {/* Capped + centered content column: collapsing the sidebar used to
              hand the page an extra ~288px, which stretched the dashboard
              cards and charts. The cap keeps the page a comfortable reading
              width and centers it in whatever space is left. print:max-w-none
              so paper output still uses the full sheet. */}
          <div className="page-entrance mx-auto w-full max-w-[1400px] print:max-w-none">
            {/* Temporary Beta notice — dismissible, hidden on print. Remove when Beta ends. */}
            <div className="mb-4 print:hidden">
              <BetaBanner />
            </div>
            {crumbs.length > 0 && (
              <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-500">
                {crumbs.map((crumb, i) => {
                  const isLast = i === crumbs.length - 1
                  const isLink = !isLast && Boolean(crumb.to)
                  return (
                    <Fragment key={crumb.label}>
                      {i > 0 && <ChevronRight className="h-3 w-3 text-slate-300 rtl:rotate-180 dark:text-neutral-600" />}
                      {isLink ? (
                        <Link to={crumb.to} className="transition text-brand-600 hover:text-brand-700 dark:text-neutral-500 dark:hover:text-brand-300">
                          {t(crumb.label)}
                        </Link>
                      ) : (
                        <span className={isLast ? 'font-semibold text-slate-600 dark:text-neutral-300' : ''}>
                          {t(crumb.label)}
                        </span>
                      )}
                    </Fragment>
                  )
                })}
              </nav>
            )}
            {/* Lazy routes suspend only here — the sidebar/header/footer
                stay mounted, so navigation never tears down the shell. */}
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <ShortcutsCheatSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
