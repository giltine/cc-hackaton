"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";

function RedirectToSignIn() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/signin");
  }, [router]);
  return null;
}

function AuthLoadingState() {
  return (
    <div className="flex min-h-[200px] w-full items-center justify-center">
      <HugeiconsIcon
        icon={Loading03Icon}
        className="animate-spin text-muted-foreground"
        size={24}
        aria-label="Loading"
      />
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  return (
    <>
      <AuthLoading>
        <AuthLoadingState />
      </AuthLoading>
      <Unauthenticated>
        <RedirectToSignIn />
      </Unauthenticated>
      <Authenticated>{children}</Authenticated>
    </>
  );
}
