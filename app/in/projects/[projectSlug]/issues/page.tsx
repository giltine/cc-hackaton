import { AdminPageWrapper } from "@/lib/components";
import {
  IssueList,
  IssueFilterTabs,
  IssueCreateDialog,
  IssueSortToggle,
} from "@/lib/components/features/issues";

export default async function IssuesPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;

  return (
    <AdminPageWrapper>
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <IssueFilterTabs />
          <div className="flex items-center gap-2">
            <IssueSortToggle />
            <IssueCreateDialog projectSlug={projectSlug} />
          </div>
        </div>
        <IssueList projectSlug={projectSlug} />
      </div>
    </AdminPageWrapper>
  );
}
