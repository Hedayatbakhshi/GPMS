import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Layout from '../components/Layout'
import { DEFAULT_W, MIN_W } from '../components/Sidebar'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { ThemeProvider } from '../context/ThemeContext'
import { mockApi, seedSession } from './utils'

// jsdom defaults to 1024px. The shell branches on this number twice: at mount
// (mobile starts with the drawer closed) and on every navigation.
function setViewport(width) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
}

function renderShell() {
  localStorage.setItem('gpms_lang', 'en')
  seedSession()
  mockApi((url) => {
    if (String(url).includes('/auth/me')) {
      return {
        body: {
          success: true,
          data: { user: { id: 1, username: 'admin' }, roles: ['University Admin'], permissions: ['dashboard.view'] },
        },
      }
    }
    return { body: { success: true, data: { data: [], total: 0 } } }
  })

  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/dashboard" element={<div>DASHBOARD-MARKER</div>} />
                </Route>
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

// The sidebar used to live inside a `hidden lg:flex` desktop column, which
// display:none'd the fixed drawer (and its backdrop) on phones no matter what
// the open state said. Nothing between the drawer and <body> may hide it.
// True when the element sits inside a `lg:hidden` wrapper — how the app
// expresses "phone only" (jsdom applies no CSS, so the class is the signal).
function isPhoneOnly(el) {
  for (let node = el; node; node = node.parentElement) {
    if (typeof node.className === 'string' && node.className.includes('lg:hidden')) return true
  }
  return false
}

function expectNoHiddenAncestor(el) {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    expect(node.className).not.toMatch(/(^|\s)hidden(\s|$)/)
  }
}

describe('App shell', () => {
  beforeEach(() => setViewport(1024))

  it('collapses the sidebar and the header into one continuous chrome', async () => {
    const { container } = renderShell()

    await waitFor(() => expect(container.querySelector('aside')).toBeInTheDocument())
    const aside = container.querySelector('aside')
    const header = container.querySelector('header')

    // Same surface class on both halves — that is what makes the seam invisible.
    expect(aside.className).toContain('shell-sidebar')
    expect(header.className).toContain('shell-header')
    // Branding folded into the sidebar's own top row (no separate island).
    expect(aside).toHaveTextContent('GPMS')
    expect(header.querySelector('aside')).toBeNull()

    // The header's drawer button is now phone-only: from lg up the sidebar is a
    // permanent column with its own collapse control at the bottom.
    expect(isPhoneOnly(screen.getByLabelText('Toggle sidebar'))).toBe(true)
  })

  it('keeps the resize handle, the nav thumb and the row entrance animations', async () => {
    const { container } = renderShell()

    await waitFor(() => expect(container.querySelector('aside')).toBeInTheDocument())
    // Two collapse affordances on purpose: the stage handle on the edge and
    // the full-width button at the bottom of the sidebar.
    expect(screen.getAllByRole('button', { name: 'Collapse menu' })).toHaveLength(2)
    expect(container.querySelector('.nav-thumb')).toBeInTheDocument()
    expect(container.querySelector('.nav-handlebar')).toBeInTheDocument()
  })

  it('folds the sidebar to the icon rail from the bottom control', async () => {
    const { container } = renderShell()
    const aside = await waitFor(() => {
      const el = container.querySelector('aside')
      expect(el).toBeInTheDocument()
      return el
    })
    const column = aside.parentElement
    const user = userEvent.setup()

    expect(column.style.getPropertyValue('--sidebar-w')).toBe(`${DEFAULT_W}px`)

    await user.click(screen.getByText('Collapse menu').closest('button'))
    expect(column.style.getPropertyValue('--sidebar-w')).toBe(`${MIN_W}px`)

    // Collapsed, the same control offers the way back.
    await user.click(screen.getByText('Expand menu').closest('button'))
    expect(column.style.getPropertyValue('--sidebar-w')).toBe(`${DEFAULT_W}px`)
  })

  it('re-centers the page column when the sidebar folds to the rail', async () => {
    const { container } = renderShell()
    const root = container.firstChild
    await waitFor(() => expect(root.style.getPropertyValue('--sb-offset')).toBe(`${DEFAULT_W}px`))

    // Desktop collapses to the rail (never to nothing), so the offset tracks the
    // width the sidebar actually occupies — rail included.
    await userEvent.setup().click(screen.getByText('Collapse menu').closest('button'))

    await waitFor(() => expect(root.style.getPropertyValue('--sb-offset')).toBe(`${MIN_W}px`))
  })

  it('renders a reachable drawer on phones and opens it from the header', async () => {
    setViewport(375)
    const { container } = renderShell()

    const aside = await waitFor(() => {
      const el = container.querySelector('aside')
      expect(el).toBeInTheDocument()
      return el
    })
    expectNoHiddenAncestor(aside)

    // Closed on phones: the drawer starts slid out of view (not unmounted).
    const drawer = aside.parentElement
    expect(drawer.className).toContain('-translate-x-full')

    await userEvent.setup().click(screen.getByLabelText('Toggle sidebar'))

    await waitFor(() => expect(drawer.className).toContain('translate-x-0'))
    // Backdrop is only in the tree while the drawer is open.
    expect(container.querySelector('.bg-black\\/50')).toBeInTheDocument()

    // Below lg the edge handle is hidden, so the bottom control is what puts
    // the drawer away again.
    await userEvent.setup().click(screen.getByText('Collapse menu').closest('button'))
    await waitFor(() => expect(drawer.className).toContain('-translate-x-full'))
  })
})
