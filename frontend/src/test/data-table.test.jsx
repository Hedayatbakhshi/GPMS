import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import DataTable from '../components/DataTable'

const COLUMNS = [
  { key: 'name', header: 'Name', sortable: true, sortValue: (r) => r.name },
  { key: 'year', header: 'Year', sortable: true, sortValue: (r) => r.year },
  { key: 'note', header: 'Note' },
]

const ROWS = [
  { id: 1, name: 'Charlie', year: 2020, note: 'a' },
  { id: 2, name: 'Alice', year: 2022, note: 'b' },
  { id: 3, name: 'Bob', year: 2021, note: 'c' },
]

const META = { current_page: 1, last_page: 1, total: 3, from: 1, to: 3 }

function renderTable(props = {}) {
  return render(
    <LanguageProvider>
      <DataTable columns={COLUMNS} rows={ROWS} meta={META} loading={false} {...props} />
    </LanguageProvider>,
  )
}

describe('DataTable', () => {
  beforeEach(() => {
    localStorage.clear()
    // Default language is Dari — pin English so string assertions are stable.
    localStorage.setItem('gpms_lang', 'en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders all columns and rows', () => {
    renderTable()
    expect(screen.getByText('Charlie')).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
  })

  it('sorts rows ascending then descending on header click', () => {
    renderTable()
    const nameHeader = screen.getByText('Name')
    const firstRow = () => screen.getAllByRole('row')[1].textContent

    // Initial order is as passed in.
    expect(firstRow()).toContain('Charlie')

    // Click once → ascending: Alice, Bob, Charlie.
    fireEvent.click(nameHeader)
    expect(firstRow()).toContain('Alice')

    // Click twice → descending: Charlie, Bob, Alice.
    fireEvent.click(nameHeader)
    expect(firstRow()).toContain('Charlie')
  })

  it('sorts by a different column with a custom sortValue', () => {
    renderTable()
    fireEvent.click(screen.getByText('Year'))
    // Ascending year: 2020, 2021, 2022 → Charlie, Bob, Alice.
    const names = screen.getAllByRole('row').slice(1).map((r) => r.textContent)
    expect(names[0]).toContain('Charlie')
    expect(names[2]).toContain('Alice')
  })

  it('hides a column via the columns menu and persists the choice', () => {
    renderTable({ tableId: 'test-table' })
    fireEvent.click(screen.getByRole('button', { name: /columns/i }))

    // Uncheck the "Note" column.
    const noteCheckbox = screen.getAllByRole('checkbox').find((c) => c.closest('label').textContent === 'Note')
    fireEvent.click(noteCheckbox)

    // Close the menu, then the header + cells for Note disappear.
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('Note')).not.toBeInTheDocument()
    expect(screen.queryByText('a')).not.toBeInTheDocument()

    // Persisted for the next mount.
    expect(JSON.parse(localStorage.getItem('gpms:table-cols:test-table'))).toEqual(['note'])
  })

  it('restores hidden columns from localStorage on mount', () => {
    localStorage.setItem('gpms:table-cols:restored', JSON.stringify(['year']))
    renderTable({ tableId: 'restored' })
    expect(screen.queryByText('Year')).not.toBeInTheDocument()
    expect(screen.getByText('Name')).toBeInTheDocument()
  })

  it('renders the columns menu only when tableId is provided', () => {
    renderTable()
    expect(screen.queryByRole('button', { name: /columns/i })).not.toBeInTheDocument()
  })

  it('applies the sticky header class when sticky is enabled', () => {
    const { container } = renderTable({ sticky: true })
    expect(container.querySelector('thead').className).toContain('sticky')
  })

  it('has a sticky header by default so every list page scrolls safely', () => {
    const { container } = renderTable()
    expect(container.querySelector('thead').className).toContain('sticky')
    // The max-height scroll container must reset in print so tables aren't clipped.
    expect(container.querySelector('table').parentElement.className).toContain('print:max-h-none')
  })

  it('shows the empty state when there are no rows', () => {
    renderTable({ rows: [] })
    expect(screen.getByText(/nothing here yet/i)).toBeInTheDocument()
  })

  it('renders and fires the empty-state action when provided', () => {
    const onClick = vi.fn()
    renderTable({ rows: [], emptyAction: { label: 'Clear filters', onClick } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('does not render the empty-state action when not provided', () => {
    renderTable({ rows: [] })
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })
})
