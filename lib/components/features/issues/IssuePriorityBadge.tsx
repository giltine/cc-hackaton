import { Badge } from "@/lib/components/shadcn/badge";
import { cn } from "@/lib/utils";
import { FireIcon, MinusSignIcon, ArrowDown01Icon, Alert01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

export type IssuePriority = "low" | "medium" | "high" | "critical";

export interface IssuePriorityBadgeProps {
  priority: IssuePriority;
  className?: string;
}

export function IssuePriorityBadge({
  priority,
  className,
}: IssuePriorityBadgeProps) {
  const getPriorityStyles = (priority: IssuePriority) => {
    switch (priority) {
      case "critical":
        return "border-destructive border-2";
      case "high":
        return "border-destructive border";
      case "medium":
        return "border-yellow-500";
      case "low":
        return "border-blue-500";
    }
  };

  const getPriorityLabel = (priority: IssuePriority) => {
    switch (priority) {
      case "critical":
        return <HugeiconsIcon icon={Alert01Icon} strokeWidth={2} size={28} className="text-destructive" />;
      case "high":
        return <HugeiconsIcon icon={FireIcon} strokeWidth={2} size={28} className="text-destructive" />;
      case "medium":
        return <HugeiconsIcon icon={MinusSignIcon} strokeWidth={2} size={28} className="text-yellow-500" />;
      case "low":
        return <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} size={28} className="text-blue-500" />;
    }
  };

  return (
    <Badge
      className={cn(
        "bg-popover min-w-10 min-h-10 flex items-center justify-center px-0",
        getPriorityStyles(priority),
        className,
      )}
    >
      {getPriorityLabel(priority)}
    </Badge>
  );
}
