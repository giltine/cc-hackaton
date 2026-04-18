import { translations, Locale } from "./config";
import type { Translations } from "./translations/lt";

/**
 * Server-side translation utility for use in Server Components and Server Actions.
 * Provides the same API as the client-side `useTranslation()` hook.
 *
 * @param locale - The locale to use for translations (required)
 * @returns Translation utilities with the same structure as useTranslation()
 *
 * @example
 * ```typescript
 * // Server component example
 * import { getTranslation } from '@/lib/i18n/server';
 *
 * export default function Page({ params }: { params: { locale: Locale } }) {
 *   const { common, forms, venues } = getTranslation(params.locale);
 *
 *   return (
 *     <div>
 *       <h1>{common('loading')}</h1>
 *       <p>{forms('name')}</p>
 *     </div>
 *   );
 * }
 * ```
 */
export function getTranslation(locale: Locale) {
  /**
   * General translation function with dot notation support
   * @param key - Translation key in dot notation (e.g., "common.save")
   * @param fallback - Optional fallback string if key not found
   * @returns Translated string or fallback or key
   */
  const t = (key: string, fallback?: string): string => {
    const keys = key.split(".");
    let result: unknown = translations[locale];

    for (const k of keys) {
      result = result?.[k as keyof typeof result];
      if (result === undefined) break;
    }

    return typeof result === "string" ? result : fallback || key;
  };

  const routes = (key: keyof Translations["routes"]): string => {
    return t(`routes.${key}`);
  };

  /**
   * Shortcut translation function for common namespace
   */
  const common = (key: keyof Translations["common"]): string => {
    return t(`common.${key}`);
  };

  /**
   * Shortcut translation function for forms namespace
   */
  const forms = (key: keyof Translations["forms"]): string => {
    return t(`forms.${key}`);
  };

  const auth = (key: keyof Translations["auth"]): string => {
    return t(`auth.${key}`);
  };

  const connection = (key: keyof Translations["connection"]): string => {
    return t(`connection.${key}`);
  };

  const navigation = (key: keyof Translations["navigation"]): string => {
    return t(`navigation.${key}`);
  };

  const pages = (key: keyof Translations["pages"]): string => {
    return t(`pages.${key}`);
  };

  const projects = (key: keyof Translations["projects"]): string => {
    return t(`projects.${key}`);
  };

  const organizations = (
    key: keyof Translations["organizations"],
  ): string => {
    return t(`organizations.${key}`);
  };

  const issues = (key: keyof Translations["issues"]): string => {
    return t(`issues.${key}`);
  };

  return {
    t,
    locale,
    translations: translations[locale],
    routes,
    common,
    forms,
    auth,
    connection,
    navigation,
    pages,
    projects,
    organizations,
    issues,
  };
}
