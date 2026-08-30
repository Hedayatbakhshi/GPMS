import { describe, expect, it } from 'vitest'
import { waitFor } from '@testing-library/react'
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ApprovalBell from '../components/ApprovalBell'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { LanguageProvider } from '../context/LanguageContext'
import { mockApi, seedSession } from './utils'

const ME = {
  success: true,
  data: {
    user: { id: 1, username: 'admin' },
    roles: ['University Admin'],
    permissions: ['document.approve', 'verification.view'],
  },
}

function Harness({ refreshMs }) {
  const [open, setOpen] = useState(false)
  return (
    <ApprovalBell
      open={open}
      onToggle={() => setOpen((o) => !o)}
      onClose={() => setOpen(false)}
      refreshMs={refreshMs}
    />
  )
}

function renderBell(refreshMs) {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider><AuthProvider>
          <Harness refreshMs={refreshMs} />
        </AuthProvider></ToastProvider>
      </LanguageProvider>
    </MemoryRouter>,
  )
}

describe('ApprovalBell', () => {
  it('keeps the empty state visible while refreshing on open (no blink)', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    let approvals = 0
    let verifications = 0
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME }
      approvals += url.includes('/document-approvals') ? 1 : 0
      verifications += url.includes('/verification-forms') ? 1 : 0
      const n = url.includes('/document-approvals') ? approvals : verifications
      // Initial mount load resolves; the open-triggered refresh hangs to
      // simulate a slow API while we assert the panel didn't blank out.
      if (n <= 1) return { body: { success: true, data: { data: [], total: 0 } } }
      return new Promise(() => {})
    })
    const user = userEvent.setup()
    renderBell()

    const bell = await screen.findByRole('button', { name: 'Notifications' })
    await user.click(bell)

    // The refresh is pending, yet the empty state must remain rendered —
    // previously the loading flip hid it, causing the visible blink.
    expect(screen.getByText('No pending approvals')).toBeInTheDocument()
  })

  it('shows the combined pending count on the badge', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME }
      if (url.includes('/document-approvals')) return { body: { success: true, data: { data: [], total: 3 } } }
      return { body: { success: true, data: { data: [], total: 2 } } }
    })
    renderBell()

    expect(await screen.findByText('5')).toBeInTheDocument()
  })

  it('keeps the panel mounted during the 500ms exit animation, then unmounts', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME }
      return { body: { success: true, data: { data: [], total: 0 } } }
    })
    const user = userEvent.setup()
    renderBell()

    const bell = await screen.findByRole('button', { name: 'Notifications' })
    await user.click(bell)
    expect(screen.getByText('No pending approvals')).toBeInTheDocument()

    // Click again to close — the panel must stay mounted while it fades out.
    await user.click(bell)
    expect(screen.getByText('No pending approvals')).toBeInTheDocument()

    // ...and unmount once the 500ms exit animation finishes.
    await waitFor(() => {
      expect(screen.queryByText('No pending approvals')).not.toBeInTheDocument()
    }, { timeout: 1500 })
  })

  it('does not flash the panel when clicking outside while it is closed', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME }
      return { body: { success: true, data: { data: [], total: 0 } } }
    })
    const user = userEvent.setup()
    renderBell()

    await screen.findByRole('button', { name: 'Notifications' })

    // Click the page body — the always-active outside-click listener fires,
    // but with the panel closed it must NOT mount a 500ms closing flash.
    await user.click(document.body)
    expect(screen.queryByText('No pending approvals')).not.toBeInTheDocument()
  })

  it('refreshes the badge periodically while mounted', async () => {
    localStorage.setItem('gpms_lang', 'en')
    seedSession()
    let docCalls = 0
    mockApi((url) => {
      if (url.includes('/auth/me')) return { body: ME }
      if (url.includes('/document-approvals')) {
        docCalls += 1
        return { body: { success: true, data: { data: [], total: 0 } } }
      }
      return { body: { success: true, data: { data: [], total: 0 } } }
    })
    // A short interval (60ms) stands in for the production 30s cadence.
    renderBell(60)

    await screen.findByRole('button', { name: 'Notifications' })
    // The button renders synchronously, but the mount fetch fires a tick
    // later in an effect — wait for the first call before capturing the
    // baseline so the race can't report 0 calls.
    await waitFor(() => expect(docCalls).toBeGreaterThanOrEqual(1))
    const before = docCalls

    await waitFor(() => expect(docCalls).toBeGreaterThan(before))
  })
})
