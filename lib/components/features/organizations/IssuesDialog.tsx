"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAction, useMutation } from "convex/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ForgejoIssueSummary } from "@/convex/forgejo";
import type { Org } from "@/lib/constants/orgs";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { labelTextColor, safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import { Badge } from "@/lib/components/shadcn/badge";
import { Checkbox } from "@/lib/components/shadcn/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/lib/components/shadcn/dialog";

type Props = {
  projectId: Id<"projects">;
  org: Org;
  repo: string;
  prNumber?: number;
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
};

export function IssuesDialog({
  projectId,
  org,
  repo,
  prNumber,
  open,
  onOpenChangeAction,
}: Props) {
  const { projectCard } = useTranslation();
  const listOpenIssues = useAction(api.forgejo.listOpenIssues);
  const enqueueFromCC = useMutation(api.batchRuns.enqueueFromCC);

  // null = loading; Error = fetch failed; array = loaded
  const [issues, setIssues] = useState<ForgejoIssueSummary[] | Error | null>(
    null,
  );
  const [selectedOrder, setSelectedOrder] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Reset state during render when dialog transitions to open — preferred over
  // synchronous setState inside useEffect (see CLAUDE.md "Effect Rules").
  const [prevOpen, setPrevOpen] = useState(open);
  if (open && !prevOpen) {
    setIssues(null);
    setSelectedOrder([]);
  }
  if (open !== prevOpen) {
    setPrevOpen(open);
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    void (async () => {
      const [result, error] = await safeAwait(listOpenIssues({ org, repo }));
      if (cancelled) return;
      if (error) {
        setIssues(error);
        return;
      }
      setIssues(result);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, org, repo, listOpenIssues]);

  const toggle = (n: number) => {
    setSelectedOrder((prev) =>
      prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n],
    );
  };

  const handleRun = async () => {
    if (selectedOrder.length === 0) return;
    setSubmitting(true);
    const [, err] = await safeAwait(
      prNumber !== undefined
        ? enqueueFromCC({
            projectId,
            kind: "fix",
            params: { prNumber, issues: selectedOrder },
          })
        : enqueueFromCC({
            projectId,
            kind: "run",
            params: { issues: selectedOrder },
          }),
    );
    setSubmitting(false);
    if (err) {
      toast.error(err.message || projectCard("enqueueError"));
      return;
    }
    toast.success(
      prNumber !== undefined
        ? projectCard("fixEnqueued")
        : projectCard("runEnqueued"),
    );
    setSelectedOrder([]);
    onOpenChangeAction(false);
  };

  const title =
    prNumber !== undefined
      ? projectCard("fixDialogTitle")
          .replace("{n}", String(prNumber))
          .replace("{org}", org)
          .replace("{repo}", repo)
      : projectCard("issuesDialogTitle")
          .replace("{org}", org)
          .replace("{repo}", repo);

  const sequence = selectedOrder.map((n) => `#${n}`).join(" → ");

  return (
    <Dialog open={open} onOpenChange={onOpenChangeAction}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-head text-2xl">{title}</DialogTitle>
        </DialogHeader>

        <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
          {issues === null && (
            <div className="text-muted-foreground flex items-center gap-2 py-4">
              <HugeiconsIcon
                icon={Loading03Icon}
                className="animate-spin"
                aria-hidden="true"
              />
              {projectCard("loadingIssues")}
            </div>
          )}
          {issues instanceof Error && (
            <div className="text-destructive py-4">
              {issues.message || projectCard("loadIssuesError")}
            </div>
          )}
          {Array.isArray(issues) && issues.length === 0 && (
            <div className="text-muted-foreground py-4">
              {projectCard("noOpenIssues")}
            </div>
          )}
          {Array.isArray(issues) &&
            issues.map((issue) => {
              const checked = selectedOrder.includes(issue.number);
              return (
                <label
                  key={issue.number}
                  className="border-border ring-foreground/10 bg-background hover:bg-muted/40 flex cursor-pointer items-start gap-2 rounded-none border px-2 py-1.5 ring-1"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggle(issue.number)}
                    className="mt-0.5"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-start gap-2">
                      <span className="text-muted-foreground font-mono tabular-nums">
                        #{issue.number}
                      </span>
                      <span className="flex-1 wrap-break-word">
                        {issue.title}
                      </span>
                    </div>
                    {issue.labels.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {issue.labels.map((label) => (
                          <Badge
                            key={label.name}
                            style={{
                              backgroundColor: `#${label.color}`,
                              color: labelTextColor(label.color),
                            }}
                          >
                            {label.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
        </div>

        <div className="border-border flex flex-col gap-3 border-t pt-3">
          <div className="text-muted-foreground font-mono tabular-nums text-xs/relaxed min-h-4">
            {sequence}
          </div>
          <div className="flex justify-end">
            <Button
              onClick={() => void handleRun()}
              disabled={selectedOrder.length === 0 || submitting}
              className="font-display bg-(--bg-1)"
            >
              {submitting ? (
                <HugeiconsIcon
                  icon={Loading03Icon}
                  className="animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              {prNumber !== undefined ? projectCard("fix") : projectCard("run")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
