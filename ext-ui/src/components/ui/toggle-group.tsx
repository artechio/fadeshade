"use client"

import * as React from "react"
import { type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui"

import { toggleVariants } from "@/components/ui/toggle"

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    orientation?: "horizontal" | "vertical"
  }
>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
})

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    orientation?: "horizontal" | "vertical"
  }) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const indicator = useSlidingIndicator(rootRef)

  return (
    <ToggleGroupPrimitive.Root
      ref={rootRef}
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group relative isolate flex w-fit flex-row items-center gap-[--spacing(var(--gap))] rounded-md data-[size=sm]:rounded-[min(var(--radius-md),8px)] data-vertical:flex-col data-vertical:items-stretch",
        className,
      )}
      {...props}
    >
      {/* Noir: one pill slides (and springs) to the selected item. */}
      <span
        aria-hidden
        data-slot="toggle-group-indicator"
        className="pointer-events-none absolute top-0 left-0 -z-10 rounded-full bg-primary shadow-[0_6px_18px_-8px_color-mix(in_srgb,var(--primary)_70%,transparent)]"
        style={indicator}
      />
      <ToggleGroupContext.Provider value={{ variant, size, spacing, orientation }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-2 focus:z-10 focus-visible:z-10 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-1.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-1.5 group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-md group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-md group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-md group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-md group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t",
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        "data-[state=on]:bg-transparent data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-transparent",
        className,
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
}

// Measures the selected item and returns the style that puts the pill under it. The first
// placement doesn't animate, so the pill doesn't fly in from the corner when a page opens.
function useSlidingIndicator(rootRef: React.RefObject<HTMLDivElement | null>) {
  const [style, setStyle] = React.useState<React.CSSProperties>({ opacity: 0 })
  const placed = React.useRef(false)

  React.useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = () => {
      const active = root.querySelector<HTMLElement>(
        ':scope > [data-slot="toggle-group-item"][data-state="on"]',
      )
      if (!active) {
        setStyle((previous) => ({ ...previous, opacity: 0 }))
        return
      }
      const animate = placed.current
      placed.current = true
      setStyle({
        opacity: 1,
        width: active.offsetWidth,
        height: active.offsetHeight,
        transform: `translate(${active.offsetLeft}px, ${active.offsetTop}px)`,
        transition: animate
          ? "transform 560ms var(--spring-bouncy), width 560ms var(--spring-bouncy), height 560ms var(--spring-bouncy), opacity 200ms"
          : "none",
      })
    }
    measure()
    const mutations = new MutationObserver(measure)
    mutations.observe(root, { subtree: true, attributes: true, attributeFilter: ["data-state"] })
    const resize = new ResizeObserver(measure)
    resize.observe(root)
    return () => {
      mutations.disconnect()
      resize.disconnect()
    }
  }, [rootRef])

  return style
}

export { ToggleGroup, ToggleGroupItem }
