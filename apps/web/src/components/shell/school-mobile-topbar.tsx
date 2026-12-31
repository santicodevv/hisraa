"use client";
/* eslint-disable @next/next/no-img-element -- Logo del colegio vía BFF autenticado con respaldo SVG de marca */
import Link from "next/link";
import { useInstitutionLogo } from "@/features/school/hooks/use-institution-logo";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";
import { HISRAA_LOGOS } from "./sidebar-brand-logo";
import type { AppSidebarProps } from "./sidebar-types";
import styles from "./school-mobile-topbar.module.css";

interface SchoolMobileTopbarProps {
  brandName: string;
  brandLogoUrl?: string | null;
  user: AppSidebarProps["user"];
}

export function SchoolMobileTopbar({ brandName, brandLogoUrl, user }: SchoolMobileTopbarProps) {
  const { imageRef, ...schoolLogo } = useInstitutionLogo(brandLogoUrl, "full");
  const useSchoolLogo = Boolean(schoolLogo.url) && schoolLogo.status !== "failed";

  return (
    <header className={styles.bar} data-school-mobile-topbar="">
      <Link href="/" className={styles.logoLink} aria-label={`${brandName} · Inicio`}>
        {useSchoolLogo && schoolLogo.url ? (
          <img
            key={schoolLogo.url}
            ref={imageRef}
            src={schoolLogo.url}
            alt={`Logo de ${brandName}`}
            className={cn(styles.schoolLogo, schoolLogo.status === "pending" && styles.logoPending)}
            onLoad={schoolLogo.onLoad}
            onError={schoolLogo.onError}
          />
        ) : (
          <img
            src={HISRAA_LOGOS.horizontal}
            alt="Hisraa"
            width={94}
            height={23}
            className={styles.brandLogo}
          />
        )}
      </Link>
      <div className={styles.right}>
        <AccountMenu user={user} compact placement="topbar" />
      </div>
    </header>
  );
}
