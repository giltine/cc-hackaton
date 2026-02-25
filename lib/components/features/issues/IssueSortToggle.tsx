"use client";

import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/lib/components/shadcn/button";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { ArrowUpDownIcon, ZapIcon, Clock01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

type SortBy = "priority" | "recent";

export function IssueSortToggle() {
  const { issues: t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const sortBy = (searchParams.get("sortBy") || "priority") as SortBy;

  const toggleSort = () => {
    const params = new URLSearchParams(searchParams);
    const newSort = sortBy === "priority" ? "recent" : "priority";
    params.set("sortBy", newSort);
    router.replace(`${pathname}?${params.toString()}`);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleSort}
      className="gap-2 relative  group"
    >
      <HugeiconsIcon icon={ArrowUpDownIcon} strokeWidth={2} size={16} />
      <span className="hidden @md/main:block">
        {sortBy === "priority" ? t("prioritySort") : t("newest")}
      </span>
      <span className="absolute left-6 top-0 block @md/main:hidden">
        {sortBy === "priority" ? (
          <HugeiconsIcon icon={ZapIcon} strokeWidth={2} size={16} className="text-yellow-500 group-hover:text-foreground transition-all" />
        ) : (
          <HugeiconsIcon icon={Clock01Icon} strokeWidth={2} size={16} className="text-yellow-500 group-hover:text-foreground transition-all" />
        )}
      </span>
    </Button>
  );
}
