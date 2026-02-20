"use client";

import Link from "next/link";
import { Logo } from "@/lib/components";
import { useSidebar } from "@/lib/components/shadcn/sidebar";

export function TempSidebarHeader() {
  const { setOpenMobile } = useSidebar();

  const handleLogoClick = () => {
    // Close the sidebar on mobile when logo is clicked
    setOpenMobile(false);
  };

  return (
    <div className="my-6 flex justify-center">
      <Link href="/in" onClick={handleLogoClick}>
        <Logo className="w-32" />
      </Link>
    </div>
  );
}
