import { useEffect, useRef } from 'react'

const DEFAULTS = {
  edgeSize: 72,
  maxSpeed: 11,
  easing: 0.14,
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

// Returns props for a scroll viewport whose mouse position controls its edge
// scroll speed. The scroll container itself never moves; only scrollTop does.
export function useEdgeAutoScroll(options = {}) {
  const { edgeSize, maxSpeed, easing } = { ...DEFAULTS, ...options }
  const containerRef = useRef(null)
  const pointerYRef = useRef(null)
  const velocityRef = useRef(0)
  const frameRef = useRef(null)

  const stop = () => {
    pointerYRef.current = null
    velocityRef.current = 0
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }

  const animate = () => {
    const container = containerRef.current
    const pointerY = pointerYRef.current
    if (!container || pointerY === null) {
      frameRef.current = null
      velocityRef.current = 0
      return
    }

    const rect = container.getBoundingClientRect()
    const distanceFromTop = pointerY - rect.top
    const distanceFromBottom = rect.bottom - pointerY
    let targetVelocity = 0

    if (distanceFromTop < edgeSize) {
      targetVelocity = -maxSpeed * (1 - clamp(distanceFromTop / edgeSize, 0, 1))
    } else if (distanceFromBottom < edgeSize) {
      targetVelocity = maxSpeed * (1 - clamp(distanceFromBottom / edgeSize, 0, 1))
    }

    velocityRef.current += (targetVelocity - velocityRef.current) * easing
    const previousTop = container.scrollTop
    container.scrollTop += velocityRef.current
    const reachedBoundary = container.scrollTop === previousTop && targetVelocity !== 0

    if (reachedBoundary || (targetVelocity === 0 && Math.abs(velocityRef.current) < 0.05)) {
      frameRef.current = null
      velocityRef.current = 0
      return
    }

    frameRef.current = requestAnimationFrame(animate)
  }

  const onMouseMove = (event) => {
    const container = containerRef.current
    if (!container) return
    pointerYRef.current = event.clientY
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(animate)
  }

  useEffect(() => () => stop(), [])

  return {
    ref: containerRef,
    onMouseMove,
    onMouseLeave: stop,
  }
}
