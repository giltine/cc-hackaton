"use client";

import { useState, useRef, useCallback, useMemo } from "react";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";

import { Card, CardContent } from "@/lib/components/shadcn/card";
import { useHealthRefresh } from "@/lib/hooks";
import { safeAwait, isValidPosition } from "@/lib/utils";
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
  const updatePosition = useMutation(api.serviceTiles.updatePosition);

  const [activeTileId, setActiveTileId] = useState<string | null>(null);
  const [overlaySizePx, setOverlaySizePx] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [pendingPositions, setPendingPositions] = useState<
    Map<string, { gridX: number; gridY: number }>
  >(new Map());
  const gridRef = useRef<HTMLDivElement>(null);

  const mouseSensor = useSensor(MouseSensor, {
    activationConstraint: { distance: 5 },
  });
  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: { delay: 200, tolerance: 5 },
  });
  const sensors = useSensors(mouseSensor, touchSensor);

  // Apply optimistic position overrides to tiles
  const effectiveTiles = useMemo(() => {
    if (!tiles) return undefined;
    if (pendingPositions.size === 0) return tiles;

    return tiles.map((tile) => {
      const pending = pendingPositions.get(tile._id);
      if (!pending) return tile;

      // If the server already has the new position, clear the override
      if (tile.gridX === pending.gridX && tile.gridY === pending.gridY) {
        return tile;
      }

      return { ...tile, gridX: pending.gridX, gridY: pending.gridY };
    });
  }, [tiles, pendingPositions]);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const tileId = event.active.id as string;
      setActiveTileId(tileId);

      if (gridRef.current && tiles) {
        const tile = tiles.find((t) => t._id === tileId);
        if (tile) {
          const gridRect = gridRef.current.getBoundingClientRect();
          const cellWidth = gridRect.width / GRID_COLUMNS;
          const cellHeight = gridRect.height / GRID_ROWS;
          setOverlaySizePx({
            width: cellWidth * tile.width,
            height: cellHeight * tile.height,
          });
        }
      }
    },
    [tiles],
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setActiveTileId(null);
      setOverlaySizePx(null);
      if (!effectiveTiles || !gridRef.current) return;

      const { active, delta } = event;
      const tile = effectiveTiles.find((t) => t._id === active.id);
      if (!tile) return;

      const gridRect = gridRef.current.getBoundingClientRect();
      const cellWidth = gridRect.width / GRID_COLUMNS;
      const cellHeight = gridRect.height / GRID_ROWS;

      const newGridX = tile.gridX + Math.round(delta.x / cellWidth);
      const newGridY = tile.gridY + Math.round(delta.y / cellHeight);

      if (newGridX === tile.gridX && newGridY === tile.gridY) return;

      const valid = isValidPosition(
        tile._id,
        newGridX,
        newGridY,
        tile.width,
        tile.height,
        effectiveTiles,
        GRID_COLUMNS,
        GRID_ROWS,
      );

      if (!valid) return;

      // Optimistically update position immediately
      setPendingPositions((prev) => {
        const next = new Map(prev);
        next.set(tile._id, { gridX: newGridX, gridY: newGridY });
        return next;
      });

      const [, error] = await safeAwait(
        updatePosition({
          id: tile._id as Id<"serviceTiles">,
          gridX: newGridX,
          gridY: newGridY,
        }),
      );

      // Clear pending once mutation settles (success or failure)
      setPendingPositions((prev) => {
        const next = new Map(prev);
        next.delete(tile._id);
        return next;
      });

      if (error) {
        console.warn("Failed to update tile position:", error);
      }
    },
    [effectiveTiles, updatePosition],
  );

  if (effectiveTiles === undefined || healthData === undefined) {
    return <MonitoringGridSkeleton />;
  }

  const healthMap = new Map(
    healthData.map((h) => [h.serviceKey, h.health?.health ?? "unknown"]),
  );

  const activeTile = activeTileId
    ? effectiveTiles.find((t) => t._id === activeTileId)
    : null;

  return (
    <Card
      className="w-full max-w-lg p-0 ring-0"
      style={{
        background: `repeating-linear-gradient(
          -45deg,
          transparent,
          transparent 10px,
          rgba(0, 0, 0, 0.03) 10px,
          rgba(0, 0, 0, 0.03) 12px
        )`,
      }}
    >
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <CardContent
          ref={gridRef}
          className="grid gap-1 p-1"
          style={{
            gridTemplateColumns: `repeat(${GRID_COLUMNS}, 1fr)`,
            gridTemplateRows: `repeat(${GRID_ROWS}, 1fr)`,
            aspectRatio: `${GRID_COLUMNS} / ${GRID_ROWS}`,
          }}
        >
          {effectiveTiles.map((tile) => (
            <MonitoringTile
              key={tile._id}
              tile={tile}
              health={healthMap.get(tile.serviceKey) ?? "unknown"}
              isDragging={tile._id === activeTileId}
            />
          ))}
        </CardContent>

        <DragOverlay dropAnimation={null}>
          {activeTile && overlaySizePx ? (
            <div
              style={{
                width: overlaySizePx.width,
                height: overlaySizePx.height,
              }}
            >
              <MonitoringTile
                tile={activeTile}
                health={healthMap.get(activeTile.serviceKey) ?? "unknown"}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </Card>
  );
}
