"use client";

import { useState, useRef } from "react";

import { useDraggable } from "@dnd-kit/core";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/lib/components/shadcn/card";
import { MonitoringTileDialog } from "./MonitoringTileDialog";
import { MonitoringTileNotificationBadge } from "./MonitoringTileNotificationBadge";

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
  isDragging?: boolean;
  isOverlay?: boolean;
}

const HEALTH_COLORS: Record<string, string> = {
  healthy: "bg-green-500",
  degraded: "bg-yellow-500",
  offline: "bg-red-500",
  unknown: "bg-gray-400",
};

export function MonitoringTile({
  tile,
  health,
  isDragging,
  isOverlay,
}: MonitoringTileProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const wasDragging = useRef(false);

  const { attributes, listeners, setNodeRef } = useDraggable({
    id: tile._id,
    disabled: isOverlay,
  });

  const style: React.CSSProperties = isOverlay
    ? {}
    : {
        gridColumnStart: tile.gridX + 1,
        gridColumnEnd: `span ${tile.width}`,
        gridRowStart: tile.gridY + 1,
        gridRowEnd: `span ${tile.height}`,
        opacity: isDragging ? 0.3 : 1,
      };

  const handlePointerDown = () => {
    wasDragging.current = false;
  };

  const handlePointerMove = () => {
    if (isDragging) {
      wasDragging.current = true;
    }
  };

  const handleClick = () => {
    if (!wasDragging.current) {
      setDialogOpen(true);
    }
  };

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      className={cn("relative", isOverlay && "h-full")}
      style={style}
      {...(isOverlay ? {} : attributes)}
    >
      {!isOverlay && (
        <MonitoringTileNotificationBadge serviceKey={tile.serviceKey} />
      )}
      <Card
        className={cn(
          "h-full w-full cursor-pointer transition-shadow hover:ring-foreground/30",
          "flex flex-col items-center justify-center p-0",
          isDragging && "ring-2 ring-primary/30",
        )}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        {...(isOverlay ? {} : listeners)}
      >
        <CardContent className="flex flex-col items-center justify-center gap-2 p-0">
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

      {!isOverlay && (
        <MonitoringTileDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          tile={tile}
        />
      )}
    </div>
  );
}
