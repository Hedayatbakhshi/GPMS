import { describe, expect, it } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import AmbientEdgeGlow from '../components/AmbientEdgeGlow'

describe('AmbientEdgeGlow', () => {
  it('renders only the requested edge glows', () => {
    const { container } = render(<AmbientEdgeGlow edges={['left', 'right', 'bottom']} />)

    expect(container.querySelector('.edge-glow-left')).toBeTruthy()
    expect(container.querySelector('.edge-glow-right')).toBeTruthy()
    expect(container.querySelector('.edge-glow-bottom')).toBeTruthy()
    expect(container.querySelector('.edge-glow-top')).toBeNull()
  })

  it('renders all four edges by default', () => {
    const { container } = render(<AmbientEdgeGlow />)

    for (const edge of ['left', 'right', 'top', 'bottom']) {
      expect(container.querySelector(`.edge-glow-${edge}`)).toBeTruthy()
    }
  })

  it('tracks the pointer by writing position vars (no re-renders needed)', () => {
    const { container } = render(<AmbientEdgeGlow />)
    const overlay = container.firstChild

    fireEvent.pointerMove(window, { clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 })

    expect(overlay.style.getPropertyValue('--pxn')).toBe(String(0.5))
    expect(overlay.style.getPropertyValue('--pyn')).toBe(String(0.5))
    expect(overlay.style.getPropertyValue('--px')).toBe('50%')
    expect(overlay.style.getPropertyValue('--py')).toBe('50%')
  })
})
