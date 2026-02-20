import { Suspense } from "react";
import {
  SidebarContentSkeleton,
  SidebarHeaderSkeleton,
  TempSidebarContent,
  TempSidebarHeader,
} from "@/lib/components";
import {
  Sidebar,
  SidebarHeader,
  SidebarTrigger,
} from "@/lib/components/shadcn/sidebar";

export function TempSidebar() {
  return (
    <Sidebar>
      <SidebarTrigger className="absolute -right-7 md:hidden bg-sidebar" />
      <SidebarHeader>
        <Suspense fallback={<SidebarHeaderSkeleton />}>
          <TempSidebarHeader />
        </Suspense>
      </SidebarHeader>
      <Suspense fallback={<SidebarContentSkeleton />}>
        <TempSidebarContent />
      </Suspense>
    </Sidebar>
  );
}
