"use client";

import { parseHealthData } from "@/lib/utils";
import { Separator } from "@/lib/components/shadcn/separator";
import type { TileDetailProps } from "@/lib/types/health";

function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function ArdiDaemonDetail({ rawData }: TileDetailProps) {
  const data = parseHealthData(rawData);

  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-1 text-xs font-medium text-muted-foreground">
          Last Heartbeat
        </h4>
        {data.lastHeartbeat ? (
          <div className="space-y-0.5 text-sm">
            <p>{formatRelativeTime(data.lastHeartbeat.timestamp)}</p>
            <p className="text-xs text-muted-foreground">
              Central server:{" "}
              {data.lastHeartbeat.centralServerAccessible
                ? "Accessible"
                : "Unreachable"}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No heartbeat recorded
          </p>
        )}
      </div>

      <Separator />

      <div>
        <h4 className="mb-1 text-xs font-medium text-muted-foreground">
          Last Sync
        </h4>
        {data.lastSync ? (
          <div className="space-y-0.5 text-sm">
            <p>
              {formatRelativeTime(data.lastSync.timestamp)} &mdash;{" "}
              {data.lastSync.status}
            </p>
            <p className="text-xs text-muted-foreground">
              Checked: {data.lastSync.productsChecked}, Synced:{" "}
              {data.lastSync.productsSynced}, Uploaded:{" "}
              {data.lastSync.filesUploaded}
            </p>
            <p className="text-xs text-muted-foreground">
              Duration: {data.lastSync.durationSeconds}s
            </p>
            {data.lastSync.error && (
              <p className="text-xs text-red-500">{data.lastSync.error}</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No sync recorded</p>
        )}
      </div>
    </div>
  );
}
