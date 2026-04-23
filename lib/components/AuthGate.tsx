"use client";

import { useEffect, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import giltineAnimation from "@/lib/assets/giltine-animation.gif";

function RedirectToSignIn() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/signin");
  }, [router]);
  return null;
}

function AuthLoadingState() {
  return (
    <div className="fixed inset-0 flex items-center justify-center">
      <Image
        src={giltineAnimation}
        alt="Loading"
        unoptimized
        priority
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
