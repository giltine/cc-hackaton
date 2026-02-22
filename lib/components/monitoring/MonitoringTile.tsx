"use client";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/lib/components/shadcn/card";

interface MonitoringTileProps {
  tile: {
    _id: string;
    name: string;
    serviceKey: string;
    tileType: string;
    gridX: number;
    gridY: number;
    width: number;
    height: number;
  };
  health: string;
  cellSize: number;
}

const HEALTH_COLORS: Record<string, string> = {
  healthy: "bg-green-500",
  degraded: "bg-yellow-500",
  offline: "bg-red-500",
  unknown: "bg-gray-400",
};

export function MonitoringTile({ tile, health }: MonitoringTileProps) {
  return (
    <div
      style={{
        gridColumnStart: tile.gridX + 1,
        gridColumnEnd: `span ${tile.width}`,
        gridRowStart: tile.gridY + 1,
        gridRowEnd: `span ${tile.height}`,
      }}
    >
      <Card
        className={cn(
          "h-full w-full cursor-pointer transition-shadow hover:ring-foreground/30",
          "flex flex-col items-center justify-center",
        )}
      >
        <CardContent className="flex flex-col items-center justify-center gap-2 p-2">
          <div
            className={cn(
              "h-3 w-3 rounded-full",
              HEALTH_COLORS[health] ?? HEALTH_COLORS.unknown,
            )}
            aria-label={`Health status: ${health}`}
          />
          <span className="text-xs text-center font-medium leading-tight">
            {tile.name}
          </span>
        </CardContent>
      </Card>
    </div>
  );
}
