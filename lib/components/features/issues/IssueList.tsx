"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { useSearchParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { Button } from "@/lib/components/shadcn/button";
import { useTranslation } from "@/lib/hooks/useTranslation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/lib/components/shadcn/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/lib/components/shadcn/table";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
  CardAction,
} from "@/lib/components/shadcn/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/lib/components/shadcn/tooltip";
import {
  MoreVerticalIcon,
  Calendar01Icon,
  Delete01Icon,
  PencilEdit01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { IssuePriorityBadge } from "./IssuePriorityBadge";
import { IssueStatusBadge } from "./IssueStatusBadge";
import { IssueFormDialog } from "./IssueFormDialog";
import type { Id } from "@/convex/_generated/dataModel";
import { formatInTimeZone } from "date-fns-tz";
import { lt, enUS } from "date-fns/locale";
import { timeZone } from "@/lib/utils";

type IssueStatus = "open" | "in_progress" | "resolved" | "closed";
type SortBy = "priority" | "recent";

export function IssueList() {
  const { issues: t, locale } = useTranslation();
  const searchParams = useSearchParams();
  const [editingIssueId, setEditingIssueId] = useState<Id<"issues"> | null>(
    null,
  );

  // Get filter from URL or default to "open"
  const statusFilter = searchParams.get("status") || "open";
  const currentStatus: IssueStatus | "all" = [
    "all",
    "open",
    "in_progress",
    "resolved",
    "closed",
  ].includes(statusFilter)
    ? (statusFilter as IssueStatus | "all")
    : "open";

  // Get sort from URL or default to "priority"
  const sortByParam = searchParams.get("sortBy") || "priority";
  const sortBy: SortBy = ["priority", "recent"].includes(sortByParam)
    ? (sortByParam as SortBy)
    : "priority";

  // Query issues
  const issues = useQuery(
    api.issues.queries.list,
    currentStatus === "all" ? { sortBy } : { status: currentStatus, sortBy },
  );

  // Delete mutation
  const deleteIssue = useMutation(api.issues.mutations.remove);

  // Handle delete
  const handleDelete = async (id: Id<"issues">) => {
    if (confirm(t("confirmDelete"))) {
      await deleteIssue({ id });
    }
  };

  // Handle edit
  const handleEdit = (id: Id<"issues">) => {
    setEditingIssueId(id);
  };

  // Loading state
  if (issues === undefined) {
    return (
      <div className="mt-14 border-t">
        <div className="mt-4 text-center text-muted-foreground">
          {t("loading")}
        </div>
      </div>
    );
  }

  const issuesList = issues;

  // Format date helper
  const formatDate = (timestamp: number) => {
    const dateLocale = locale === "lt" ? lt : enUS;
    return formatInTimeZone(new Date(timestamp), timeZone, "yyyy-MM-dd HH:mm", {
      locale: dateLocale,
    });
  };

  return (
    <div className="w-full space-y-4">
      {/* Edit Dialog */}
      {editingIssueId && (
        <IssueFormDialog
          issueId={editingIssueId}
          open={!!editingIssueId}
          onOpenChange={(open) => !open && setEditingIssueId(null)}
        />
      )}

      {/* No issues message */}
      {issuesList.length === 0 && (
        <div className="mt-14 border-t">
          <div className="mt-4 text-center text-muted-foreground">
            {t("noIssuesFound")}
          </div>
        </div>
      )}

      {/* Mobile Card View */}
      {issuesList.length > 0 && (
        <div className="grid grid-cols-1 gap-4 @4xl/main:hidden px-2 mt-14">
          {issuesList.map((issue) => (
            <Card key={issue._id} className="@container/card">
              <CardHeader>
                <CardTitle
                  className="text-lg leading-tight cursor-pointer"
                  onClick={() => handleEdit(issue._id)}
                >
                  {issue.title}
                </CardTitle>
                <CardAction>
                  <IssueStatusBadge status={issue.status} />
                </CardAction>
              </CardHeader>

              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-muted-foreground">
                    {t("priority")}:
                  </span>
                  <div className="flex items-center gap-2">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger>
                          <IssuePriorityBadge priority={issue.priority} />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>{t(issue.priority)}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-muted-foreground">
                  <HugeiconsIcon
                    icon={Calendar01Icon}
                    strokeWidth={2}
                    size={16}
                  />
                  <span>
                    {t("created")}: {formatDate(issue._creationTime)}
                  </span>
                </div>
              </CardContent>

              <CardFooter className="flex gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handleEdit(issue._id)}
                >
                  <HugeiconsIcon
                    icon={PencilEdit01Icon}
                    strokeWidth={2}
                    size={16}
                  />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handleDelete(issue._id)}
                  className="hover:bg-destructive hover:text-destructive-foreground"
                >
                  <HugeiconsIcon
                    icon={Delete01Icon}
                    strokeWidth={2}
                    size={16}
                  />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Desktop Table View */}
      {issuesList.length > 0 && (
        <div className="hidden @4xl/main:block">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-background">
                <TableHead>{t("title")}</TableHead>
                <TableHead>{t("priority")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <TableHead>{t("created")}</TableHead>
                <TableHead className="sr-only">{t("actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="border-b">
              {issuesList.map((issue) => (
                <TableRow key={issue._id}>
                  <TableCell
                    className="font-medium text-base cursor-pointer"
                    onClick={() => handleEdit(issue._id)}
                  >
                    {issue.title}
                  </TableCell>

                  <TableCell>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger>
                          <IssuePriorityBadge priority={issue.priority} />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>{t(issue.priority)}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </TableCell>

                  <TableCell>
                    <IssueStatusBadge status={issue.status} />
                  </TableCell>

                  <TableCell className="text-sm text-muted-foreground">
                    {formatDate(issue._creationTime)}
                  </TableCell>

                  <TableCell className="w-10">
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<div></div>}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={t("openMenu")}
                        >
                          <HugeiconsIcon
                            icon={MoreVerticalIcon}
                            strokeWidth={2}
                            size={16}
                          />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel className="font-bold">
                          {t("actions")}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="font-medium"
                          onClick={() => handleEdit(issue._id)}
                        >
                          {t("edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="font-medium text-destructive focus:text-destructive"
                          onClick={() => handleDelete(issue._id)}
                        >
                          {t("delete")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
