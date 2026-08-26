import { useEffect, useRef } from 'react'

const DEFAULTS = {
  edgeSize: 80,
  maxSpeed: 16,
  easing: 0.2,
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/**
 * True when the pointer is over an element (or ancestor) that scrolls on its
 * own — table bodies, the sidebar nav, popovers. The window-level edge scroll
 * must not hijack those: the sidebar already has its own edge scroll, and
 * hovering a table's inner scrollbar should move that scrollbar, not the page.
 */
function overScrollable(target) {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowY)) return true
    el = el.parentElement
  }
  return false
}

/**
 * Page-level edge auto-scroll, mirroring the sidebar's "magnetic" hover
 * scroll: when the cursor gets within `edgeSize` px of the top or bottom of
 * the viewport the whole page scrolls toward that edge, easing to the
 * cursor's distance (fast near the edge, gliding to a stop as it moves
 * away). Attached once to the window from the layout, so it works on every
 * app page; skipped under `prefers-reduced-motion`.
 */
export function usePageEdgeScroll(options = {}) {
  const { edgeSize, maxSpeed, easing } = { ...DEFAULTS, ...options }
  const pointerYRef = useRef(null)
  const velocityRef = useRef(0)
  const frameRef = useRef(null)

  // index.css sets `scroll-behavior: smooth` on <html>, which would animate
  // every scrollTop write and fight the per-frame updates here. Force instant
  // scrolling only while the edge-scroll is driving the page, then hand the
  // (smooth) behavior back when it stops.
  const restoreSmooth = () => {
    document.documentElement.style.scrollBehavior = ''
  }

  const end = () => {
    velocityRef.current = 0
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    restoreSmooth()
  }

  const stop = () => {
    pointerYRef.current = null
    end()
  }

  const animate = () => {
    const pointerY = pointerYRef.current
    const scroller = document.scrollingElement
    if (!scroller || pointerY === null) {
      frameRef.current = null
      velocityRef.current = 0
      restoreSmooth()
      return
    }

    document.documentElement.style.scrollBehavior = 'auto'

    const viewportHeight = window.innerHeight
    const distanceFromTop = pointerY
    const distanceFromBottom = viewportHeight - pointerY
    let targetVelocity = 0

    if (distanceFromTop < edgeSize) {
      targetVelocity = -maxSpeed * (1 - clamp(distanceFromTop / edgeSize, 0, 1))
    } else if (distanceFromBottom < edgeSize) {
      targetVelocity = maxSpeed * (1 - clamp(distanceFromBottom / edgeSize, 0, 1))
    }

    velocityRef.current += (targetVelocity - velocityRef.current) * easing
    const previousTop = scroller.scrollTop
    scroller.scrollTop += velocityRef.current
    const reachedBoundary = scroller.scrollTop === previousTop && targetVelocity !== 0

    if (reachedBoundary || (targetVelocity === 0 && Math.abs(velocityRef.current) < 0.05)) {
      frameRef.current = null
      velocityRef.current = 0
      restoreSmooth()
      return
    }

    frameRef.current = requestAnimationFrame(animate)
  }

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    function onMouseMove(event) {
      if (overScrollable(event.target)) {
        stop()
        return
      }
      pointerYRef.current = event.clientY
      if (frameRef.current === null) frameRef.current = requestAnimationFrame(animate)
    }

    // The cursor left the window — freeze the scroll instead of letting the
    // last edge position keep pushing the page.
    function onMouseOut(event) {
      if (event.relatedTarget === null) stop()
    }

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    document.addEventListener('mouseout', onMouseOut, { passive: true })
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseout', onMouseOut)
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edgeSize, maxSpeed, easing])

  return null
}
