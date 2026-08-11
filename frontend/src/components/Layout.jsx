import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import Footer from './Footer'
import Stars from './Stars'

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  // Close the mobile drawer on navigation.
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  // Desktop gutter: the sidebar/header/footer float as rounded islands,
  // detached from the screen edges (Dynamic-Island style). Mobile keeps zero
  // padding — the drawer and mobile chrome supply their own margins.
  return (
    <div className="flex min-h-screen lg:gap-4 lg:p-4">
      {/* Twinkling stars — visible only in dark mode (CSS-controlled) */}
      <Stars />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setSidebarOpen((o) => !o)} />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>

        <Footer />
      </div>
    </div>
  )
}
