// Noir building blocks: the wavy shape, tinted icon badges, numbers that count up and the
// press ripple. All motion stops for people who ask the system for less of it.
import * as React from "react"
import { HugeiconsIcon, type HugeiconsIconProps } from "@hugeicons/react"
import { cn } from "cn"

// A circle with soft waves round its edge: r(θ) = R · (1 + amplitude · cos(waves · θ)).
function wavyPath(waves: number, amplitude: number, size = 100) {
  const center = size / 2
  const radius = center / (1 + amplitude)
  const steps = waves * 16
  let path = ""
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2
    const r = radius * (1 + amplitude * Math.cos(waves * angle))
    const x = center + r * Math.sin(angle)
    const y = center - r * Math.cos(angle)
    path += `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`
  }
  return `${path}Z`
}

const PATHS = new Map<string, string>()
function cachedPath(waves: number, amplitude: number) {
  const key = `${waves}:${amplitude}`
  if (!PATHS.has(key)) PATHS.set(key, wavyPath(waves, amplitude))
  return PATHS.get(key)!
}

export function WavyShape({
  waves = 12,
  amplitude = 0.075,
  className,
  children,
  spinning = false,
  fill = "currentColor",
}: {
  waves?: number
  amplitude?: number
  className?: string
  children?: React.ReactNode
  spinning?: boolean
  fill?: string
}) {
  return (
    <div className={cn("relative grid place-items-center", className)}>
      <svg
        viewBox="0 0 100 100"
        aria-hidden
        className={cn(
          "absolute inset-0 size-full transition-[fill,transform] duration-700 ease-(--ease-spring)",
          spinning && "noir-spin-slow",
        )}
      >
        <path d={cachedPath(waves, amplitude)} fill={fill} />
      </svg>
      <div className="relative">{children}</div>
    </div>
  )
}

const TINTS = {
  lime: "var(--primary)",
  violet: "var(--tint-violet)",
  rose: "var(--tint-rose)",
  amber: "var(--tint-amber)",
  mint: "var(--tint-mint)",
  ice: "var(--tint-ice)",
} as const

export type Tint = keyof typeof TINTS

// A small wavy badge in one of the Noir tints, with a dark icon on it.
export function IconBadge({
  icon,
  tint,
  className,
  muted = false,
}: {
  icon: HugeiconsIconProps["icon"]
  tint: Tint
  className?: string
  muted?: boolean
}) {
  return (
    <WavyShape
      waves={8}
      amplitude={0.08}
      fill={muted ? "var(--raised-3)" : TINTS[tint]}
      className={cn("size-9 shrink-0 text-[#0a0a0a]", muted && "text-muted-foreground", className)}
    >
      <HugeiconsIcon icon={icon} strokeWidth={2} className="size-[18px]" />
    </WavyShape>
  )
}
