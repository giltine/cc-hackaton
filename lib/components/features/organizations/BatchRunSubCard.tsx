"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useMutation } from "convex/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CommandLineIcon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import type { FunctionReturnType } from "convex/server";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cn, safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import { BatchRunLogDialog } from "./BatchRunLogDialog";

type ActiveRun = NonNullable<
  FunctionReturnType<typeof api.batchRuns.activeRunByProject>
>;

type Props = {
  projectId: Id<"projects">;
  run: ActiveRun;
  t: (key: string) => string;
};

const IN_FLIGHT_STATES = new Set(["pending", "claimed", "running"]);

export function BatchRunSubCard({ projectId, run, t }: Props) {
  const [logOpen, setLogOpen] = useState(false);
  const [requested, setRequested] = useState<"resume" | "discard" | null>(null);
  const resumeFailedRun = useMutation(api.batchRuns.resumeFailedRun);
  const discardFailedRun = useMutation(api.batchRuns.discardFailedRun);

  const inFlight = IN_FLIGHT_STATES.has(run.state);
  const failed = run.state === "failed";

  // Once the Convex subscription reflects the new state after a successful
  // resume/discard, clear `requested` so the buttons work again if the run
  // transitions back to "failed" later.
  if (!failed && requested !== null) {
    setRequested(null);
  }

  const issues = run.params.issues ?? [];
  const issuesLabel = issues.map((n) => `#${n}`).join(",");

  const handleAction = async (action: "resume" | "discard") => {
    if (requested) return;
    setRequested(action);
    const mutate = action === "resume" ? resumeFailedRun : discardFailedRun;
    const [, err] = await safeAwait(mutate({ projectId }));
    if (err) {
      setRequested(null);
      toast.error(err.message || t("enqueueError"));
      return;
    }
    // Leave `requested` set so the buttons stay disabled until the Convex
    // subscription pushes the new state and the `failed` guard hides them.
    toast.success(
      action === "resume" ? t("resumeEnqueued") : t("discardEnqueued"),
    );
  };

  return (
    <div className="border-border ring-foreground/10 bg-background flex items-center gap-2 rounded-none border px-2 py-1.5 ring-1">
      <HugeiconsIcon
        icon={CommandLineIcon}
        size={14}
        className="text-muted-foreground"
        aria-hidden="true"
      />
      <span
        className={cn(
          "font-mono tabular-nums text-xs",
          failed ? "text-destructive" : "text-muted-foreground",
        )}
        title={run.errorMessage || undefined}
      >
        {run.state}
        {issuesLabel ? ` ${issuesLabel}` : ""}
      </span>
      {inFlight && (
        <HugeiconsIcon
          icon={Loading03Icon}
          size={14}
          className="text-muted-foreground animate-spin"
          aria-hidden="true"
        />
      )}
      <Button
        size="xs"
        variant="outline"
        onClick={() => setLogOpen(true)}
        aria-label={t("log")}
      >
        {t("log")}
      </Button>
      {failed && (
        <>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void handleAction("resume")}
            disabled={requested !== null}
            aria-label={t("resume")}
          >
            {t("resume")}
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void handleAction("discard")}
            disabled={requested !== null}
            aria-label={t("discard")}
          >
            {t("discard")}
          </Button>
        </>
      )}
      <BatchRunLogDialog
        batchRunId={run._id}
        open={logOpen}
        onOpenChange={setLogOpen}
      />
    </div>
  );
}
