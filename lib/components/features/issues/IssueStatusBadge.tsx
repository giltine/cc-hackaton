import { Badge } from "@/lib/components/shadcn/badge";
import { useTranslation } from "@/lib/hooks/useTranslation";

export type IssueStatus = "open" | "in_progress" | "resolved" | "closed";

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
      case "open":
        return t("open");
      case "in_progress":
        return t("in_progress");
      case "resolved":
        return t("resolved");
      case "closed":
        return t("closed");
    }
  };

  const getStatusVariant = (
    status: IssueStatus,
  ): "blue" | "default" | "outline" | "warning" | "success" => {
    switch (status) {
      case "open":
        return "default";
      case "in_progress":
        return "blue";
      case "resolved":
        return "warning";
      case "closed":
        return "success";
    }
  };

  return (
    <Badge variant={variant ?? getStatusVariant(status)} className={className}>
      {getStatusLabel(status)}
    </Badge>
  );
}
