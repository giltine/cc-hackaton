"use client";

import { Badge } from "@/lib/components/shadcn/badge";

interface IssueSourceBadgeProps {
  source: "cc" | "external";
  sourceSystem?: string;
  deletedAtSource?: boolean;
}

export function IssueSourceBadge({
  source,
  sourceSystem,
  deletedAtSource,
}: IssueSourceBadgeProps) {
  if (source === "cc") return null;

  const label =
    sourceSystem === "ardi-crm" ? "ARDI CRM" : (sourceSystem ?? "External");

  return (
    <div className="flex items-center gap-1">
      <Badge variant="outline" className="text-xs">
        {label}
      </Badge>
      {deletedAtSource && (
        <Badge variant="destructive" className="text-xs">
          Deleted at source
        </Badge>
      )}
    </div>
  );
}
