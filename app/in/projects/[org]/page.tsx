import { notFound } from "next/navigation";
import { isOrg } from "@/lib/constants/orgs";
import { AdminPageWrapper, OrganizationProjects } from "@/lib/components";

type Props = {
  params: Promise<{ org: string }>;
};

export default async function Page({ params }: Props) {
  const { org } = await params;

  if (!isOrg(org)) {
    notFound();
  }

  return (
    <AdminPageWrapper className="max-w-6xl">
      <OrganizationProjects org={org} />
    </AdminPageWrapper>
  );
}
