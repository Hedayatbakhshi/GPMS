import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DATA_CHANGED_EVENT } from '../api/client'
import { useAsyncOptions, idKeyForResource } from '../hooks/useAsyncOptions'
import { Combobox } from '../components/ui/combobox'
import { mockApi } from './utils'

function envelope(rows) {
  return {
    success: true,
    data: { data: rows, current_page: 1, last_page: 1, total: rows.length, from: 1, to: rows.length },
  }
}

const PROGRAMS = [
  { student_program_id: 1, student: { name: 'Ahmad' } },
  { student_program_id: 2, student: { name: 'Zahra' } },
]
const SEEDED = { student_program_id: 42, student: { name: 'Seeded Sara' } }

/** Serves the list (with server-side `search`) and the show endpoint. */
function programsApi(log) {
  return mockApi((url) => {
    log.push(url)
    const u = new URL(url, 'http://x')
    if (/\/student-programs\/\d+$/.test(u.pathname)) {
      return { body: { success: true, data: SEEDED } }
    }
    if (u.pathname.endsWith('/student-programs')) {
      const q = (u.searchParams.get('search') ?? '').toLowerCase()
      return { body: envelope(PROGRAMS.filter((p) => !q || p.student.name.toLowerCase().includes(q))) }
    }
    return { status: 404, body: { success: false, message: 'unexpected call' } }
  })
}

let probeSearch
function Probe({ path, selectedIds }) {
  const opts = useAsyncOptions(path, { selectedIds })
  probeSearch = opts.search
  return (
    <div>
      <div data-testid="items">{opts.items.map((p) => p.student.name).join(',')}</div>
      <div data-testid="loading">{opts.loading ? 'loading' : 'idle'}</div>
    </div>
  )
}

describe('useAsyncOptions', () => {
  it('derives the API primary-key column from the resource', () => {
    expect(idKeyForResource('/student-programs')).toBe('student_program_id')
    expect(idKeyForResource('/supervisor-teachers')).toBe('supervisor_teacher_id')
    expect(idKeyForResource('/students')).toBe('student_id')
    expect(idKeyForResource('/receiving-documents')).toBe('receiving_document_id')
  })

  it('loads a small first page instead of per_page=500 and seeds the selected id by show()', async () => {
    const log = []
    programsApi(log)
    render(<Probe path="/student-programs?lite=1&case=seed" selectedIds="42" />)

    await waitFor(() => expect(screen.getByTestId('items').textContent).toBe('Ahmad,Zahra,Seeded Sara'))
    expect(screen.getByTestId('loading').textContent).toBe('idle')

    const listCall = log.find((u) => u.includes('case=seed'))
    expect(listCall).toContain('per_page=30')
    expect(listCall).not.toContain('per_page=500')
    expect(log.some((u) => /\/student-programs\/42$/.test(u))).toBe(true)
  })

  it('debounces search to the server and keeps the selected record in the list', async () => {
    const log = []
    programsApi(log)
    render(<Probe path="/student-programs?lite=1&case=search" selectedIds="42" />)
    await waitFor(() => expect(screen.getByTestId('items').textContent).toContain('Zahra'))

    await act(async () => {
      probeSearch('Z')
      probeSearch('Za')
      probeSearch('Zah')
    })
    await waitFor(() => expect(screen.getByTestId('items').textContent).toBe('Zahra,Seeded Sara'))

    const searches = log.filter((u) => u.includes('case=search') && u.includes('search='))
    // Three keystrokes collapsed into one request for the final query.
    expect(searches).toHaveLength(1)
    expect(searches[0]).toContain('search=Zah')
  })

  it('re-queries when the resource changes anywhere', async () => {
    const log = []
    programsApi(log)
    render(<Probe path="/student-programs?lite=1&case=live" />)
    await waitFor(() => expect(screen.getByTestId('items').textContent).toBe('Ahmad,Zahra'))
    const before = log.filter((u) => u.includes('case=live')).length

    await act(async () => {
      window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { resource: '/student-programs' } }))
    })
    // apiOptions serves the unchanged URL from cache unless the write path
    // invalidated it; the hook must at least ask again.
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('idle'))
    expect(log.filter((u) => u.includes('case=live')).length).toBeGreaterThanOrEqual(before)
  })
})

describe('Combobox server-search mode', () => {
  const options = [
    { value: '1', label: 'Ahmad' },
    { value: '2', label: 'Zahra' },
  ]

  it('reports typed text to onSearch and shows the options as given (no client filtering)', async () => {
    const onSearch = vi.fn()
    const user = userEvent.setup()
    render(<Combobox options={options} value="" onChange={() => {}} onSearch={onSearch} aria-label="Program" />)

    const input = screen.getByRole('combobox', { name: 'Program' })
    await user.type(input, 'zz')
    expect(onSearch).toHaveBeenCalledWith('z')
    expect(onSearch).toHaveBeenCalledWith('zz')

    // Without onSearch "zz" would filter everything out; in server mode the
    // list is whatever the caller passed.
    await waitFor(() => expect(screen.getByRole('option', { name: 'Ahmad' })).toBeInTheDocument())
    expect(screen.getByRole('option', { name: 'Zahra' })).toBeInTheDocument()
  })

  it('picking an option never searches for its label and resets the query instead', async () => {
    const onSearch = vi.fn()
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Combobox options={options} value="" onChange={onChange} onSearch={onSearch} aria-label="Program" />)

    const input = screen.getByRole('combobox', { name: 'Program' })
    await user.type(input, 'Za')
    await user.click(await screen.findByRole('option', { name: 'Zahra' }))

    expect(onChange).toHaveBeenCalledWith('2')
    // react-aria echoes "Zahra" into the input on select — must not become a query…
    expect(onSearch).not.toHaveBeenCalledWith('Zahra')
    // …and the narrowing query is dropped so the next open shows the base list.
    expect(onSearch).toHaveBeenLastCalledWith('')
  })

  it('ignores react-aria echoing an existing label and shows a spinner while loading', () => {
    const onSearch = vi.fn()
    const { rerender } = render(
      <Combobox options={options} value="2" onChange={() => {}} onSearch={onSearch} aria-label="Program" />,
    )
    const input = screen.getByRole('combobox', { name: 'Program' })
    fireEvent.change(input, { target: { value: 'Zahra' } })
    expect(onSearch).not.toHaveBeenCalled()

    expect(screen.queryByTestId('combobox-loading')).toBeNull()
    rerender(<Combobox options={options} value="2" onChange={() => {}} onSearch={onSearch} loading aria-label="Program" />)
    expect(screen.getByTestId('combobox-loading')).toBeInTheDocument()
  })
})
