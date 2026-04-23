import { notFound } from "next/navigation";
import { isOrg } from "@/lib/constants/orgs";
import { AdminPageWrapper, OrganizationProjects } from "@/lib/components";

type Props = {
  params: Promise<{ org: string }>;
};

export default async function OrganizationPage({ params }: Props) {
  const { org } = await params;

  if (!isOrg(org)) {
    notFound();
  }

  return (
    <AdminPageWrapper>
      <OrganizationProjects org={org} />
    </AdminPageWrapper>
  );
}
