"use client";

import { useMemo } from "react";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

import { parseHealthData } from "@/lib/utils";

export function useUnreadCount(serviceKey: string): number {
  const user = useQuery(api.auth.getCurrentUser);
  const healthRecord = useQuery(api.serviceHealth.get, { serviceKey });
  const readState = useQuery(
    api.notificationReadState.get,
    user?._id
      ? { userId: user._id as string, serviceKey }
      : "skip",
  );

  return useMemo(() => {
    // Wait for all queries to load before showing any count,
    // otherwise the badge flashes briefly while readState is still loading.
    if (!healthRecord?.data || readState === undefined) return 0;

    const data = parseHealthData(healthRecord.data);
    const lastViewed = readState?.lastViewedAt ?? 0;

    return data.notifications.filter(
      (n) => new Date(n.timestamp).getTime() > lastViewed,
    ).length;
  }, [healthRecord?.data, readState]);
}
