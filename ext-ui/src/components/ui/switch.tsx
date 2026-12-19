import * as React from "react"
import { cn } from "cn"
import { Switch as SwitchPrimitive } from "radix-ui"

function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "group/switch peer relative inline-flex shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-[background-color,box-shadow] duration-300 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 data-[size=default]:h-6 data-[size=default]:w-10 data-[size=sm]:h-5 data-[size=sm]:w-8 data-checked:bg-primary data-checked:shadow-[0_0_14px_-2px_color-mix(in_srgb,var(--primary)_55%,transparent)] data-unchecked:bg-input data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-full bg-background shadow-sm ring-0",
          "transition-[translate,width,background-color] duration-500 ease-(--ease-spring)",
          "data-[size=default]:h-[18px] data-[size=default]:w-[18px] data-[size=sm]:size-3.5",
          // While pressed the thumb stretches toward where it's going.
          "data-[size=default]:group-active/switch:w-[22px]",
          "data-[state=unchecked]:translate-x-[3px] data-[size=default]:data-[state=checked]:translate-x-[17px] data-[size=default]:data-[state=checked]:group-active/switch:translate-x-[13px]",
          "data-[size=sm]:data-[state=checked]:translate-x-[13px]",
          "dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-muted-foreground",
        )}
        data-size={size}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
