"use client";

import type { ServiceHealthData, HealthStatus } from "@/lib/types/health";
import { cn } from "@/lib/utils";
import { Separator } from "@/lib/components/shadcn/separator";

interface MonitoringTileHealthSummaryProps {
  health: HealthStatus;
  data: ServiceHealthData;
}

const STATUS_STYLES: Record<
  HealthStatus,
  { bg: string; text: string; label: string }
> = {
  healthy: { bg: "bg-green-500/10", text: "text-green-600", label: "Healthy" },
  degraded: {
    bg: "bg-yellow-500/10",
    text: "text-yellow-600",
    label: "Degraded",
  },
  offline: { bg: "bg-red-500/10", text: "text-red-600", label: "Offline" },
  unknown: { bg: "bg-gray-500/10", text: "text-gray-500", label: "Unknown" },
};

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

export function MonitoringTileHealthSummary({
  health,
  data,
}: MonitoringTileHealthSummaryProps) {
  const status = STATUS_STYLES[health] ?? STATUS_STYLES.unknown;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            status.bg,
            status.text,
          )}
        >
          {status.label}
        </span>
      </div>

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
