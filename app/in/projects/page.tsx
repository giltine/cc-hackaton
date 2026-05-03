import Link from "next/link";
import { Folder01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AdminPageWrapper } from "@/lib/components";
import { Card, CardHeader, CardTitle } from "@/lib/components/shadcn/card";
import { ORGS } from "@/lib/constants/orgs";

export default async function Page() {
  return (
    <AdminPageWrapper className="max-w-7xl">
      <div className="grid grid-cols-1 @2xl/main:grid-cols-2 @3xl/main:grid-cols-3 @5xl/main:grid-cols-4 gap-4 ">
        {ORGS.map((org) => (
          <Link key={org} href={`/in/projects/${org}`}>
            <Card className="hover:bg-olive-50 transition-colors">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 font-head font-bold">
                  <HugeiconsIcon
                    icon={Folder01Icon}
                    strokeWidth={2}
                    size={20}
                  />
                  <span>{org}</span>
                </CardTitle>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </AdminPageWrapper>
  );
}
