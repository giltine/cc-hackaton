"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import { useHealthRefresh } from "@/lib/hooks";
import { MonitoringGridSkeleton } from "./MonitoringGridSkeleton";
import { MonitoringTile } from "./MonitoringTile";

const CELL_SIZE = 96;

interface MonitoringGridProps {
  slug: string;
}

export function MonitoringGrid({ slug }: MonitoringGridProps) {
  const project = useQuery(api.projects.getBySlug, { slug });

  if (project === undefined) {
    return <MonitoringGridSkeleton />;
  }

  if (project === null) {
    return <div className="p-8 text-muted-foreground">Project not found.</div>;
  }

  return (
    <MonitoringGridInner
      projectId={project._id}
      name={project.name}
      gridColumns={project.gridColumns}
      gridRows={project.gridRows}
    />
  );
}

function MonitoringGridInner({
  projectId,
  gridColumns,
  gridRows,
}: {
  projectId: Id<"projects">;
  name: string;
  gridColumns: number;
  gridRows: number;
}) {
  useHealthRefresh();

  const tiles = useQuery(api.serviceTiles.byProject, { projectId });
  const healthData = useQuery(api.serviceHealth.byProject, { projectId });

  if (tiles === undefined || healthData === undefined) {
    return <MonitoringGridSkeleton />;
  }

  const healthMap = new Map(
    healthData.map((h) => [h.serviceKey, h.health?.health ?? "unknown"]),
  );

  return (
    <div className="space-y-4">
      <div className="relative overflow-x-auto">
        <div
          className="border border-border/50"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${gridColumns}, ${CELL_SIZE}px)`,
            gridTemplateRows: `repeat(${gridRows}, ${CELL_SIZE}px)`,
            backgroundImage:
              `repeating-linear-gradient(90deg, transparent, transparent ${CELL_SIZE - 1}px, hsl(var(--border) / 0.2) ${CELL_SIZE - 1}px, hsl(var(--border) / 0.2) ${CELL_SIZE}px), ` +
              `repeating-linear-gradient(0deg, transparent, transparent ${CELL_SIZE - 1}px, hsl(var(--border) / 0.2) ${CELL_SIZE - 1}px, hsl(var(--border) / 0.2) ${CELL_SIZE}px)`,
          }}
        >
          {tiles.map((tile) => (
            <MonitoringTile
              key={tile._id}
              tile={tile}
              health={healthMap.get(tile.serviceKey) ?? "unknown"}
              cellSize={CELL_SIZE}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
