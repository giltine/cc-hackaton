// lib/i18n/config.ts
import { lt, Translations } from "./translations/lt";
import { en } from "./translations/en";

export type Locale = "lt" | "en";

export const locales: Locale[] = ["lt", "en"];
export const defaultLocale: Locale = "en";

export const translations: Record<Locale, Translations> = {
  lt,
  en,
};

// Helper to get nested value from object using dot notation
export function getNestedTranslation(obj: Translations, path: string): string {
  const keys = path.split(".");
  let result: unknown = obj;

  for (const key of keys) {
    result = result?.[key as keyof typeof result];
    if (result === undefined) break;
  }

  return typeof result === "string" ? result : path;
}

// Helper to detect locale from a route segment
export function getLocaleFromRoute(routeSegment: string): Locale | null {
  for (const [locale, trans] of Object.entries(translations)) {
    const routes = Object.values(trans.routes);
    if (routes.includes(routeSegment)) {
      return locale as Locale;
    }
  }
  return null;
}
