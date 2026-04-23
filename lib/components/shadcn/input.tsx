import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "w-full min-w-0 bg-clip-padding font-mono text-[13px] leading-[1.3]",
        "[font-variant-numeric:slashed-zero_tabular-nums]",
        "px-[10px] py-[9px]",
        "rounded-[var(--r-1)] border-[1.5px] border-[var(--border-2)]",
        "bg-white text-[var(--fg-1)]",
        "placeholder:text-[var(--fg-muted)] placeholder:not-italic",
        // Keep ink border on focus; stack a 2px blood outline on top per design system spec.
        "outline-none focus-visible:outline-2 focus-visible:outline-[var(--brand-blood)] focus-visible:[outline-offset:1px]",
        "aria-invalid:border-[var(--brand-blood)] aria-invalid:focus-visible:outline-[var(--brand-blood)]",
        "disabled:cursor-not-allowed disabled:opacity-60 disabled:bg-[var(--bg-2)]",
        "file:inline-flex file:border-0 file:bg-transparent file:text-[13px] file:font-medium file:text-[var(--fg-1)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
