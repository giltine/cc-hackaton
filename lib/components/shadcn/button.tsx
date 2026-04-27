"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils/index";

// Stamped-paper press interaction: element translates halfway into its shadow
// on hover and fully collapses onto it on active. `--btn-shadow-color` is set
// per variant so hover/active states re-use the variant's color automatically.
//
// NOTE: the color-specific class names must appear as source-code literals —
// Tailwind v4's content scanner cannot detect class names constructed via
// template literals, so `[--btn-shadow-rest:4px_4px_0_var(--brand-ink)]` etc.
// must be written directly.
//
// IMPORTANT: `--btn-shadow-rest` is owned by the `variant` axis only. Do NOT
// reassign it from the `size` axis — variant and size classes have identical
// specificity, so two utilities setting the same custom property would leave
// the rendered shadow dependent on CSS source order in the compiled stylesheet.
// Size modifiers should only control translate amounts, padding, and font size.
const pressable = (color: "ink" | "blood") => [
  color === "ink"
    ? "[--btn-shadow-color:var(--brand-ink)]"
    : "[--btn-shadow-color:var(--brand-blood)]",
  color === "ink"
    ? "[--btn-shadow-rest:4px_4px_0_var(--brand-ink)]"
    : "[--btn-shadow-rest:4px_4px_0_var(--brand-blood)]",
  "shadow-[var(--btn-shadow-rest)]",
  "hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0_var(--btn-shadow-color)]",
  "active:translate-x-[4px] active:translate-y-[4px] active:shadow-none",
];

const buttonVariants = cva(
  [
    "font-head text-[22px] tracking-[0.06em] uppercase leading-none",
    "inline-flex items-center justify-center gap-[10px] whitespace-nowrap select-none shrink-0",
    "bg-transparent bg-clip-padding rounded-none",
    "[image-rendering:pixelated]",
    "transition-[transform,box-shadow] duration-[80ms] ease-linear cursor-pointer",
    "outline-none focus-visible:outline-2 focus-visible:outline-[hsl(var(--ring))] focus-visible:outline-offset-2",
    "disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[var(--btn-shadow-rest)]",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[22px]",
    "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50",
  ],
  {
    variants: {
      variant: {
        default: ["text-ink border-2 border-ink", ...pressable("ink")],
        outline: ["text-ink border-2 border-ink", ...pressable("ink")],
        secondary: [
          "text-ink border-2 border-ink",
          "[--btn-shadow-color:var(--brand-ink)]",
          "[--btn-shadow-rest:2px_2px_0_var(--brand-ink)]",
          "shadow-[var(--btn-shadow-rest)]",
          "hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0_var(--btn-shadow-color)]",
          "active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        ],
        destructive: [
          "text-blood border-2 border-blood",
          ...pressable("blood"),
        ],
        ghost: [
          "text-ink border-0 shadow-none",
          "underline underline-offset-[4px]",
          "hover:text-blood",
          "[--btn-shadow-rest:none]",
        ],
        link: [
          "text-ink border-0 shadow-none bg-transparent",
          "underline underline-offset-[4px] tracking-normal normal-case",
          "hover:text-blood",
          "[--btn-shadow-rest:none]",
        ],
        "sidebar-item": [
          "text-ink border-0 shadow-none",
          "w-full h-full justify-start px-4 tracking-wider normal-case",
          "hover:bg-muted hover:text-foreground",
          "aria-expanded:bg-muted aria-expanded:text-foreground",
          "[--btn-shadow-rest:none]",
        ],
        success: [
          "text-ink border-2 border-ink bg-success",
          ...pressable("ink"),
        ],
        display: [
          "font-display text-ink border-2 border-ink bg-popover",
          ...pressable("ink"),
        ],
      },
      size: {
        default: "pt-[10px] px-[20px] pb-[6px] text-[22px]",
        sm: "pt-[8px] px-[16px] pb-[4px] text-[18px]",
        lg: "pt-[12px] px-[24px] pb-[8px] text-[26px]",
        icon: "size-[44px] p-0 justify-center [&_svg]:size-[22px]",
        xs: "pt-[4px] px-[8px] pb-[2px] text-[14px] gap-[6px] [&_svg:not([class*='size-'])]:size-[14px]",
        "icon-xs": "size-[24px] p-0 justify-center [&_svg]:size-[14px]",
        "icon-sm": "size-[32px] p-0 justify-center [&_svg]:size-[18px]",
        "icon-lg": "size-[52px] p-0 justify-center [&_svg]:size-[26px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
