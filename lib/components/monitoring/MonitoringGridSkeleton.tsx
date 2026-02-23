import { HugeiconsIcon } from "@hugeicons/react";
import { Loading02Icon } from "@hugeicons/core-free-icons";

export function MonitoringGridSkeleton() {
  return (
    <div className="min-h-144 grid place-items-center">
      <HugeiconsIcon
        icon={Loading02Icon}
        className="size-12 animate-spin text-muted-foreground"
      />
    </div>
  );
}
