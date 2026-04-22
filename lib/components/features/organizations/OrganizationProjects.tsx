"use client";

import { useEffect, useState } from "react";
import { useAction, useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Org } from "@/lib/constants/orgs";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { Button } from "@/lib/components/shadcn/button";
import { AddProjectDialog, ProjectCard } from "@/lib/components";

type Props = {
  org: Org;
};

export function OrganizationProjects({ org }: Props) {
  const { common, organizations } = useTranslation();
  const [dialogOpen, setDialogOpen] = useState(false);

  const { isAuthenticated } = useConvexAuth();

  const projects = useQuery(
    api.projects.listByOrg,
    isAuthenticated ? { org } : "skip",
  );
  const reconcileOrg = useAction(api.pullRequests.reconcileOrg);

  // Safety net for dropped Forgejo webhook deliveries: reconcile this
  // org's open-PR rows on mount so cards reflect reality immediately
  // instead of waiting up to 10 minutes for the global cron.
  useEffect(() => {
    if (!isAuthenticated) return;
    reconcileOrg({ org }).catch((err) => {
      console.error(`reconcileOrg(${org}) failed:`, err);
    });
  }, [org, reconcileOrg, isAuthenticated]);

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
            <ProjectCard key={project._id} project={project} />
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
