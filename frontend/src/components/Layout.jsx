import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Brand from './Brand'
import Sidebar, { MIN_W, readWidth } from './Sidebar'
import Header from './Header'
import Footer from './Footer'
import Stars from './Stars'
import AmbientEdgeGlow from './AmbientEdgeGlow'
import CommandPalette from './CommandPalette'

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  // Sidebar width is owned here so the brand island can collapse with it.
  const [sidebarWidth, setSidebarWidth] = useState(readWidth)
  const location = useLocation()

  // Close the mobile drawer on navigation.
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  // Global search palette shortcut: press "/" (browsers don't reserve it,
  // unlike Ctrl+K). Ignored while typing in any editable field.
  useEffect(() => {
    function onKey(e) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target
      const tag = el?.tagName
      const editable = el?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (editable) return
      e.preventDefault()
      setPaletteOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Desktop gutter: the sidebar/header/footer float as rounded islands,
  // detached from the screen edges (Dynamic-Island style). Mobile keeps zero
  // padding — the drawer and mobile chrome supply their own margins.
  return (
    // isolate anchors the -z-10 edge glow behind ALL content even if an
    // ancestor ever gains its own stacking context (transform/filter/opacity).
    <div className="isolate flex min-h-screen lg:gap-4 lg:p-4">
      {/* Twinkling stars — visible only in dark mode (CSS-controlled) */}
      <Stars />

      {/* Edge-reactive glow — blooms along the viewport edges as the pointer
          approaches (dashboard and every routed page; fixed so it tracks the
          cursor even while the page scrolls). Sits behind all content. */}
      <AmbientEdgeGlow fixed />

      {/* Desktop left column: brand island above the sidebar with a gap so
          the two read as separate cards. Both collapse together to the rail. */}
      <div className="hidden shrink-0 flex-col gap-4 lg:flex">
        <Brand collapsed={sidebarWidth <= MIN_W + 1} />
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          width={sidebarWidth}
          onWidthChange={setSidebarWidth}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setSidebarOpen((o) => !o)} onSearchClick={() => setPaletteOpen(true)} />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {/* Keyed by pathname so every sidebar navigation (and reload)
              replays the page entrance animation. */}
          <div key={location.pathname} className="page-entrance mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>

        <Footer />
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
