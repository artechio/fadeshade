// Noir motion helpers: numbers that count up, the press ripple and the entrance order.
import * as React from "react"

function prefersLessMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
  } catch {
    return false
  }
}

// Counts from the last shown value (0 at first) to the new one, slowing down at the end.
export function useCountUp(target: number, duration = 900) {
  const still = prefersLessMotion() || !Number.isFinite(target)
  const [value, setValue] = React.useState(0)
  const from = React.useRef(0)

  React.useEffect(() => {
    if (still) return
    const start = performance.now()
    const begin = from.current
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 4)
      const next = Math.round(begin + (target - begin) * eased)
      setValue(next)
      from.current = next
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration, still])

  return still ? target : value
}

// A ripple from where the button was pressed. Returns the handler and the ripples to render.
export function useRipple() {
  const [ripples, setRipples] = React.useState<
    { id: number; x: number; y: number; size: number }[]
  >([])
  const onPointerDown = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (prefersLessMotion()) return
    const box = event.currentTarget.getBoundingClientRect()
    const size = Math.hypot(box.width, box.height) * 2
    const ripple = {
      id: Date.now() + Math.random(),
      x: event.clientX - box.left,
      y: event.clientY - box.top,
      size,
    }
    setRipples((list) => [...list, ripple])
    window.setTimeout(() => setRipples((list) => list.filter((item) => item.id !== ripple.id)), 700)
  }, [])
  const layer = (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className="noir-ripple"
          style={{ left: ripple.x, top: ripple.y, width: ripple.size, height: ripple.size }}
        />
      ))}
    </span>
  )
  return { onPointerDown, layer }
}

// Gives each section its place in the entrance, one after another.
export function rise(index: number): React.CSSProperties {
  return { ["--i" as string]: index }
}
