import { describe, expect, it, afterEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { api, apiOptions, DATA_CHANNEL_NAME, TAB_ID } from '../api/client'
import { useOptions } from '../hooks/useOptions'
import { useCrud } from '../hooks/useCrud'
import { mockApi } from './utils'

// The module's relay uses a real BroadcastChannel (jsdom supports it). A
// "remote tab" is just another BroadcastChannel on the same channel name in
// the same window: messages posted there reach the module's onmessage, and
// the module's own broadcasts are observable there. Each test's remote
// channel is closed afterwards so nothing leaks into the next test.
const remoteChannels = []
function remoteTab() {
  const ch = new BroadcastChannel(DATA_CHANNEL_NAME)
  remoteChannels.push(ch)
  return ch
}

afterEach(() => {
  for (const ch of remoteChannels.splice(0)) ch.close()
})

function envelope(rows) {
  return {
    success: true,
    data: { data: rows, current_page: 1, last_page: 1, total: rows.length, from: 1, to: rows.length },
  }
}

function CrudHarness() {
  const crud = useCrud('/widgets')
  return <div data-testid="crud">{crud.loading ? 'loading' : `rows:${crud.rows.length}`}</div>
}

function OptionsProbe() {
  const { env } = useOptions('/student-programs?lite=1&per_page=500')
  const programs = env?.data?.data ?? []
  return <div data-testid="probe">{programs.map((p) => p.student?.name).join(',')}</div>
}

describe('cross-tab data propagation', () => {
  it('invalidates dependent option lists when another tab writes a student', async () => {
    let spFetches = 0
    let uniFetches = 0
    mockApi((url) => {
      if (String(url).includes('/student-programs')) {
        spFetches += 1
        return { body: envelope([{ student_program_id: 1, student: { name: 'Ahmad' } }]) }
      }
      if (String(url).includes('/universities')) {
        uniFetches += 1
        return { body: envelope([{ university_id: 1, university_name: 'KEU' }]) }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    const spUrl = '/student-programs?lite=1&per_page=500'
    const uniUrl = '/universities?per_page=100'
    await apiOptions(spUrl)
    await apiOptions(uniUrl)
    expect(spFetches).toBe(1)
    expect(uniFetches).toBe(1)

    // A different tab edits a student → it broadcasts the change.
    const remote = remoteTab()
    await act(async () => {
      remote.postMessage({ tabId: 'other-tab', resources: ['/students'] })
      await new Promise((r) => setTimeout(r, 10))
    })

    // /student-programs embeds students, so it refetches; /universities is
    // an unrelated resource and must stay cached.
    await apiOptions(spUrl)
    await apiOptions(uniUrl)
    expect(spFetches).toBe(2)
    expect(uniFetches).toBe(1)
  })

  it('refreshes a mounted dropdown when another tab edits the embedded resource', async () => {
    const store = [{ student_program_id: 1, student: { name: 'Ahmad' } }]
    mockApi((url) => {
      if (String(url).includes('/student-programs')) return { body: envelope(store) }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    render(<OptionsProbe />)
    await screen.findByText('Ahmad')

    // Another tab renames the student.
    act(() => {
      store[0].student.name = 'Ahmad Karimi'
    })
    const remote = remoteTab()
    await act(async () => {
      remote.postMessage({ tabId: 'other-tab', resources: ['/students'] })
      await new Promise((r) => setTimeout(r, 30))
    })

    // The mounted dropdown refreshed without any manual reload.
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('Ahmad Karimi'))
  })

  it('broadcasts the full affected set and ignores its own echo', async () => {
    let widgetFetches = 0
    mockApi((url, opts) => {
      if (String(url).includes('/widgets')) {
        const method = opts?.method ?? 'GET'
        if (method === 'PUT') return { body: { success: true, data: {} } }
        widgetFetches += 1
        return { body: envelope([{ id: 1, name: 'row' }]) }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    render(<CrudHarness />)
    await waitFor(() => expect(widgetFetches).toBe(1))

    const remote = remoteTab()
    const got = new Promise((resolve) => {
      remote.onmessage = (e) => resolve(e.data)
    })

    await act(async () => {
      await api('/widgets/1', { method: 'PUT', body: { name: 'x' } })
    })

    // The write was announced on the channel, tagged with the sender's TAB_ID.
    const msg = await got
    expect(msg.tabId).toBe(TAB_ID)
    expect(msg.resources).toEqual(['/widgets'])

    // Own echo was skipped and the live listener reloaded exactly once —
    // no duplicate processing, no extra fetches.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300))
    })
    expect(widgetFetches).toBe(2)
  })

  it('does not re-broadcast when a remote change triggers a local refetch', async () => {
    let fetches = 0
    mockApi((url) => {
      if (String(url).includes('/widgets')) {
        fetches += 1
        return { body: envelope([{ id: 1, name: 'row' }]) }
      }
      return { status: 404, body: { success: false, message: 'unexpected call' } }
    })

    render(<CrudHarness />)
    await waitFor(() => expect(fetches).toBe(1))

    const remote = remoteTab()
    const received = []
    remote.onmessage = (e) => received.push(e.data)

    await act(async () => {
      remote.postMessage({ tabId: 'other-tab', resources: ['/widgets'] })
      await new Promise((r) => setTimeout(r, 300))
    })

    // The local reload happened (GETs never broadcast), so nothing new was
    // posted on the channel — no infinite refresh loop.
    expect(fetches).toBe(2)
    expect(received).toHaveLength(0)
  })

  it('a student write broadcasts students plus the lists that embed them', async () => {
    mockApi(() => ({ body: { success: true, data: {} } }))

    const remote = remoteTab()
    const got = new Promise((resolve) => {
      remote.onmessage = (e) => resolve(e.data)
    })

    await act(async () => {
      await api('/students/5', { method: 'PUT', body: { name: 'x' } })
    })

    const msg = await got
    expect([...msg.resources].sort()).toEqual(['/defense-evaluations', '/student-programs', '/students'])
  })
})
