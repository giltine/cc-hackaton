"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import { useTranslation } from "@/lib/hooks";

import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/lib/components/shadcn/card";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading02Icon } from "@hugeicons/core-free-icons";

interface ProjectOverviewProps {
  slug: string;
}

export function ProjectOverview({ slug }: ProjectOverviewProps) {
  const project = useQuery(api.projects.queries.getBySlug, { slug });
  const { projects } = useTranslation();

  if (project === undefined) {
    return (
      <div className="min-h-144 grid place-items-center">
        <HugeiconsIcon
          icon={Loading02Icon}
          className="size-12 animate-spin text-muted-foreground"
        />
      </div>
    );
  }

  if (project === null) {
    return (
      <div className="p-8 text-muted-foreground">{projects("notFound")}</div>
    );
  }

  return (
    <ProjectOverviewInner
      projectId={project._id}
      slug={slug}
      name={project.name}
      description={project.description}
    />
  );
}

function ProjectOverviewInner({
  projectId,
  slug,
}: {
  projectId: Id<"projects">;
  slug: string;
  name: string;
  description?: string;
}) {
  const modules = useQuery(api.modules.queries.getByProject, { projectId });
  const { projects } = useTranslation();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold mb-3">{projects("modules")}</h2>
        {modules === undefined ? (
          <div className="min-h-144 grid place-items-center">
            <HugeiconsIcon
              icon={Loading02Icon}
              className="size-12 animate-spin text-muted-foreground"
            />
          </div>
        ) : modules.length === 0 ? (
          <p className="text-muted-foreground">{projects("noModulesYet")}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => (
              <Link
                key={mod._id}
                href={`/in/projects/${slug}/modules/${mod.slug}`}
              >
                <Card className="transition-shadow hover:ring-1 hover:ring-foreground/20 cursor-pointer">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{mod.name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      {mod.description || projects("noDescription")}
                    </p>
                    <span className="mt-2 inline-block text-xs px-2 py-0.5 rounded-full bg-muted">
                      {projects(mod.status)}
                    </span>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
