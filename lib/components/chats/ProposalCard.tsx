"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Badge } from "@/lib/components/shadcn/badge";
import { Button } from "@/lib/components/shadcn/button";
import { Card } from "@/lib/components/shadcn/card";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon, CheckmarkCircle02Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";

type Proposal = {
  _id: Id<"batchProposals">;
  status: "pending" | "approved" | "rejected" | "spawned";
  kind: string;
  org: string;
  repo: string;
  issues?: number[];
  prNumber?: number;
  runner: string;
  title?: string;
  rationale?: string;
  batchRunId?: Id<"batchRuns">;
};

type Props = {
  proposal: Proposal;
};

export function ProposalCard({ proposal }: Props) {
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const approve = useMutation(api.batchProposals.approve);
  const reject = useMutation(api.batchProposals.reject);

  const handleApprove = async () => {
    setIsApproving(true);
    try {
      await approve({ id: proposal._id });
    } catch (error) {
      console.error("Failed to approve proposal:", error);
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async () => {
    setIsRejecting(true);
    try {
      await reject({ id: proposal._id });
    } catch (error) {
      console.error("Failed to reject proposal:", error);
    } finally {
      setIsRejecting(false);
    }
  };

  const isPending = proposal.status === "pending";
  const isSpawned = proposal.status === "spawned" || proposal.status === "approved";
  const isRejected = proposal.status === "rejected";
  const inFlight = isApproving || isRejecting;

  // Build context string (issues or PR)
  let contextStr = "";
  if (proposal.issues && proposal.issues.length > 0) {
    contextStr = ` for issues ${proposal.issues.map((n) => `#${n}`).join(", ")}`;
  } else if (proposal.prNumber) {
    contextStr = ` on PR #${proposal.prNumber}`;
  }

  return (
    <Card className="p-4 space-y-3 border-l-4 border-l-primary/50">
      {/* Header line */}
      <div className="text-sm">
        <span className="font-medium">Claude wants to spawn a </span>
        <Badge variant="secondary" className="mx-1">
          {proposal.kind}
        </Badge>
        <span className="font-medium">
          on {proposal.org}/{proposal.repo}
        </span>
        {contextStr && <span>{contextStr}</span>}
        <span className="text-muted-foreground"> · runner: </span>
        <Badge variant="outline" className="font-mono">
          {proposal.runner}
        </Badge>
      </div>

      {/* Optional title */}
      {proposal.title && (
        <div className="font-semibold text-sm">{proposal.title}</div>
      )}

      {/* Rationale (more visual weight) */}
      {proposal.rationale && (
        <div className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-md">
          {proposal.rationale}
        </div>
      )}

      {/* Action buttons for pending state */}
      {isPending && (
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={handleApprove}
            disabled={inFlight}
            className="gap-2"
          >
            {isApproving && (
              <HugeiconsIcon
                icon={Loading03Icon}
                size={14}
                className="animate-spin"
              />
            )}
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleReject}
            disabled={inFlight}
            className="gap-2"
          >
            {isRejecting && (
              <HugeiconsIcon
                icon={Loading03Icon}
                size={14}
                className="animate-spin"
              />
            )}
            Cancel
          </Button>
        </div>
      )}

      {/* Spawned state */}
      {isSpawned && proposal.batchRunId && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} className="text-green-600" />
          <span>Spawned →</span>
          <Link
            href={`/in/projects/${proposal.org}?run=${proposal.batchRunId}`}
            className="text-primary hover:underline font-mono"
          >
            batchRun #{proposal.batchRunId.slice(-6)}
          </Link>
        </div>
      )}

      {/* Rejected state */}
      {isRejected && (
        <div className="flex items-center gap-2 text-sm">
          <HugeiconsIcon icon={Cancel01Icon} size={16} className="text-muted-foreground" />
          <Badge variant="secondary" className="text-muted-foreground">
            Cancelled
          </Badge>
        </div>
      )}
    </Card>
  );
}
