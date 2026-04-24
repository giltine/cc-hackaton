"use client";

import { KeyIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Card, CardContent, CardHeader } from "@/lib/components/shadcn/card";
import { Button } from "@/lib/components/shadcn/button";
import { getTranslation } from "@/lib/i18n/getTranslation";
import { defaultLocale } from "@/lib/i18n/config";
import { authClient } from "@/lib/auth-client";

export default function SignIn() {
  const { auth } = getTranslation(defaultLocale);

  const handleSignIn = async () => {
    await authClient.signIn.social({
      provider: "keycloak",
      callbackURL: "/in",
    });
  };

  return (
    <main
      className="bg-base-200 sm:bg-base-100 flex items-center justify-center md:px-0"
      style={{ minHeight: "calc(100vh)" }}
    >
      <Card className="px-6 min-h-full sm:min-h-fit mx-auto w-full max-w-sm">
        <CardHeader>
          <h1 className="text-2xl font-bold text-center">{auth("signIn")}</h1>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button
            className="w-full font-head bg-(--bg-1)"
            onClick={handleSignIn}
          >
            <HugeiconsIcon
              icon={KeyIcon}
              className="size-5 text-background mx-2"
              strokeWidth={2}
            />
            {auth("signInWithEmail")}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
