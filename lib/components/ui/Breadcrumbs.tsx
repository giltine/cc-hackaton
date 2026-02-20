"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import { useTranslation } from "@/lib/hooks";

interface Breadcrumb {
  label: string;
  href: string;
  active?: boolean;
}

interface BreadcrumbsProps {
  showLastBreadcrumb?: boolean;
}

export function Breadcrumbs({
  showLastBreadcrumb = true,
}: BreadcrumbsProps = {}) {
  const pathname = usePathname();
  const { routes, locale } = useTranslation();

  // Use useSyncExternalStore to safely check if we're on the client
  const isMounted = useSyncExternalStore(
    () => () => {}, // subscribe (no-op, never changes)
    () => true, // client value
    () => false, // server value
  );

  const breadcrumbs = useMemo<Breadcrumb[]>(() => {
    if (!isMounted || !pathname) return [];

    const segments = pathname.split("/").filter(Boolean);

    // Skip the first segment (e.g., "admin")
    const relevantSegments = segments.slice(1);

    if (relevantSegments.length === 0) return [];

    const allBreadcrumbs = relevantSegments.map((segment, index) => {
      // Build href using all segments including the first one
      const href = "/" + segments.slice(0, index + 2).join("/");

      // Handle gender-aware translation for "create" in Lithuanian
      let label: string;
      if (segment === "create" && locale === "lt" && index > 0) {
        label = "naujas";
      } else {
        label = routes(segment);
      }

      // Determine active state based on whether we're showing the last breadcrumb
      const active = showLastBreadcrumb
        ? index === relevantSegments.length - 1
        : index === relevantSegments.length - 2;

      return {
        label,
        href,
        active,
      };
    });

    // Remove the last breadcrumb if showLastBreadcrumb is false
    return showLastBreadcrumb ? allBreadcrumbs : allBreadcrumbs.slice(0, -1);
  }, [pathname, routes, showLastBreadcrumb, locale, isMounted]);

  // Don't render during SSR or if no breadcrumbs
  if (!isMounted || breadcrumbs.length === 0) return null;

  return (
    <nav data-functag="breadcrumbs" aria-label="Breadcrumb" className="block">
      <ol
        className={clsx(
          "flex space-y-1 flex-wrap ml-4 my-4 sm:text-2xl font-tusker font-medium sm:tracking-widest uppercase",
        )}
      >
        {breadcrumbs.map((breadcrumb, index) => (
          <li
            key={`${breadcrumb.href} - ${index}`}
            aria-current={breadcrumb.active}
            className={clsx(
              "whitespace-nowrap",
              breadcrumb.active
                ? "text-foreground"
                : "text-foreground opacity-50",
            )}
          >
            {breadcrumb.active ? (
              <span className="select-none">{breadcrumb.label}</span>
            ) : (
              <Link href={breadcrumb.href}>{breadcrumb.label}</Link>
            )}
            {index < breadcrumbs.length - 1 ? (
              <span className="mx-3 inline-block">/</span>
            ) : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}
