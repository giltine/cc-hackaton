"use client";

import type { HealthNotification } from "@/lib/types/health";
import { cn } from "@/lib/utils";
import { Separator } from "@/lib/components/shadcn/separator";

interface MonitoringTileNotificationListProps {
  notifications: HealthNotification[];
  lastViewedAt: number;
}

const SEVERITY_STYLES: Record<string, string> = {
  info: "bg-blue-500",
  warning: "bg-yellow-500",
  error: "bg-red-500",
};

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString();
}

export function MonitoringTileNotificationList({
  notifications,
  lastViewedAt,
}: MonitoringTileNotificationListProps) {
  if (notifications.length === 0) {
    return (
      <p className="py-2 text-sm text-muted-foreground">No notifications</p>
    );
  }

  const sorted = [...notifications].sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return (
    <div className="space-y-0">
      {sorted.map((notification, index) => {
        const isUnread =
          new Date(notification.timestamp).getTime() > lastViewedAt;
        return (
          <div key={notification.id}>
            {index > 0 && <Separator />}
            <div
              className={cn(
                "flex items-start gap-2 py-2",
                isUnread && "bg-muted/50",
              )}
            >
              <span
                className={cn(
                  "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                  SEVERITY_STYLES[notification.severity] ?? "bg-gray-400",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className={cn("text-xs", isUnread && "font-medium")}>
                  {notification.message}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {formatTime(notification.timestamp)}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
