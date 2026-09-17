import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import { BarChart, DonutChart } from '../components/Charts'

function wrap(node) {
  return render(<LanguageProvider>{node}</LanguageProvider>)
}

describe('DonutChart', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('gpms_lang', 'en')
  })

  it('shows the center total and legend values', () => {
    wrap(
      <DonutChart
        segments={[
          { label: 'Active', value: 8, color: '#10b981' },
          { label: 'Graduated', value: 2, color: '#6366f1' },
        ]}
        center={{ value: 10, label: 'Programs' }}
      />,
    )

    expect(screen.getByText('10')).toBeInTheDocument()
    expect(screen.getByText('Programs')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Graduated')).toBeInTheDocument()
    // Legend values: 8 and 2 (both present in the legend list).
    expect(screen.getAllByText('8').length).toBeGreaterThan(0)
    expect(screen.getAllByText('2').length).toBeGreaterThan(0)
  })

  it('renders an empty ring when total is zero', () => {
    wrap(<DonutChart segments={[]} center={{ value: 0, label: '' }} />)
    expect(screen.getByLabelText('Donut chart')).toBeInTheDocument()
  })

  it('shows each segment share when showPercent is on (dashboard legend)', () => {
    wrap(
      <DonutChart
        segments={[
          { label: 'Active', value: 3, color: '#10b981' },
          { label: 'Graduated', value: 1, color: '#6366f1' },
        ]}
        center={{ value: 4, label: 'Programs' }}
        showPercent
      />,
    )

    expect(screen.getByText('75%')).toBeInTheDocument()
    expect(screen.getByText('25%')).toBeInTheDocument()
  })
})

describe('BarChart', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('gpms_lang', 'en')
  })

  it('renders labels and values for each item', () => {
    wrap(
      <BarChart
        items={[
          { label: 'Suggestion', value: 5, color: '#10b981' },
          { label: 'Defense', value: 3, color: '#8b5cf6' },
        ]}
      />,
    )

    expect(screen.getByText('Suggestion')).toBeInTheDocument()
    expect(screen.getByText('Defense')).toBeInTheDocument()
    expect(screen.getAllByText('5').length).toBeGreaterThan(0)
    expect(screen.getAllByText('3').length).toBeGreaterThan(0)
  })

  it('handles an empty item list without crashing', () => {
    const { container } = wrap(<BarChart items={[]} />)
    expect(container).toBeTruthy()
  })
})
