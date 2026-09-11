import { useRef, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import Tooltip from './Tooltip'

const KNOB_PAD = 2 // px of track padding around the knob (matches CSS)
const DRAG_THRESHOLD = 4 // px of movement before a press counts as a drag

// Sliding dark/light switch. A click toggles the theme; you can also grab
// anywhere on the pill and drag the knob across the midpoint to flip it.
// The knob's resting position is owned by CSS (inset-inline-start with a
// spring transition, mirrored in RTL); while the pointer drags, an inline
// style temporarily overrides it, and on release CSS springs the knob to the
// resting position of the (possibly new) theme. Keeps the .theme-toggle-btn
// class so the Shift+T shortcut and disc view-transition origin keep working.
export default function ThemeSwitch({ title, ariaLabel = 'Toggle theme' }) {
  const { theme, toggle } = useTheme()
  const btnRef = useRef(null)
  const dragRef = useRef(null) // live drag state (see startDrag)
  const suppressClickRef = useRef(false)
  const [dragDark, setDragDark] = useState(null) // icon preview while dragging
  const dragDarkRef = useRef(null)

  // The knob's inset-inline-start resolves against the switch's nearest
  // [dir] ancestor — the login pill is always dir="ltr" even on an RTL page,
  // so the drag math must match that context, not the document root.
  const isRTL = () => {
    const dirEl = btnRef.current?.closest('[dir]') ?? document.documentElement
    return dirEl.getAttribute('dir') === 'rtl'
  }

  function startDrag(e) {
    if (e.button !== 0) return
    const btn = btnRef.current
    const knob = btn?.querySelector('.theme-switch-knob')
    if (!btn || !knob) return
    e.preventDefault()
    try {
      btn.setPointerCapture?.(e.pointerId)
    } catch {
      /* pointer capture unavailable (e.g. jsdom) — move events still work */
    }
    // A fresh press always re-enables click toggling and clears any preview.
    suppressClickRef.current = false
    dragDarkRef.current = null
    setDragDark(null)

    const track = btn.getBoundingClientRect()
    const knobRect = knob.getBoundingClientRect()
    const startInlineStart = isRTL()
      ? track.right - knobRect.right
      : knobRect.left - track.left

    // While the pointer owns the knob, the position follows 1:1 (no spring),
    // but the background keeps a short transition so the live dark/light
    // knob-color preview crossfades instead of snapping.
    knob.style.transition = 'background-color 0.25s ease'
    knob.style.insetInlineStart = `${startInlineStart}px`

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startInlineStart,
      lastInlineStart: startInlineStart,
      moved: false,
    }
  }

  function moveDrag(e) {
    const drag = dragRef.current
    const btn = btnRef.current
    const knob = btn?.querySelector('.theme-switch-knob')
    if (!drag || !knob || e.pointerId !== drag.pointerId) return

    const track = btn.getBoundingClientRect()
    const max = Math.max(KNOB_PAD, track.width - knob.offsetWidth - KNOB_PAD)
    const dx = e.clientX - drag.startX
    // Logical inline-start: grows with a rightward drag in LTR, shrinks in
    // RTL where inline-start is measured from the physical right edge.
    const inlineStart = drag.startInlineStart + (isRTL() ? -dx : dx)
    const clamped = Math.min(Math.max(inlineStart, KNOB_PAD), max)
    knob.style.insetInlineStart = `${clamped}px`
    drag.lastInlineStart = clamped
    if (Math.abs(dx) > DRAG_THRESHOLD) drag.moved = true

    // Live preview: swap the sun/moon icon as the knob crosses the midpoint.
    const mid = (track.width - knob.offsetWidth) / 2
    const targetDark = clamped > mid
    if (dragDarkRef.current !== targetDark) {
      dragDarkRef.current = targetDark
      setDragDark(targetDark)
    }
  }

  function endDrag(e) {
    const drag = dragRef.current
    const btn = btnRef.current
    const knob = btn?.querySelector('.theme-switch-knob')
    if (!drag || !knob || e.pointerId !== drag.pointerId) return
    dragRef.current = null

    // Hand the knob back to CSS — it springs to the resting position of the
    // (possibly new) theme. The icon preview ends too; the real theme's
    // crossfade takes over.
    knob.style.transition = ''
    knob.style.insetInlineStart = ''
    dragDarkRef.current = null
    setDragDark(null)

    if (!drag.moved) return // a plain press — the click handler toggles

    // A real drag: suppress the click that follows so we don't double-toggle,
    // then commit if the knob crossed the midpoint toward the other theme.
    // inset-inline-start is logical, so in BOTH LTR and RTL the dark side is
    // the larger value (the knob rests at the inline-end in dark mode).
    suppressClickRef.current = true
    const track = btn.getBoundingClientRect()
    const mid = (track.width - knob.offsetWidth) / 2
    if ((drag.lastInlineStart > mid) !== (theme === 'dark')) toggle(btn)
    // Self-heal: if the trailing click never fires (e.g. pointer released
    // outside the window), don't swallow the next keyboard activation. The
    // click fires synchronously after pointerup, so this clears it in time.
    window.setTimeout(() => {
      suppressClickRef.current = false
    }, 0)
  }

  function onClick(e) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    toggle(e.currentTarget)
  }

  const previewClass = dragDark === null ? '' : dragDark ? 'theme-preview-dark' : 'theme-preview-light'

  return (
    <Tooltip content={title || undefined}>
      <button
        ref={btnRef}
        onClick={onClick}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        className={`theme-toggle-btn ${previewClass}`.trim()}
        role="switch"
        aria-checked={theme === 'dark'}
        aria-label={ariaLabel}
      >
        <span className="theme-switch-knob">
          {/* Icon box is sized in CSS to fill the knob exactly (100%) — the
              lucide glyph's internal stroke padding is what provides the
              breathing room, so no visible unfilled place remains. */}
          <Sun className="theme-switch-icon theme-switch-sun" />
          <Moon className="theme-switch-icon theme-switch-moon" />
        </span>
      </button>
    </Tooltip>
  )
}
