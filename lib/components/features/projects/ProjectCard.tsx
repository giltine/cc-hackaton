"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  GitPullRequestIcon,
  Task01Icon,
  Loading03Icon,
  LinkCircle02Icon,
  ReloadIcon,
  CloudServerIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import type { Org } from "@/lib/constants/orgs";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { cn, safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/lib/components/shadcn/card";
import { BatchRunSubCard } from "./BatchRunSubCard";
import { EnvironmentsDialog } from "./EnvironmentsDialog";
import { IssuesDialog } from "./IssuesDialog";

type Props = {
  project: Doc<"projects">;
};

const IN_FLIGHT_STATES = new Set(["pending", "claimed", "running"]);

export function ProjectCard({ project }: Props) {
  const { projectCard } = useTranslation();
  const { isAuthenticated } = useConvexAuth();
  const activeRun = useQuery(
    api.batchRuns.activeRunByProject,
    isAuthenticated ? { projectId: project._id } : "skip",
  );

  const pullRequests = useQuery(
    api.pullRequests.listByOrgRepo,
    isAuthenticated ? { org: project.org, repo: project.repo } : "skip",
  );

  return (
    <Card size="sm" className="@container/card">
      <CardHeader>
        <CardTitle>{project.displayName}</CardTitle>
        <CardDescription>
          {project.org}/{project.repo}
        </CardDescription>
        <CardAction>
          <div className="flex items-center gap-2">
            <IssuesButton
              projectId={project._id}
              org={project.org}
              repo={project.repo}
              activeRun={activeRun}
              t={projectCard}
            />
            {project.hasDokploy === true && (
              <EnvironmentsButton projectId={project._id} t={projectCard} />
            )}
            {project.rebuildable === true && (
              <RebuildButton projectId={project._id} t={projectCard} />
            )}
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex min-h-10 flex-wrap gap-2">
          {activeRun && (
            <BatchRunSubCard
              projectId={project._id}
              run={activeRun}
              t={projectCard}
            />
          )}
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

type ActiveRun = FunctionReturnType<typeof api.batchRuns.activeRunByProject>;

type IssuesButtonProps = {
  projectId: Doc<"projects">["_id"];
  org: Org;
  repo: string;
  activeRun: ActiveRun | undefined;
  t: (key: string) => string;
};

function IssuesButton({
  projectId,
  org,
  repo,
  activeRun,
  t,
}: IssuesButtonProps) {
  const [open, setOpen] = useState(false);
  const disabled = activeRun !== undefined && activeRun !== null;

  return (
    <>
      <Button
        size="xs"
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-label={t("issues")}
        className="w-8 h-8 @lg/card:h-6 @lg/card:w-fit"
      >
        <HugeiconsIcon icon={Task01Icon} aria-hidden="true" />
        <span className="hidden @lg/card:block">{t("issues")}</span>
      </Button>
      <IssuesDialog
        projectId={projectId}
        org={org}
        repo={repo}
        open={open}
        onOpenChangeAction={setOpen}
      />
    </>
  );
}

type EnvironmentsButtonProps = {
  projectId: Doc<"projects">["_id"];
  t: (key: string) => string;
};

function EnvironmentsButton({ projectId, t }: EnvironmentsButtonProps) {
  const [open, setOpen] = useState(false);
  const { isAuthenticated } = useConvexAuth();
  const environments = useQuery(
    api.environments.listByProject,
    isAuthenticated ? { projectId } : "skip",
  );
  const count = environments?.length ?? 0;

  return (
    <>
      <Button
        size="xs"
        variant="outline"
        onClick={() => setOpen(true)}
        aria-label={t("environments")}
        className={cn(
          "h-8 @lg/card:h-6 @lg/card:w-fit",
          count > 0 ? "w-fit px-2" : "w-8",
        )}
      >
        <HugeiconsIcon icon={CloudServerIcon} aria-hidden="true" />
        {count > 0 ? (
          <>
            <span className="@lg/card:hidden">{count}</span>
            <span className="hidden @lg/card:block">
              {t("environmentsCount").replace("{n}", String(count))}
            </span>
          </>
        ) : (
          <span className="hidden @lg/card:block">{t("environments")}</span>
        )}
      </Button>
      <EnvironmentsDialog
        projectId={projectId}
        open={open}
        onOpenChangeAction={setOpen}
      />
    </>
  );
}

type PullRequestSubCardProps = {
  projectId: Doc<"projects">["_id"];
  pr: Doc<"pullRequests">;
  t: (key: string) => string;
};

function PullRequestSubCard({ projectId, pr, t }: PullRequestSubCardProps) {
  const { isAuthenticated } = useConvexAuth();
  const runs = useQuery(
    api.batchRuns.latestByProjectPrAllKinds,
    isAuthenticated ? { projectId, prNumber: pr.number } : "skip",
  );

  const enqueue = useMutation(api.batchRuns.enqueueFromCC);

  const reviewInFlight =
    runs !== undefined &&
    runs.review !== null &&
    IN_FLIGHT_STATES.has(runs.review.state);
  const triageInFlight =
    runs !== undefined &&
    runs.triage !== null &&
    IN_FLIGHT_STATES.has(runs.triage.state);
  const fixInFlight =
    runs !== undefined &&
    runs.fix !== null &&
    IN_FLIGHT_STATES.has(runs.fix.state);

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
      <FixButton
        projectId={projectId}
        prNumber={pr.number}
        org={pr.org}
        repo={pr.repo}
        inFlight={fixInFlight}
        t={t}
      />
    </div>
  );
}

type FixButtonProps = {
  projectId: Doc<"projects">["_id"];
  prNumber: number;
  org: Org;
  repo: string;
  inFlight: boolean;
  t: (key: string) => string;
};

function FixButton({
  projectId,
  prNumber,
  org,
  repo,
  inFlight,
  t,
}: FixButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <EnqueueButton
        label={t("fix")}
        inFlightLabel={t("inFlight")}
        inFlight={inFlight}
        onClick={() => setOpen(true)}
      />
      <IssuesDialog
        projectId={projectId}
        org={org}
        repo={repo}
        prNumber={prNumber}
        open={open}
        onOpenChangeAction={setOpen}
      />
    </>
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
      className="relative"
    >
      <span className={inFlight ? "invisible" : undefined}>{label}</span>
      {inFlight && (
        <HugeiconsIcon
          icon={Loading03Icon}
          className="animate-spin absolute inset-0 m-auto"
          aria-hidden="true"
        />
      )}
    </Button>
  );
}

type RebuildButtonProps = {
  projectId: Doc<"projects">["_id"];
  t: (key: string) => string;
};

function RebuildButton({ projectId, t }: RebuildButtonProps) {
  const { isAuthenticated } = useConvexAuth();
  const activeRebuild = useQuery(
    api.batchRuns.activeRebuildByProject,
    isAuthenticated ? { projectId } : "skip",
  );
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
      className="w-8 h-8 @lg/card:h-6 @lg/card:w-fit"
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
      <span className="hidden @lg/card:block">{label}</span>
    </Button>
  );
}
