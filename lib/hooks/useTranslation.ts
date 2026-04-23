import { useContext, useMemo, useCallback } from "react";
import { I18nContext } from "@/lib/i18n";

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return context;
}

/**
 * General translation hook with shortcuts for common namespaces
 */
export function useTranslation() {
  const { t, locale, setLocale, translations } = useI18n();

  // Stable shortcut functions to avoid infinite re-renders
  const common = useCallback((key: string) => t(`common.${key}`, key), [t]);
  const forms = useCallback((key: string) => t(`forms.${key}`, key), [t]);
  const routes = useCallback((key: string) => t(`routes.${key}`, key), [t]);
  const auth = useCallback((key: string) => t(`auth.${key}`, key), [t]);
  const connection = useCallback(
    (key: string) => t(`connection.${key}`, key),
    [t],
  );
  const navigation = useCallback(
    (key: string) => t(`navigation.${key}`, key),
    [t],
  );
  const pages = useCallback((key: string) => t(`pages.${key}`, key), [t]);
  const projects = useCallback((key: string) => t(`projects.${key}`, key), [t]);
  const organizations = useCallback(
    (key: string) => t(`organizations.${key}`, key),
    [t],
  );
  const projectCard = useCallback(
    (key: string) => t(`projectCard.${key}`, key),
    [t],
  );
  const issues = useCallback((key: string) => t(`issues.${key}`, key), [t]);
  const errors = useCallback((key: string) => t(`errors.${key}`, key), [t]);

  return useMemo(
    () => ({
      t,
      locale,
      setLocale,
      translations,
      // Shortcuts for common namespaces
      common,
      forms,
      routes,
      auth,
      connection,
      navigation,
      pages,
      issues,
      projects,
      organizations,
      projectCard,
      errors,
    }),
    [
      t,
      locale,
      setLocale,
      translations,
      common,
      forms,
      routes,
      auth,
      connection,
      navigation,
      pages,
      issues,
      projects,
      organizations,
      projectCard,
      errors,
    ],
  );
}
