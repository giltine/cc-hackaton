"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ConvexError } from "convex/values";
import { Button } from "@/lib/components/shadcn/button";

function isUnauthenticated(error: Error): boolean {
  return (
    error instanceof ConvexError &&
    (error.data as { code?: string } | null)?.code === "UNAUTHENTICATED"
  );
}

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const unauthenticated = isUnauthenticated(error);

  useEffect(() => {
    if (unauthenticated) {
      router.replace("/signin");
    }
  }, [unauthenticated, router]);

  if (unauthenticated) {
    return null;
  }

  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center gap-4 p-8 text-center">
      <h2 className="text-lg font-semibold">Something went wrong</h2>
      <p className="text-sm text-muted-foreground">{error.message}</p>
      <Button onClick={reset} variant="outline">
        Try again
      </Button>
    </div>
  );
}
