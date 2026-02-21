import { Skeleton } from "@/lib/components/shadcn/skeleton";

export function MonitoringGridSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-[576px] w-[768px]" />
    </div>
  );
}
