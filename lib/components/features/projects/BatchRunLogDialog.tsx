"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useQuery } from "convex/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useTranslation } from "@/lib/hooks/useTranslation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/lib/components/shadcn/dialog";

type Props = {
  batchRunId: Id<"batchRuns">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function BatchRunLogDialog({ batchRunId, open, onOpenChange }: Props) {
  const { projectCard } = useTranslation();
  const logs = useQuery(
    api.runLogs.listByBatch,
    open ? { batchRunId } : "skip",
  );

  const scrollRef = useRef<HTMLDivElement>(null);

  // listByBatch scans the `by_batch_seq` index, so rows arrive ordered by seq.
  const text = useMemo(
    () => (logs ? logs.map((r) => r.chunk).join("") : ""),
    [logs],
  );

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [text]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{projectCard("logDialogTitle")}</DialogTitle>
        </DialogHeader>

        <div
          ref={scrollRef}
          className="bg-muted/40 max-h-[60vh] min-h-48 overflow-y-auto rounded-none border p-3"
        >
          {logs === undefined && (
            <div className="text-muted-foreground flex items-center gap-2">
              <HugeiconsIcon
                icon={Loading03Icon}
                className="animate-spin"
                aria-hidden="true"
              />
            </div>
          )}
          {Array.isArray(logs) && logs.length === 0 && (
            <div className="text-muted-foreground">
              {projectCard("noLogOutput")}
            </div>
          )}
          {Array.isArray(logs) && logs.length > 0 && (
            <pre className="font-mono text-xs whitespace-pre-wrap break-words">
              {text}
            </pre>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
