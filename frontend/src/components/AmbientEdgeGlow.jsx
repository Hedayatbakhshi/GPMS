import { useEffect, useRef } from 'react'

// Map edge names to the CSS classes that draw each bloom (see .edge-glow-*
// in index.css — the gradients/opacity math read --px/--pxn/--py/--pyn).
const EDGE_CLASSES = {
  left: 'edge-glow-left',
  right: 'edge-glow-right',
  top: 'edge-glow-top',
  bottom: 'edge-glow-bottom',
}

/**
 * Edge-reactive background glow: as the pointer approaches a screen edge,
 * that edge blooms with a brand-tinted glow whose center rides the cursor
 * along the edge. Works on any page by rendering a full-size overlay and
 * tracking the pointer with CSS vars (no React re-renders).
 *
 * - `edges`: which edges to enable (default: all four).
 * - `fixed`: viewport-pinned overlay (for scrolling pages like the
 *   dashboard). Off = `absolute` inside a positioned, non-scrolling
 *   container (the login page).
 */
export default function AmbientEdgeGlow({ fixed = false, edges = ['left', 'right', 'top', 'bottom'] }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    function onMove(e) {
      const px = e.clientX / window.innerWidth
      const py = e.clientY / window.innerHeight
      el.style.setProperty('--px', `${px * 100}%`) // gradient anchor (percent)
      el.style.setProperty('--py', `${py * 100}%`)
      el.style.setProperty('--pxn', px) // opacity math (unitless 0..1)
      el.style.setProperty('--pyn', py)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{ '--px': '50%', '--py': '50%', '--pxn': 0.5, '--pyn': 0.5 }}
      className={`pointer-events-none overflow-hidden ${fixed ? 'fixed inset-0 -z-10' : 'absolute inset-0'}`}
    >
      {edges.map((edge) => (
        <div key={edge} className={EDGE_CLASSES[edge]} />
      )).filter(Boolean)}
    </div>
  )
}
