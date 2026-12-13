"use client";
import { useEffect, useId, useState } from "react";
import { usePathname } from "next/navigation";
import type { AppSidebarNavItem } from "@/components/shell/app-sidebar";
import { getActiveSchoolNavigationItem } from "../navigation/school-navigation";

export const INSTITUTION_LOGO_UPDATED_EVENT = "hisraa:institution-logo-updated";

export interface InstitutionLogoUpdatedDetail {
  hasLogo: boolean;
  version: number;
  /** Logo afectado; si falta, es el logo grande. */
  variant?: "full" | "compact";
}

function appendLogoVersion(baseUrl: string, version: number): string {
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}v=${version}`;
}

export function useSchoolNavigation(
  items: readonly AppSidebarNavItem[],
  fallbackKey: string,
  brandLogoUrl?: string | null,
) {
  const pathname = usePathname();
  const idPrefix = useId();
  const activeItem = getActiveSchoolNavigationItem(items, pathname, fallbackKey);
  const routeKey = activeItem?.key ?? fallbackKey;
  const [selection, setSelection] = useState<{ routeKey: string; group: string | null } | null>(
    null,
  );
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const [logoOverride, setLogoOverride] = useState<InstitutionLogoUpdatedDetail | null>(null);

  useEffect(() => {
    function handleLogoUpdated(event: Event) {
      const detail = (event as CustomEvent<InstitutionLogoUpdatedDetail>).detail;
      if (!detail || (detail.variant ?? "full") !== "full") return;
      setLogoOverride(detail);
      setFailedLogoUrl(null);
    }
    window.addEventListener(INSTITUTION_LOGO_UPDATED_EVENT, handleLogoUpdated);
    return () => window.removeEventListener(INSTITUTION_LOGO_UPDATED_EVENT, handleLogoUpdated);
  }, []);

  const expandedGroup =
    selection?.routeKey === routeKey ? selection.group : (activeItem?.group ?? null);
  function toggleGroup(group: string) {
    setSelection({ routeKey, group: expandedGroup === group ? null : group });
  }

  const resolvedBrandLogoUrl =
    logoOverride?.hasLogo === false
      ? null
      : brandLogoUrl && logoOverride?.hasLogo
        ? appendLogoVersion(brandLogoUrl, logoOverride.version)
        : (brandLogoUrl ?? null);

  const showBrandLogo = Boolean(resolvedBrandLogoUrl && failedLogoUrl !== resolvedBrandLogoUrl);
  function markBrandLogoFailed() {
    if (resolvedBrandLogoUrl) setFailedLogoUrl(resolvedBrandLogoUrl);
  }
  return {
    activeKey: routeKey,
    expandedGroup,
    toggleGroup,
    idPrefix,
    resolvedBrandLogoUrl,
    showBrandLogo,
    markBrandLogoFailed,
  };
}
