"use client";

import type { TileDetailProps } from "@/lib/types/health";

export function GenericTileDetail(_props: TileDetailProps) {
  return (
    <p className="text-sm text-muted-foreground">
      No detailed monitoring configured for this service.
    </p>
  );
}
