import * as React from "react"

import { cn } from "@/lib/utils"

function Card({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm" }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        "group/card flex flex-col rounded-none",
        "bg-[var(--bg-1)] text-[var(--fg-1)]",
        "border-2 border-[color:var(--border-2)]",
        "shadow-hard-2",
        className,
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "flex flex-col gap-[6px] pt-4 px-[18px] pb-3",
        "has-data-[slot=card-action]:grid has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-action]:items-start",
        "group-data-[size=sm]/card:pt-3 group-data-[size=sm]/card:px-3 group-data-[size=sm]/card:pb-2 group-data-[size=sm]/card:gap-1",
        className,
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-display text-[26px] leading-[1.05] text-[var(--fg-1)] m-0",
        className,
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn(
        "font-mono text-[12px] leading-[1.45] text-[var(--fg-2)]",
        className,
      )}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className,
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        "font-mono px-[18px] pb-4",
        "group-data-[size=sm]/card:px-3 group-data-[size=sm]/card:pb-3",
        className,
      )}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center justify-end gap-3",
        "pt-3 px-[18px] pb-[14px]",
        "border-t-2 border-[color:var(--border-2)]",
        "group-data-[size=sm]/card:pt-2 group-data-[size=sm]/card:px-3 group-data-[size=sm]/card:pb-3",
        className,
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
