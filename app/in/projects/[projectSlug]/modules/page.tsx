import { AdminPageWrapper, ProjectOverview } from "@/lib/components";

export default async function Page({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;

  return (
    <AdminPageWrapper>
      <ProjectOverview slug={projectSlug} />
    </AdminPageWrapper>
  );
}
