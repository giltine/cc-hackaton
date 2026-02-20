"use client";

import { useSyncExternalStore } from "react";
import { useConnectionStatus } from "@/lib/hooks";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import {
  WifiIcon,
  WifiOffIcon,
  Refresh03Icon,
  Loading02Icon,
} from "@hugeicons/core-free-icons";

interface ConnectionStatusIndicatorProps {
  mode?: "text" | "icon";
}

export function ConnectionStatusIndicator({
  mode = "icon",
}: ConnectionStatusIndicatorProps) {
  const status = useConnectionStatus();
  const { connection } = useTranslation();

  // Use useSyncExternalStore to safely check if we're on the client
  const isMounted = useSyncExternalStore(
    () => () => {}, // subscribe (no-op, never changes)
    () => true, // client value
    () => false, // server value
  );

  // Don't render anything during SSR to prevent hydration mismatch
  if (!isMounted) {
    return null;
  }

  // We only want to show an indicator if the connection is NOT stable.
  if (status.isWebSocketConnected) {
    return null;
  }

  let statusMessage = "";
  let statusIcon: IconSvgElement = WifiIcon;
  let bgColor = "bg-yellow-500"; // A yellow/orange for transient states

  // Determine connection status based on ConnectionState properties
  if (!status.hasEverConnected) {
    statusMessage = connection("connecting");
    statusIcon = Loading02Icon;
    bgColor = "bg-yellow-500";
  } else if (!status.isWebSocketConnected && status.connectionRetries > 0) {
    statusMessage = connection("reconnecting");
    statusIcon = Refresh03Icon;
    bgColor = "bg-yellow-500";
  } else if (!status.isWebSocketConnected) {
    statusMessage = connection("offline");
    statusIcon = WifiOffIcon;
    bgColor = "bg-red-600";
  } else if (status.hasInflightRequests) {
    statusMessage = connection("updating");
    statusIcon = Loading02Icon;
    bgColor = "bg-blue-500";
  }

  if (mode === "icon") {
    const shouldAnimate =
      statusIcon === Loading02Icon || statusIcon === Refresh03Icon;
    return (
      <div
        className={`fixed bottom-4 right-4 z-50 rounded-full p-3 text-white shadow-lg ${bgColor}`}
        title={statusMessage}
      >
        <HugeiconsIcon
          icon={statusIcon}
          className={`size-5 ${shouldAnimate ? "animate-spin" : ""}`}
        />
      </div>
    );
  }

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 rounded-lg px-4 py-2 text-white shadow-lg ${bgColor}`}
    >
      <p className="text-sm font-medium">{statusMessage}</p>
    </div>
  );
}
