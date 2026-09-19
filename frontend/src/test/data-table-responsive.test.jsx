import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import DataTable from '../components/DataTable'

const COLUMNS = [
  { key: 'name', header: 'Name', sortable: true, sortValue: (r) => r.name },
  { key: 'year', header: 'Year' },
  { key: 'actions', header: 'Actions', render: (r) => <button type="button">Edit {r.name}</button> },
]

const ROWS = [
  { id: 1, name: 'Charlie', year: 2020 },
  { id: 2, name: 'Alice', year: 2022 },
]

const META = { current_page: 1, last_page: 1, total: 2, from: 1, to: 2 }

function renderTable(props = {}) {
  return render(
    <LanguageProvider>
      <DataTable columns={COLUMNS} rows={ROWS} meta={META} loading={false} {...props} />
    </LanguageProvider>,
  )
}

/** Make matchMedia answer `matches` for the phone query only. */
function mockViewport(phone) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: phone && query.includes('767.98px'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

describe('DataTable responsive + empty states', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('gpms_lang', 'en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders a real table on desktop and no card list', () => {
    mockViewport(false)
    renderTable()
    expect(screen.getByTestId('datatable-table')).toBeInTheDocument()
    expect(screen.queryByTestId('datatable-cards')).not.toBeInTheDocument()
    expect(screen.getByText('Charlie')).toBeInTheDocument()
  })

  it('renders one card per row on phones, with labelled values and actions in the footer', () => {
    mockViewport(true)
    renderTable()
    const cards = screen.getByTestId('datatable-cards')
    expect(cards.querySelectorAll('li')).toHaveLength(2)
    // Column headers become the labels of each card line…
    expect(cards.querySelectorAll('dt')).toHaveLength(4) // 2 rows × (Name, Year)
    expect(cards.querySelector('dt').textContent).toBe('Name')
    // …the actions column is not labelled but its buttons are still there.
    expect(cards.textContent).not.toContain('Actions')
    expect(screen.getByRole('button', { name: 'Edit Charlie' })).toBeInTheDocument()
    // The wide table is not in the phone DOM at all — no sideways scrolling.
    expect(screen.queryByTestId('datatable-table')).not.toBeInTheDocument()
  })

  it('exposes sortable headers to the keyboard and reflects the direction', () => {
    mockViewport(false)
    renderTable()
    const header = screen.getByRole('columnheader', { name: /^Name$/ })
    expect(header.getAttribute('aria-sort')).toBeNull()
    fireEvent.keyDown(header, { key: 'Enter' })
    expect(header.getAttribute('aria-sort')).toBe('ascending')
    expect(screen.getAllByRole('row')[1].textContent).toContain('Alice')
    fireEvent.keyDown(header, { key: ' ' })
    expect(header.getAttribute('aria-sort')).toBe('descending')
  })

  it('tells "nothing here yet" apart from "no matches"', () => {
    mockViewport(false)
    const { rerender } = renderTable({ rows: [] })
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument()

    rerender(
      <LanguageProvider>
        <DataTable columns={COLUMNS} rows={[]} meta={META} loading={false} filtered />
      </LanguageProvider>,
    )
    expect(screen.getByText('No matches')).toBeInTheDocument()
    expect(screen.getByText(/adjusting the search/i)).toBeInTheDocument()
  })

  it('renders the empty-state action as a primary CTA when the list is genuinely empty', () => {
    mockViewport(false)
    const onClick = vi.fn()
    renderTable({ rows: [], emptyAction: { label: 'Add student', onClick } })
    const cta = screen.getByRole('button', { name: 'Add student' })
    expect(cta.className).toContain('btn-primary')
    fireEvent.click(cta)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
