import { AdminPageWrapper } from "@/lib/components";
import { MonitoringGrid } from "@/lib/components";

export default async function ModulePage({
  params,
}: {
  params: Promise<{ moduleSlug: string }>;
}) {
  const { moduleSlug } = await params;

  return (
    <AdminPageWrapper>
      <MonitoringGrid moduleSlug={moduleSlug} />
    </AdminPageWrapper>
  );
}
