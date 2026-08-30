import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Sidebar, { DEFAULT_W } from '../components/Sidebar'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

// The sidebar width is owned by Layout in production; mirror that here.
function SidebarHarness() {
  const [width, setWidth] = useState(DEFAULT_W)
  return <Sidebar open={false} onClose={() => {}} width={width} onWidthChange={setWidth} />
}

function renderSidebar(permissions) {
  localStorage.setItem('gpms_lang', 'en')
  seedSession()
  mockApi(() => ({
    body: {
      success: true,
      data: { user: { id: 1, username: 'admin' }, roles: ['University Admin'], permissions },
    },
  }))

  const utils = render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider><AuthProvider>
          <SidebarHarness />
        </AuthProvider></ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
  return utils
}

function linkHrefs() {
  return screen.getAllByRole('link').map((a) => a.getAttribute('href'))
}

describe('Sidebar', () => {
  it('renders only nav items the user has permission to see (FR-044)', async () => {
    // The Universities page is gated on system.admin (Super Admin only);
    // university.view alone feeds dropdown fetches and must NOT show the item.
    const { container } = renderSidebar(['dashboard.view', 'student.view', 'university.view', 'system.admin'])
    expect(container.querySelector('aside')).toBeInTheDocument()

    await waitFor(() => {
      const hrefs = linkHrefs()
      expect(hrefs).toContain('/dashboard')
      expect(hrefs).toContain('/universities')
      expect(hrefs).toContain('/students')
      // No student-program / user / role permission granted — hidden.
      expect(hrefs).not.toContain('/student-programs')
      expect(hrefs).not.toContain('/users')
      expect(hrefs).not.toContain('/roles')
    })
  })

  it('hides entire sections when none of their items are permitted', async () => {
    renderSidebar(['dashboard.view'])

    await waitFor(() => {
      const hrefs = linkHrefs()
      // Only the dashboard item survives — Organization, Academic,
      // Administration etc. are fully filtered out. The footer About link
      // is app-level info (not permission-gated), so it always remains.
      expect(hrefs).toEqual(['/dashboard', '/about'])
    })
  })

  it('hides the Universities page from university-scoped admins (Super Admin only)', async () => {
    // university.view is still granted to University Admin for dropdown
    // fetches, but the page itself must not appear without system scope.
    renderSidebar(['dashboard.view', 'university.view'])

    await waitFor(() => {
      const hrefs = linkHrefs()
      expect(hrefs).not.toContain('/universities')
    })
  })

  it('clicking the resize handle collapses to the icon rail and expands back', async () => {
    const { container } = renderSidebar(['dashboard.view'])
    await waitFor(() => expect(linkHrefs()).toEqual(['/dashboard', '/about']))

    // The collapse button lives outside the <aside> (it pokes past the
    // sidebar's edge), so target it by its accessible name.
    const handle = screen.getByRole('button', { name: 'Collapse menu' })
    // The --sidebar-w variable lives on the wrapper that carries the width.
    const wrapper = container.querySelector('aside').parentElement

    // A pointer-down + pointer-up without movement is treated as a click,
    // toggling between the default width (288px) and the icon rail (80px).
    fireEvent.pointerDown(handle, { clientX: 100, clientY: 10 })
    fireEvent.pointerUp(handle, { clientX: 100, clientY: 10 })

    expect(wrapper.style.getPropertyValue('--sidebar-w')).toBe('80px')

    fireEvent.pointerDown(handle, { clientX: 100, clientY: 10 })
    fireEvent.pointerUp(handle, { clientX: 100, clientY: 10 })

    expect(wrapper.style.getPropertyValue('--sidebar-w')).toBe('288px')
  })
})
