"use client";

import { useEffect, useMemo, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { ForgejoPullRequestSummary } from "@/convex/forgejo";
import type { Org } from "@/lib/constants/orgs";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import { AddProjectDialog, ProjectCard } from "@/lib/components";

type Props = {
  org: Org;
};

const repoKey = (org: string, repo: string) => `${org}/${repo}`;

export function OrganizationProjects({ org }: Props) {
  const { common, organizations } = useTranslation();
  const [dialogOpen, setDialogOpen] = useState(false);

  const projects = useQuery(api.projects.listByOrg, { org });

  const listOpenPullRequestsForRepos = useAction(
    api.forgejo.listOpenPullRequestsForRepos,
  );

  const [pullRequestsByRepo, setPullRequestsByRepo] = useState<Record<
    string,
    ForgejoPullRequestSummary[]
  > | null>(null);

  // Stable, deduped list of repos. Memoized so the effect only re-fires
  // when the org's repo set actually changes.
  const uniqueRepos = useMemo(() => {
    if (projects === undefined) return null;
    const keys = Array.from(
      new Set(projects.map((p) => repoKey(p.org, p.repo))),
    ).sort();
    return keys.map((key) => {
      const [repoOrg, repo] = key.split("/");
      return { org: repoOrg, repo };
    });
  }, [projects]);

  // Reset when the org or repo set changes so the previous org's PRs don't
  // leak through if two orgs share a repo.
  const resetKey =
    uniqueRepos === null
      ? `${org}:pending`
      : `${org}:${uniqueRepos.map((r) => repoKey(r.org, r.repo)).join(",")}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPullRequestsByRepo(null);
    setPrevResetKey(resetKey);
  }

  useEffect(() => {
    if (uniqueRepos === null) return;
    if (uniqueRepos.length === 0) {
      setPullRequestsByRepo({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const [data, err] = await safeAwait(
        listOpenPullRequestsForRepos({ repos: uniqueRepos }),
      );
      if (cancelled) return;
      if (err) {
        console.error(`Failed to load PRs for org ${org}:`, err);
        setPullRequestsByRepo({});
        return;
      }
      setPullRequestsByRepo(data ?? {});
    })();
    return () => {
      cancelled = true;
    };
  }, [listOpenPullRequestsForRepos, org, uniqueRepos]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold">{org}</h1>
        <Button onClick={() => setDialogOpen(true)}>
          {organizations("addProject")}
        </Button>
      </div>

      {projects === undefined ? (
        <p className="text-muted-foreground text-sm">{common("loading")}</p>
      ) : projects.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {organizations("noProjectsYet")}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {projects.map((project) => (
            <ProjectCard
              key={project._id}
              project={project}
              pullRequests={
                pullRequestsByRepo?.[repoKey(project.org, project.repo)] ?? null
              }
            />
          ))}
        </div>
      )}

      <AddProjectDialog
        org={org}
        open={dialogOpen}
        onOpenChangeAction={setDialogOpen}
      />
    </div>
  );
}
