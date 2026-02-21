import { AdminPageWrapper } from "@/lib/components";
import { MonitoringGrid } from "@/lib/components";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <AdminPageWrapper>
      <MonitoringGrid slug={slug} />
    </AdminPageWrapper>
  );
}
