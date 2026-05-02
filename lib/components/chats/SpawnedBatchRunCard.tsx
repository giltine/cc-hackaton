"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Badge } from "@/lib/components/shadcn/badge";
import { Card } from "@/lib/components/shadcn/card";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import { ExternalLink } from "lucide-react";

type Props = {
  batchRunId: Id<"batchRuns">;
};

const STATE_COLORS = {
  pending: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400",
  claimed: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
  running: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
  completed: "bg-green-500/10 text-green-700 dark:text-green-400",
  failed: "bg-red-500/10 text-red-700 dark:text-red-400",
  halted: "bg-gray-500/10 text-gray-700 dark:text-gray-400",
} as const;

const IN_FLIGHT_STATES = new Set(["pending", "claimed", "running"]);

export function SpawnedBatchRunCard({ batchRunId }: Props) {
  const run = useQuery(api.batchRuns.byId, { id: batchRunId });

  if (!run) {
    return (
      <Card className="p-3 text-sm text-muted-foreground">
        Loading batch run…
      </Card>
    );
  }

  const inFlight = IN_FLIGHT_STATES.has(run.state);
  const issues = run.params.issues ?? [];
  const prNumber = run.params.prNumber ?? run.prNumber;

  return (
    <Card className="p-3 space-y-2 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <Badge variant="outline" className="font-mono">
          {run.runner ?? "bob"}
        </Badge>
        <Badge variant="secondary">{run.kind}</Badge>
        <Badge
          className={cn(
            "font-mono",
            STATE_COLORS[run.state as keyof typeof STATE_COLORS],
          )}
        >
          {run.state}
          {inFlight && (
            <HugeiconsIcon
              icon={Loading03Icon}
              size={12}
              className="ml-1 animate-spin"
            />
          )}
        </Badge>
      </div>

      {run.project && (
        <div className="text-muted-foreground">
          <span className="font-medium">
            {run.project.org}/{run.project.repo}
          </span>
          {issues.length > 0 && (
            <span className="ml-2">
              {issues.map((n) => `#${n}`).join(", ")}
            </span>
          )}
          {prNumber && (
            <span className="ml-2">PR #{prNumber}</span>
          )}
        </div>
      )}

      {run.state === "completed" && prNumber && run.project && (
        <a
          href={`https://git.giltine.lt/${run.project.org}/${run.project.repo}/pulls/${prNumber}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          View PR #{prNumber}
          <ExternalLink size={14} />
        </a>
      )}

      {run.errorMessage && (
        <div className="text-destructive text-xs">
          {run.errorMessage}
        </div>
      )}
    </Card>
  );
}
