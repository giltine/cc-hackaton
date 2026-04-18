"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Org } from "@/lib/constants/orgs";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { Button } from "@/lib/components/shadcn/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/lib/components/shadcn/card";
import { AddProjectDialog } from "@/lib/components";

type Props = {
  org: Org;
};

export function OrganizationProjects({ org }: Props) {
  const { common, organizations } = useTranslation();
  const [dialogOpen, setDialogOpen] = useState(false);

  const projects = useQuery(api.projects.listByOrg, { org });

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
        <div className="space-y-2">
          {projects.map((project) => (
            <Card key={project._id} size="sm">
              <CardHeader>
                <CardTitle>{project.displayName}</CardTitle>
                <CardDescription>
                  {project.org}/{project.repo}
                </CardDescription>
              </CardHeader>
            </Card>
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
