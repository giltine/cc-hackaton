"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  GitPullRequestIcon,
  Loading03Icon,
  LinkCircle02Icon,
  ReloadIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/lib/components/shadcn/card";

type Props = {
  project: Doc<"projects">;
};

type PullRequest = {
  number: number;
  title: string;
  htmlUrl: string;
  updatedAt: number;
};

const IN_FLIGHT_STATES = new Set(["pending", "claimed", "running"]);

export function ProjectCard({ project }: Props) {
  const { projectCard } = useTranslation();
  const listOpenPullRequests = useAction(api.forgejo.listOpenPullRequests);

  const [pullRequests, setPullRequests] = useState<PullRequest[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [data, err] = await safeAwait(
        listOpenPullRequests({ org: project.org, repo: project.repo }),
      );
      if (cancelled) return;
      if (err) {
        console.error(
          `Failed to load PRs for ${project.org}/${project.repo}:`,
          err,
        );
        setPullRequests([]);
        return;
      }
      setPullRequests(data ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [listOpenPullRequests, project.org, project.repo]);

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{project.displayName}</CardTitle>
        <CardDescription>
          {project.org}/{project.repo}
        </CardDescription>
        {project.rebuildable === true && (
          <CardAction>
            <RebuildButton projectId={project._id} t={projectCard} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <div className="flex min-h-10 flex-wrap gap-2">
          {pullRequests?.map((pr) => (
            <PullRequestSubCard
              key={pr.number}
              projectId={project._id}
              pr={pr}
              t={projectCard}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

type PullRequestSubCardProps = {
  projectId: Doc<"projects">["_id"];
  pr: PullRequest;
  t: (key: string) => string;
};

function PullRequestSubCard({ projectId, pr, t }: PullRequestSubCardProps) {
  const reviewRun = useQuery(api.batchRuns.latestByProjectKindPr, {
    projectId,
    kind: "review",
    prNumber: pr.number,
  });
  const triageRun = useQuery(api.batchRuns.latestByProjectKindPr, {
    projectId,
    kind: "triage",
    prNumber: pr.number,
  });

  const enqueue = useMutation(api.batchRuns.enqueueFromCC);

  const reviewInFlight =
    reviewRun !== undefined &&
    reviewRun !== null &&
    IN_FLIGHT_STATES.has(reviewRun.state);
  const triageInFlight =
    triageRun !== undefined &&
    triageRun !== null &&
    IN_FLIGHT_STATES.has(triageRun.state);

  const handleEnqueue = async (kind: "review" | "triage") => {
    const [, err] = await safeAwait(
      enqueue({ projectId, kind, params: { prNumber: pr.number } }),
    );
    if (err) {
      toast.error(err.message || t("enqueueError"));
      return;
    }
    toast.success(
      kind === "review" ? t("reviewEnqueued") : t("triageEnqueued"),
    );
  };

  const externalLinkLabel = t("openPrOnForgejo").replace(
    "{n}",
    String(pr.number),
  );

  return (
    <div className="border-border ring-foreground/10 bg-background flex items-center gap-2 rounded-none border px-2 py-1.5 ring-1">
      <HugeiconsIcon
        icon={GitPullRequestIcon}
        size={14}
        className="text-muted-foreground"
        aria-hidden="true"
      />
      <Button
        size="xs"
        variant="outline"
        nativeButton={false}
        render={
          <a
            href={pr.htmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={externalLinkLabel}
          />
        }
      >
        <span className="font-mono tabular-nums">#{pr.number}</span>
        <HugeiconsIcon
          icon={LinkCircle02Icon}
          className="size-3.5"
          aria-hidden="true"
        />
      </Button>
      <EnqueueButton
        label={t("review")}
        inFlightLabel={t("inFlight")}
        inFlight={reviewInFlight}
        onClick={() => void handleEnqueue("review")}
      />
      <EnqueueButton
        label={t("triage")}
        inFlightLabel={t("inFlight")}
        inFlight={triageInFlight}
        onClick={() => void handleEnqueue("triage")}
      />
    </div>
  );
}

type EnqueueButtonProps = {
  label: string;
  inFlightLabel: string;
  inFlight: boolean;
  onClick: () => void;
};

function EnqueueButton({
  label,
  inFlightLabel,
  inFlight,
  onClick,
}: EnqueueButtonProps) {
  return (
    <Button
      size="xs"
      variant="outline"
      onClick={onClick}
      disabled={inFlight}
      aria-label={inFlight ? inFlightLabel : label}
    >
      {inFlight ? (
        <HugeiconsIcon
          icon={Loading03Icon}
          className="animate-spin"
          aria-hidden="true"
        />
      ) : (
        label
      )}
    </Button>
  );
}

type RebuildButtonProps = {
  projectId: Doc<"projects">["_id"];
  t: (key: string) => string;
};

function RebuildButton({ projectId, t }: RebuildButtonProps) {
  const activeRebuild = useQuery(api.batchRuns.activeRebuildByProject, {
    projectId,
  });
  const enqueueRebuild = useMutation(api.batchRuns.enqueueRebuild);

  const inFlight = activeRebuild !== undefined && activeRebuild !== null;

  const handleClick = async () => {
    const [, err] = await safeAwait(enqueueRebuild({ projectId }));
    if (err) {
      toast.error(err.message || t("enqueueError"));
      return;
    }
    toast.success(t("rebuildEnqueued"));
  };

  const label = inFlight ? t("rebuilding") : t("rebuild");

  return (
    <Button
      size="xs"
      variant="outline"
      onClick={() => void handleClick()}
      disabled={inFlight}
      aria-label={label}
    >
      {inFlight ? (
        <HugeiconsIcon
          icon={Loading03Icon}
          className="animate-spin"
          aria-hidden="true"
        />
      ) : (
        <HugeiconsIcon icon={ReloadIcon} aria-hidden="true" />
      )}
      {label}
    </Button>
  );
}
