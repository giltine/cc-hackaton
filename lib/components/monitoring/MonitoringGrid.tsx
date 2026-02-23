"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Card, CardContent } from "@/lib/components/shadcn/card";

import { useHealthRefresh } from "@/lib/hooks";
import { MonitoringGridSkeleton } from "./MonitoringGridSkeleton";
import { MonitoringTile } from "./MonitoringTile";

const GRID_COLUMNS = 5;
const GRID_ROWS = 9;

interface MonitoringGridProps {
  moduleSlug: string;
}

export function MonitoringGrid({ moduleSlug }: MonitoringGridProps) {
  const moduleData = useQuery(api.modules.queries.getBySlug, {
    slug: moduleSlug,
  });

  if (moduleData === undefined) {
    return <MonitoringGridSkeleton />;
  }

  if (moduleData === null) {
    return <div className="p-8 text-muted-foreground">Module not found.</div>;
  }

  return <MonitoringGridInner moduleId={moduleData._id} />;
}

function MonitoringGridInner({ moduleId }: { moduleId: Id<"modules"> }) {
  useHealthRefresh();

  const tiles = useQuery(api.serviceTiles.byModule, { moduleId });
  const healthData = useQuery(api.serviceHealth.byModule, { moduleId });

  if (tiles === undefined || healthData === undefined) {
    return <MonitoringGridSkeleton />;
  }

  const healthMap = new Map(
    healthData.map((h) => [h.serviceKey, h.health?.health ?? "unknown"]),
  );

  return (
    <Card className="w-full max-w-lg p-0">
      <CardContent
        className="grid gap-1 p-0"
        style={{
          gridTemplateColumns: `repeat(${GRID_COLUMNS}, 1fr)`,
          gridTemplateRows: `repeat(${GRID_ROWS}, 1fr)`,
          aspectRatio: `${GRID_COLUMNS} / ${GRID_ROWS}`,
        }}
      >
        {tiles.map((tile) => (
          <MonitoringTile
            key={tile._id}
            tile={tile}
            health={healthMap.get(tile.serviceKey) ?? "unknown"}
          />
        ))}
      </CardContent>
    </Card>
  );
}
