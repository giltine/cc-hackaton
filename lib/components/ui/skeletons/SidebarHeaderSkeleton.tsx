import Link from "next/link";
import { Logo } from "@/lib/components";

export function SidebarHeaderSkeleton() {
  return (
    <div className="my-6 flex justify-center">
      <Link href="/admin">
        <Logo className="w-32" />
      </Link>
    </div>
  );
}
