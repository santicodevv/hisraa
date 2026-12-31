/* eslint-disable @next/next/no-img-element -- Logos de marca (SVG estático) y del colegio (BFF autenticado) */
import { cn } from "@/lib/utils";
import styles from "./school-sidebar-content.module.css";

export const HISRAA_LOGOS = {
  horizontal: "/brand/hisraa-horizontal-blanco.svg",
  symbol: "/brand/hisraa-simbolo-blanco.svg",
} as const;

interface SidebarBrandLogoProps {
  variant: "full" | "compact";
  schoolName: string;
  /** Logo subido por el colegio; null si no tiene. */
  schoolLogo: {
    url: string | null;
    status: "pending" | "loaded" | "failed";
    imageRef: (image: HTMLImageElement | null) => void;
    onLoad: () => void;
    onError: () => void;
  };
}

/**
 * Caja de medida fija para el logo del sidebar: 168 × 40 px (grande) o 36 × 36 px (compacto).
 * El logo del colegio se ajusta dentro sin deformarse; si no existe, se muestra el de Hisraa.
 */
export function SidebarBrandLogo({
  variant,
  schoolName,
  schoolLogo: { imageRef, ...schoolLogo },
}: SidebarBrandLogoProps) {
  const isCompact = variant === "compact";
  const useSchoolLogo = Boolean(schoolLogo.url) && schoolLogo.status !== "failed";

  return (
    <span className={isCompact ? styles.logoBoxCompact : styles.logoBox}>
      {useSchoolLogo && schoolLogo.url ? (
        <img
          key={schoolLogo.url}
          ref={imageRef}
          src={schoolLogo.url}
          alt={`Logo de ${schoolName}`}
          width={isCompact ? 36 : 168}
          height={isCompact ? 36 : 40}
          className={cn(
            isCompact ? styles.schoolSymbol : styles.schoolLogo,
            schoolLogo.status === "pending" && styles.logoPending,
          )}
          onLoad={schoolLogo.onLoad}
          onError={schoolLogo.onError}
        />
      ) : isCompact ? (
        <img
          src={HISRAA_LOGOS.symbol}
          alt="Hisraa"
          width={32}
          height={32}
          className={styles.symbol}
        />
      ) : (
        <img
          src={HISRAA_LOGOS.horizontal}
          alt="Hisraa"
          width={114}
          height={28}
          className={styles.logo}
        />
      )}
    </span>
  );
}
