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
