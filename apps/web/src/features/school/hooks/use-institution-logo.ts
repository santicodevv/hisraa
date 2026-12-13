"use client";
import { useEffect, useState } from "react";
import type { InstitutionLogoVariant } from "@/features/school/api/school-api";
import {
  INSTITUTION_LOGO_UPDATED_EVENT,
  type InstitutionLogoUpdatedDetail,
} from "./use-school-navigation";

type LogoStatus = "pending" | "loaded" | "failed";

function withVersion(baseUrl: string, version: number): string {
  return `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}v=${version}`;
}

/**
 * Logo del colegio para el sidebar. Mientras carga queda invisible (la caja tiene medida fija,
 * así que no mueve nada); si el colegio no tiene logo se usa el de Hisraa.
 */
export function useInstitutionLogo(
  baseUrl: string | null | undefined,
  variant: InstitutionLogoVariant,
) {
  const [override, setOverride] = useState<InstitutionLogoUpdatedDetail | null>(null);
  const [statusByUrl, setStatusByUrl] = useState<Record<string, LogoStatus>>({});

  useEffect(() => {
    function handle(event: Event) {
      const detail = (event as CustomEvent<InstitutionLogoUpdatedDetail>).detail;
      if (detail && (detail.variant ?? "full") === variant) setOverride(detail);
    }
    window.addEventListener(INSTITUTION_LOGO_UPDATED_EVENT, handle);
    return () => window.removeEventListener(INSTITUTION_LOGO_UPDATED_EVENT, handle);
  }, [variant]);

  const url =
    !baseUrl || override?.hasLogo === false
      ? null
      : override?.hasLogo
        ? withVersion(baseUrl, override.version)
        : baseUrl;
  const status: LogoStatus = url ? (statusByUrl[url] ?? "pending") : "failed";

  function mark(next: LogoStatus) {
    if (url) setStatusByUrl((current) => ({ ...current, [url]: next }));
  }

  return {
    url,
    status,
    onLoad: () => mark("loaded"),
    onError: () => mark("failed"),
  };
}
