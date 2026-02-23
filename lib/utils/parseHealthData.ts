import type { ServiceHealthData } from "@/lib/types/health";

const EMPTY_DATA: ServiceHealthData = {
  lastHeartbeat: null,
  lastSync: null,
  notifications: [],
};

export function parseHealthData(
  dataString: string | undefined | null,
): ServiceHealthData {
  if (!dataString) return EMPTY_DATA;

  const parsed = JSON.parse(dataString);
  return {
    lastHeartbeat: parsed.lastHeartbeat ?? null,
    lastSync: parsed.lastSync ?? null,
    notifications: Array.isArray(parsed.notifications)
      ? parsed.notifications
      : [],
  };
}
