"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ConvexError } from "convex/values";
import { Button } from "@/lib/components/shadcn/button";
import { useTranslation } from "@/lib/hooks/useTranslation";

// Matches the JSON-serialized `code` field that ConvexError embeds in its
// `message` string. Needed because Next.js strips server-thrown errors to a
// plain Error with only `message` + `digest` in production, so the
// `instanceof ConvexError` check fails for SSR Convex errors.
const UNAUTHENTICATED_MESSAGE_PATTERN = /"code"\s*:\s*"UNAUTHENTICATED"/;

function isUnauthenticated(error: Error): boolean {
  if (
    error instanceof ConvexError &&
    (error.data as { code?: string } | null)?.code === "UNAUTHENTICATED"
  ) {
    return true;
  }
  return UNAUTHENTICATED_MESSAGE_PATTERN.test(error.message);
}

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const { errors } = useTranslation();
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
      <h2 className="text-lg font-semibold">{errors("somethingWentWrong")}</h2>
      <p className="text-sm text-muted-foreground">
        {errors("pleaseTryAgain")}
      </p>
      <Button
        onClick={reset}
        variant="outline"
        className="font-display bg-(--bg-1)"
      >
        {errors("tryAgain")}
      </Button>
    </div>
  );
}
