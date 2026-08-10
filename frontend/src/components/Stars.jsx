import { useMemo } from 'react'

const STAR_COUNT = 45

// Fixed, pointer-events-none starfield that fades in when the `.dark` class
// is on <html> (CSS handles the visibility — see .stars-container in index.css).
// Positions/sizes are randomized once per mount.
export default function Stars() {
  const stars = useMemo(
    () =>
      Array.from({ length: STAR_COUNT }, () => ({
        top: Math.random() * 100,
        left: Math.random() * 100,
        size: Math.random() * 3 + 1,
        delay: Math.random() * 3,
        duration: Math.random() * 2 + 2,
      })),
    [],
  )

  return (
    <div className="stars-container" aria-hidden="true">
      {stars.map((s, i) => (
        <span
          key={i}
          className="star"
          style={{
            top: `${s.top}%`,
            left: `${s.left}%`,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
          }}
        />
      ))}
    </div>
  )
}
