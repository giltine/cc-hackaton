import { Badge } from "@/lib/components/shadcn/badge";
import { useTranslation } from "@/lib/hooks/useTranslation";

export type IssueStatus = "todo" | "in_progress" | "needs_checking" | "done";

export interface IssueStatusBadgeProps {
  status: IssueStatus;
  className?: string;
  variant?: "default" | "secondary" | "outline" | "warning" | "success";
}

export function IssueStatusBadge({
  status,
  className,
  variant,
}: IssueStatusBadgeProps) {
  const { issues: t } = useTranslation();
  const getStatusLabel = (status: IssueStatus) => {
    switch (status) {
      case "todo":
        return t("toDo");
      case "in_progress":
        return t("inProgress");
      case "needs_checking":
        return t("needsChecking");
      case "done":
        return t("done");
    }
  };

  const getStatusVariant = (
    status: IssueStatus,
  ): "blue" | "default" | "outline" | "warning" | "success" => {
    switch (status) {
      case "todo":
        return "default";
      case "in_progress":
        return "blue";
      case "needs_checking":
        return "warning";
      case "done":
        return "success";
    }
  };

  return (
    <Badge variant={variant ?? getStatusVariant(status)} className={className}>
      {getStatusLabel(status)}
    </Badge>
  );
}
