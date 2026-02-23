export interface HeartbeatData {
  timestamp: string;
  centralServerAccessible: boolean;
}

export interface SyncData {
  timestamp: string;
  status: "success" | "failure";
  productsChecked: number;
  productsSynced: number;
  filesUploaded: number;
  durationSeconds: number;
  error?: string;
}

export interface HealthNotification {
  id: string;
  type: "heartbeat_issue" | "sync_failure" | "sync_success" | "info";
  message: string;
  timestamp: string;
  severity: "info" | "warning" | "error";
}

export interface ServiceHealthData {
  lastHeartbeat: HeartbeatData | null;
  lastSync: SyncData | null;
  notifications: HealthNotification[];
}

export type HealthStatus = "healthy" | "degraded" | "offline" | "unknown";

export interface TileDetailProps {
  health: HealthStatus;
  rawData: string;
}

export interface ArdiCrmContainer {
  name: string;
  containerId?: string;
  status: "running" | "stopped" | "error" | "unknown";
  uptime?: string;
}

export interface ArdiCrmHealthData {
  containers: ArdiCrmContainer[];
  lastCheckedAt?: string;
}
