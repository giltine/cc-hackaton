"use client";

import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/lib/components/shadcn/button";
import { useTranslation } from "@/lib/hooks";
import { IssueFormDialog } from "./IssueFormDialog";

interface IssueCreateDialogProps {
  projectSlug: string;
}

export function IssueCreateDialog({ projectSlug }: IssueCreateDialogProps) {
  const { issues: t } = useTranslation();

  return (
    <IssueFormDialog
      projectSlug={projectSlug}
      trigger={
        <Button>
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} size={16} />
          <span className="hidden @md/main:block">{t("newIssue")}</span>
        </Button>
      }
    />
  );
}
