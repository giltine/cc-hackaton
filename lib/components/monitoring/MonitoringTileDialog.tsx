"use client";

import { useEffect } from "react";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/lib/components/shadcn/dialog";
import { Separator } from "@/lib/components/shadcn/separator";
import { parseNotifications, safeAwait, cn } from "@/lib/utils";
import type { HealthStatus } from "@/lib/types/health";
import {
  tileDetailRegistry,
  GenericTileDetail,
} from "./tile-details";
import { MonitoringTileNotificationList } from "./MonitoringTileNotificationList";

interface MonitoringTileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tile: {
    _id: string;
    name: string;
    serviceKey: string;
    tileType: string;
  };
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

export function MonitoringTileDialog({
  open,
  onOpenChange,
  tile,
}: MonitoringTileDialogProps) {
  const user = useQuery(api.auth.getCurrentUser);
  const healthRecord = useQuery(api.serviceHealth.get, {
    serviceKey: tile.serviceKey,
  });
  const readState = useQuery(
    api.notificationReadState.get,
    user?._id
      ? { userId: user._id as string, serviceKey: tile.serviceKey }
      : "skip",
  );

  const markViewed = useMutation(api.notificationReadState.markViewed);

  useEffect(() => {
    if (!open || !user?._id) return;

    const doMark = async () => {
      const [, error] = await safeAwait(
        markViewed({
          userId: user._id as string,
          serviceKey: tile.serviceKey,
        }),
      );
      if (error) {
        console.warn("Failed to mark notifications as viewed:", error);
      }
    };

    doMark();
  }, [open, user?._id, tile.serviceKey, markViewed]);

  const rawData = healthRecord?.data ?? "";
  const healthStatus = (healthRecord?.health ?? "unknown") as HealthStatus;
  const lastViewedAt = readState?.lastViewedAt ?? 0;
  const notifications = parseNotifications(rawData);
  const status = STATUS_STYLES[healthStatus] ?? STATUS_STYLES.unknown;

  const DetailComponent =
    tileDetailRegistry[tile.tileType] ?? GenericTileDetail;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tile.name}</DialogTitle>
          <DialogDescription>
            Service health and notifications
          </DialogDescription>
        </DialogHeader>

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

        <DetailComponent health={healthStatus} rawData={rawData} />

        <Separator />

        <div>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">
            Notifications ({notifications.length})
          </h3>
          <div className="max-h-64 overflow-y-auto">
            <MonitoringTileNotificationList
              notifications={notifications}
              lastViewedAt={lastViewedAt}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
