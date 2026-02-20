"use client";

import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/hooks";

export function BackButton() {
  const router = useRouter();
  const { navigation: t } = useTranslation();
  return (
    <button
      className="px-4 py-2 font-medium hover:bg-primary hover:text-background"
      onClick={() => router.back()}
    >
      {t("back")}
    </button>
  );
}
