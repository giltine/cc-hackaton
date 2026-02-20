import { HugeiconsIcon } from "@hugeicons/react";
import { Sad01Icon } from "@hugeicons/core-free-icons";
import { BackButton } from "@/lib/components";
import { getTranslation, defaultLocale } from "@/lib/i18n";

export default function NotFoundCatchAll() {
  const { pages: t } = getTranslation(defaultLocale);

  return (
    <main
      className="flex h-full flex-row md:overflow-hidden"
      style={{ minHeight: "calc(100svh)" }}
    >
      <div className="grow p-6 md:overflow-y-auto md:p-12">
        <div className="flex h-full flex-col items-center justify-center gap-2">
          <div className="flex flex-col items-center gap-4 mb-4">
            <div className="flex items-center gap-2">
              <h2 className="text-3xl font-tusker font-black text-primary">
                404
              </h2>
              <HugeiconsIcon
                icon={Sad01Icon}
                className="size-12 text-primary"
                strokeWidth={1}
              />
            </div>
            <p>{t("notFound")}</p>
          </div>

          <BackButton />
        </div>
      </div>
    </main>
  );
}
