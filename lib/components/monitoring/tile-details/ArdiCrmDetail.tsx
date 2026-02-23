"use client";

import { cn } from "@/lib/utils";
import type { TileDetailProps, ArdiCrmHealthData } from "@/lib/types/health";

const STATUS_DOT: Record<string, string> = {
  running: "bg-green-500",
  stopped: "bg-red-500",
  error: "bg-red-500",
  unknown: "bg-gray-400",
};

function parseArdiCrmData(rawData: string): ArdiCrmHealthData | null {
  if (!rawData) return null;
  const parsed = JSON.parse(rawData);
  if (!Array.isArray(parsed.containers)) return null;
  return parsed as ArdiCrmHealthData;
}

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

export function ArdiCrmDetail({ rawData }: TileDetailProps) {
  let data: ArdiCrmHealthData | null = null;
  try {
    data = parseArdiCrmData(rawData);
  } catch {
    // invalid JSON — fall through to fallback
  }

  if (!data || data.containers.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No container data available yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {data.containers.map((container) => (
          <div
            key={container.name}
            className="flex items-center justify-between text-sm"
          >
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  STATUS_DOT[container.status] ?? STATUS_DOT.unknown,
                )}
              />
              <span>{container.name}</span>
            </div>
            {container.uptime && (
              <span className="text-xs text-muted-foreground">
                {container.uptime}
              </span>
            )}
          </div>
        ))}
      </div>

      {data.lastCheckedAt && (
        <p className="text-xs text-muted-foreground">
          Last checked: {formatRelativeTime(data.lastCheckedAt)}
        </p>
      )}
    </div>
  );
}
