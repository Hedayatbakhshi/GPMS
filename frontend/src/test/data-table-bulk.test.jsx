import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import DataTable from '../components/DataTable'

const COLUMNS = [{ key: 'name', header: 'Name' }]
const ROWS = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
]
const META = { current_page: 1, last_page: 1, total: 2, from: 1, to: 2 }

function renderTable(props = {}) {
  return render(
    <LanguageProvider>
      <DataTable columns={COLUMNS} rows={ROWS} meta={META} loading={false} {...props} />
    </LanguageProvider>,
  )
}

describe('DataTable bulk selection', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('gpms_lang', 'en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders a checkbox column when selectable', () => {
    renderTable({ selectable: true, rowKey: 'id', bulkActions: [] })
    // Header select-all + one checkbox per row.
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
  })

  it('shows the selection bar with the count and runs the bulk action with the row keys', () => {
    const onClick = vi.fn()
    renderTable({
      selectable: true,
      rowKey: 'id',
      bulkActions: [{ key: 'del', label: 'Delete selected', onClick }],
    })
    fireEvent.click(screen.getAllByRole('checkbox')[1]) // Alice
    expect(screen.getByText('1 selected')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /delete selected/i }))
    expect(onClick).toHaveBeenCalledWith(['1'])
  })

  it('selects all via the header checkbox and clears the selection after the action resolves', async () => {
    const onClick = vi.fn().mockResolvedValue()
    renderTable({
      selectable: true,
      rowKey: 'id',
      bulkActions: [{ key: 'del', label: 'Delete selected', onClick }],
    })
    fireEvent.click(screen.getAllByRole('checkbox')[0]) // select all
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /delete selected/i }))
    await waitFor(() => expect(screen.queryByText(/selected/)).not.toBeInTheDocument())
    expect(onClick).toHaveBeenCalledWith(['1', '2'])
  })

  it('does not render checkboxes when selectable is off', () => {
    renderTable()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})

describe('DataTable density toggle', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('gpms_lang', 'en')
  })

  it('toggles comfortable/compact and persists the choice', () => {
    const { container } = renderTable({ tableId: 'density-table' })
    // Default comfortable → toggle shows "Comfortable" and roomier rows
    // (horizontal padding is px-3 in both modes; density changes row height).
    expect(screen.getByRole('button', { name: /comfortable/i })).toBeInTheDocument()
    expect(container.querySelector('td').className).toContain('px-3')
    expect(container.querySelector('td').className).toContain('py-2')
    expect(container.querySelector('td').className).not.toContain('py-1.5')

    fireEvent.click(screen.getByRole('button', { name: /comfortable/i }))
    expect(screen.getByRole('button', { name: /compact/i })).toBeInTheDocument()
    expect(container.querySelector('td').className).toContain('px-3')
    expect(container.querySelector('td').className).toContain('py-1.5')
    expect(localStorage.getItem('gpms:table-density')).toBe('compact')
  })
})
