"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { safeAwait } from "@/lib/utils/safeAwait";
import { toast } from "sonner";
import { useTranslation } from "@/lib/hooks";
import { IssueStatusBadge } from "./IssueStatusBadge";
import type { IssueStatus } from "./IssueStatusBadge";

interface IssueDevSectionProps {
  issueId: Id<"issues">;
  currentStatus: IssueStatus;
}

export function IssueDevSection({
  issueId,
  currentStatus,
}: IssueDevSectionProps) {
  const { issues: t } = useTranslation();
  const [isUpdating, setIsUpdating] = useState(false);
  const updateIssue = useMutation(api.issues.mutations.update);

  // Fetch issue to get creator info
  const issue = useQuery(api.issues.queries.getById, { id: issueId });

  const handleStatusChange = async (newStatus: IssueStatus) => {
    if (newStatus === currentStatus || isUpdating) return;

    setIsUpdating(true);

    const [, error] = await safeAwait(
      updateIssue({
        id: issueId,
        status: newStatus,
      }),
    );

    setIsUpdating(false);

    if (error) {
      console.error("Failed to update status:", error);
      toast.error("Failed to update status");
      return;
    }

    toast.success("Status updated");
  };

  const statuses: IssueStatus[] = [
    "todo",
    "in_progress",
    "needs_checking",
    "done",
  ];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium mb-3">{t("statusManagement")}</h3>
        <div className="flex flex-wrap gap-2">
          {statuses.map((status) => {
            const isActive = status === currentStatus;

            return (
              <button
                key={status}
                onClick={() => handleStatusChange(status)}
                disabled={isUpdating}
                className="transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                <IssueStatusBadge
                  status={status}
                  variant={isActive ? undefined : "outline"}
                />
              </button>
            );
          })}
        </div>
      </div>

      {issue?.creatorName && (
        <div>
          <h3 className="text-sm font-medium mb-2">{t("createdBy")}</h3>
          <p className="text-sm text-muted-foreground">{issue.creatorName}</p>
        </div>
      )}
    </div>
  );
}
