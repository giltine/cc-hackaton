import { cn } from "@/lib/utils";
import { PageWrapper } from "./PageWrapper";
import { Breadcrumbs } from "../Breadcrumbs";

export function AdminPageWrapper({
  children,
  className,
  breadcrumbs = true,
  showLastBreadcrumb = true,
}: {
  children?: React.ReactNode;
  className?: string;
  breadcrumbs?: boolean;
  showLastBreadcrumb?: boolean;
}) {
  return (
    <PageWrapper data-functag="admin-page-wrapper">
      {breadcrumbs && (
        <div>
          <Breadcrumbs showLastBreadcrumb={showLastBreadcrumb} />
        </div>
      )}
      <main className={cn("@container/main px-4 pb-8", className)}>
        {children}
      </main>
    </PageWrapper>
  );
}
