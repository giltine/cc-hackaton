import { Suspense } from "react";
import {
  SidebarContentSkeleton,
  SidebarHeaderSkeleton,
  CcSidebarContent,
  CcSidebarHeader,
} from "@/lib/components";
import {
  Sidebar,
  SidebarHeader,
  SidebarTrigger,
} from "@/lib/components/shadcn/sidebar";

export function CcSidebar() {
  return (
    <Sidebar>
      <SidebarTrigger className="absolute -right-7 md:hidden bg-sidebar" />
      <SidebarHeader>
        <Suspense fallback={<SidebarHeaderSkeleton />}>
          <CcSidebarHeader />
        </Suspense>
      </SidebarHeader>
      <Suspense fallback={<SidebarContentSkeleton />}>
        <CcSidebarContent />
      </Suspense>
    </Sidebar>
  );
}
