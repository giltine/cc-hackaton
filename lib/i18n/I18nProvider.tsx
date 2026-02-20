// lib/i18n/I18nProvider.tsx
"use client";

import React, { createContext, useCallback } from "react";
import { usePathname } from "next/navigation";
import { Locale, defaultLocale, translations, locales } from "./config";
import type { Translations } from "./translations/lt";

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, fallback?: string) => string;
  translations: Translations;
}

export const I18nContext = createContext<I18nContextType | undefined>(
  undefined,
);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Derive locale from pathname (no state needed)
  const getLocaleFromPathname = useCallback((): Locale => {
    if (!pathname) {
      return defaultLocale;
    }
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length > 0) {
      const firstSegment = segments[0];
      // Only use locale if it's a valid locale, otherwise keep default
      if (locales.includes(firstSegment as Locale)) {
        return firstSegment as Locale;
      }
    }
    // For non-locale routes (like /op, /admin, /kms), use default locale
    return defaultLocale;
  }, [pathname]);

  const locale = getLocaleFromPathname();

  const setLocale = useCallback((newLocale: Locale) => {
    // Optionally persist to localStorage
    if (typeof window !== "undefined") {
      localStorage.setItem("locale", newLocale);
    }
    // Note: Actual locale switching should be handled by navigating to a URL with the new locale
    // e.g., router.push(`/${newLocale}/current-route`)
  }, []);

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const keys = key.split(".");
      let result: unknown = translations[locale];

      for (const k of keys) {
        result = result?.[k as keyof typeof result];
        if (result === undefined) break;
      }

      return typeof result === "string" ? result : fallback || key;
    },
    [locale],
  );

  return (
    <I18nContext.Provider
      value={{
        locale,
        setLocale,
        t,
        translations: translations[locale],
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}
