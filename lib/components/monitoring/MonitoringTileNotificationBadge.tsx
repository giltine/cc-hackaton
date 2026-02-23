"use client";

import { useUnreadCount } from "@/lib/hooks";

interface MonitoringTileNotificationBadgeProps {
  serviceKey: string;
}

export function MonitoringTileNotificationBadge({
  serviceKey,
}: MonitoringTileNotificationBadgeProps) {
  const unreadCount = useUnreadCount(serviceKey);

  if (unreadCount === 0) return null;

  return (
    <span
      className="absolute -top-1 -right-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white"
      aria-label={`${unreadCount} unread notification${unreadCount !== 1 ? "s" : ""}`}
    >
      {unreadCount > 9 ? "9+" : unreadCount}
    </span>
  );
}
