import { cn } from "@/lib/utils";

export function PageWrapper({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-functag="page-wrapper"
      className={cn("@container/page", className)}
      style={{ minHeight: "calc(100vh - 16rem)" }}
    >
      {children}
    </div>
  );
}
