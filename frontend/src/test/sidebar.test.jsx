import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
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

// Every sidebar permission granted, so all nav sections (and About) are
// visible — the exact order hover-gated arrow navigation moves through.
const ALL_PERMS = [
  'dashboard.view', 'system.admin', 'faculty.view', 'department.view',
  'degree.view', 'educational-plan.view', 'class.view', 'semester.view',
  'subject.view', 'student.view', 'student-program.view', 'supervisor-teacher.view',
  'suggestion.view', 'committee.view', 'proposal.view', 'progress-report.view',
  'verification.view', 'commitment.view', 'evaluation.view', 'defense.view',
  'receiving-document.view', 'library.view', 'document.approve', 'checklist.view',
  'user.view', 'role.view', 'permission.view',
]

// Renders the current route so keyboard navigation can be asserted.
function PathProbe() {
  const location = useLocation()
  return <span data-testid="path">{location.pathname}</span>
}

// Like renderSidebar, but wraps the sidebar in real Routes so navigation
// via the arrow keys is observable through PathProbe.
function renderSidebarWithPath(permissions, initialPath = '/dashboard') {
  localStorage.setItem('gpms_lang', 'en')
  seedSession()
  mockApi(() => ({
    body: {
      success: true,
      data: { user: { id: 1, username: 'admin' }, roles: ['University Admin'], permissions },
    },
  }))

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LanguageProvider>
        <ToastProvider><AuthProvider>
          <Routes>
            <Route path="*" element={<PathProbe />} />
          </Routes>
          <SidebarHarness />
        </AuthProvider></ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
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

    // Two controls share the "Collapse menu" name: the stage handle sitting
    // outside the <aside> (this one) and the full-width button at the bottom of
    // the sidebar. Pick the handle — it is the only one that drags.
    const handle = screen
      .getAllByRole('button', { name: 'Collapse menu' })
      .find((b) => !b.closest('aside'))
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

  it('navigates directly with Ctrl+Arrow Down/Up (no hover needed)', async () => {
    renderSidebarWithPath(ALL_PERMS, '/dashboard')
    await waitFor(() => expect(linkHrefs()).toContain('/students'))
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard')

    // Without Ctrl, arrows keep their default behaviour (page scrolling).
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard')

    // Ctrl+Arrow Down goes Dashboard → Universities.
    fireEvent.keyDown(window, { key: 'ArrowDown', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/universities')

    // Ctrl+Arrow Up returns to the previous page.
    fireEvent.keyDown(window, { key: 'ArrowUp', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard')

    // At the very top, Ctrl+Arrow Up is a no-op (no wrap-around to About).
    fireEvent.keyDown(window, { key: 'ArrowUp', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard')
  })

  it('starts at the first sidebar page when the current page is not in the sidebar (Ctrl+Down)', async () => {
    // A non-sidebar page (e.g. a detail view or login) — Ctrl+Down starts at
    // the first sidebar page. Wait on a permission-gated link so the nav
    // (and kbdTargets) has resolved.
    renderSidebarWithPath(ALL_PERMS, '/some/other-page')
    await waitFor(() => expect(linkHrefs()).toContain('/students'))

    fireEvent.keyDown(window, { key: 'ArrowDown', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard')
  })

  it('backs off when a focused component already handled the Ctrl+Arrow key', async () => {
    // Arrow-scroll areas (table bodies, modals) consume Arrow keys first;
    // the global shortcut must not also navigate (double action).
    const { container } = renderSidebarWithPath(ALL_PERMS, '/dashboard')
    await waitFor(() => expect(linkHrefs()).toContain('/students'))

    const blocker = container.querySelector('aside')
    const stop = (e) => { e.preventDefault() }
    blocker.addEventListener('keydown', stop)
    fireEvent.keyDown(blocker, { key: 'ArrowDown', ctrlKey: true })
    blocker.removeEventListener('keydown', stop)

    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard')
  })

  it('starts at the last sidebar page when the current page is not in the sidebar (Ctrl+Up)', async () => {
    renderSidebarWithPath(ALL_PERMS, '/some/other-page')
    await waitFor(() => expect(linkHrefs()).toContain('/students'))

    fireEvent.keyDown(window, { key: 'ArrowUp', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/about')
  })

  it('stops at the last sidebar item (About) without wrapping', async () => {
    renderSidebarWithPath(ALL_PERMS, '/activity-logs')
    await waitFor(() => expect(linkHrefs()).toContain('/about'))

    // Activity Logs is the last section item; Ctrl+Down reaches the About link.
    fireEvent.keyDown(window, { key: 'ArrowDown', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/about')

    // No wrap-around at the bottom.
    fireEvent.keyDown(window, { key: 'ArrowDown', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/about')

    // Ctrl+Up leaves About back to Activity Logs.
    fireEvent.keyDown(window, { key: 'ArrowUp', ctrlKey: true })
    expect(screen.getByTestId('path')).toHaveTextContent('/activity-logs')
  })
})
