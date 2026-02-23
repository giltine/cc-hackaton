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
import { parseHealthData, safeAwait } from "@/lib/utils";
import type { HealthStatus } from "@/lib/types/health";
import { MonitoringTileHealthSummary } from "./MonitoringTileHealthSummary";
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

  const healthData = parseHealthData(healthRecord?.data);
  const healthStatus = (healthRecord?.health ?? "unknown") as HealthStatus;
  const lastViewedAt = readState?.lastViewedAt ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tile.name}</DialogTitle>
          <DialogDescription>
            Service health and notifications
          </DialogDescription>
        </DialogHeader>

        <MonitoringTileHealthSummary health={healthStatus} data={healthData} />

        <Separator />

        <div>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">
            Notifications ({healthData.notifications.length})
          </h3>
          <div className="max-h-64 overflow-y-auto">
            <MonitoringTileNotificationList
              notifications={healthData.notifications}
              lastViewedAt={lastViewedAt}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
