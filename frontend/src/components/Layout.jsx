import { Fragment, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import Brand from './Brand'
import Sidebar, { MIN_W, readWidth } from './Sidebar'
import Header from './Header'
import CommandPalette from './CommandPalette'
import ShortcutsCheatSheet from './ShortcutsCheatSheet'
import { RouteSkeleton } from './Skeleton'
import { NAV_SECTIONS } from './nav'

// Route → translation key for the browser-tab title (reuses the sidebar nav
// labels, so titles are localized in all three languages automatically).
// /about lives in the sidebar footer, not NAV_SECTIONS, so it is added here.
const ROUTE_TITLES = {
  '/about': 'nav.about',
  ...Object.fromEntries(
    NAV_SECTIONS.flatMap((s) => s.items.map((i) => [i.to, i.label])),
  ),
}

// g-prefix navigation map: press `g` then a letter (e.g. g d → dashboard).
// Browsers don't reserve these, so they can never conflict.
const GO_KEYS = {
  d: '/dashboard',
  r: '/reports',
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
  const [paletteOpen, setPaletteOpen] = useState(false)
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
    if (location.pathname === '/about') {
      return [
        { label: 'nav.dashboard', to: '/dashboard' },
        { label: 'nav.about' },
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

  // Global search palette shortcut: press "/" (browsers don't reserve it,
  // unlike Ctrl+K). Ignored while typing in any editable field.
  useEffect(() => {
    function onKey(e) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      if (isEditable(e.target)) return
      e.preventDefault()
      setPaletteOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
          // Drop any open overlay so it can't survive the route change.
          setSheetOpen(false)
          setPaletteOpen(false)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(goTimer.current)
    }
  }, [navigate, location.pathname])

  // Desktop gutter: the sidebar/header/footer float as rounded islands,
  // detached from the screen edges (Dynamic-Island style). Mobile keeps zero
  // padding — the drawer and mobile chrome supply their own margins.
  return (
    // isolate anchors the -z-10 edge glow behind ALL content even if an
    // ancestor ever gains its own stacking context (transform/filter/opacity).
    <div className="isolate flex min-h-screen lg:gap-4 lg:p-4 print:gap-0 print:p-0">
      {/* Desktop left column: brand + sidebar, both collapse together. */}
      <div
        className={`hidden shrink-0 flex-col gap-4 overflow-visible lg:flex print:hidden ${sidebarResizing ? '' : 'transition-[width] duration-[1500ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]'}`}
        style={{ width: sidebarOpen ? sidebarWidth : 0 }}
      >
        <Brand open={sidebarOpen} collapsed={sidebarWidth <= MIN_W + 1} entrance={shellEntrance} />
        <Sidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen((o) => !o)}
          onClose={() => setSidebarOpen(false)}
          width={sidebarWidth}
          onWidthChange={setSidebarWidth}
          onResizingChange={setSidebarResizing}
          entrance={shellEntrance}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setSidebarOpen((o) => !o)} onSearchClick={() => setPaletteOpen(true)} entrance={shellEntrance} />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">
          {/* NOT keyed by pathname: keeping this div mounted means the
              page-entrance animation isn't replayed on every navigation
              (the gate in index.css also disables it outside the initial
              shell-entering window). Lazy routes suspend only inside the
              Suspense boundary below. */}
          <div className="page-entrance mx-auto max-w-7xl">
            {crumbs.length > 0 && (
              <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-slate-400 dark:text-neutral-500">
                {crumbs.map((crumb, i) => {
                  const isLast = i === crumbs.length - 1
                  const isLink = !isLast && Boolean(crumb.to)
                  return (
                    <Fragment key={crumb.label}>
                      {i > 0 && <ChevronRight className="h-3 w-3 text-slate-300 rtl:rotate-180 dark:text-neutral-600" />}
                      {isLink ? (
                        <Link to={crumb.to} className="transition hover:text-brand-600 dark:hover:text-brand-300">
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

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <ShortcutsCheatSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
