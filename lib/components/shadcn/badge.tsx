import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils/index";

// Filled ink pill — neutral active states. Flips to bone in dark mode.
const inkFill =
  "bg-[var(--brand-ink)] text-[var(--brand-paper)] dark:bg-[var(--brand-bone)] dark:text-[var(--brand-void)]";

const badgeVariants = cva(
  [
    "font-mono text-[11px] font-semibold uppercase leading-none tracking-[0.1em]",
    "inline-flex items-center gap-[6px] whitespace-nowrap shrink-0 w-fit",
    "px-[10px] py-[4px] rounded-[999px] border border-transparent",
    "[&>svg]:size-3 [&>svg]:pointer-events-none",
    "transition-colors",
    "focus-visible:outline-2 focus-visible:outline-[hsl(var(--ring))] focus-visible:outline-offset-2",
    "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  ],
  {
    variants: {
      variant: {
        default: inkFill,
        secondary: "bg-[var(--bg-3)] text-[var(--fg-1)]",
        destructive: "bg-[var(--brand-blood)] text-white",
        success: "bg-[#2F7A3A] text-white",
        warning: "bg-[#C47A0A] text-white",
        // 3px vertical padding compensates for the 1.5px border's height contribution
        outline:
          "bg-transparent text-[var(--fg-2)] border-[1.5px] border-[var(--border-2)] pt-[3px] pb-[3px]",
        // cc-specific variants preserved; mapped to closest design-system match
        active: inkFill,
        blue: inkFill,
        ghost: "bg-transparent text-[var(--fg-2)]",
        link: "bg-transparent text-[var(--accent-blood)] underline underline-offset-[2px]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants };
