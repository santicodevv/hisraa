/* eslint-disable @next/next/no-img-element -- Logo del colegio vía BFF autenticado con respaldo SVG de marca */
import Link from "next/link";
import { Search } from "lucide-react";
import { AccountMenu } from "@/components/shell/account-menu";
import { HISRAA_LOGOS } from "@/components/shell/sidebar-brand-logo";
import type { AppSidebarProps } from "@/components/shell/sidebar-types";
import type { InstitutionStatus } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useInstitutionLogo } from "../../hooks/use-institution-logo";
import type { SchoolDashboardYear } from "../../schemas/school-dashboard-types";
import { SchoolYearSelect } from "./school-year-select";
import styles from "./school-home.module.css";

function StudentSearchTrigger({
  onClick,
  showShortcut = false,
}: {
  onClick: () => void;
  showShortcut?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={styles.search}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
    >
      <Search size={18} aria-hidden="true" />
      <span>Buscar estudiante…</span>
      {showShortcut && <kbd className={styles.shortcut}>⌘ K</kbd>}
    </button>
  );
}

function SchoolStatus({ status }: { status: InstitutionStatus }) {
  return (
    <span className={styles.status} data-active={status === "Active"}>
      {status === "Active" ? "Institución activa" : "Institución suspendida"}
    </span>
  );
}

type SchoolHomeContextProps = {
  status: InstitutionStatus;
  years: readonly SchoolDashboardYear[];
  year: string;
  onYearChange: (year: string) => void;
  canReadStudents: boolean;
  onOpenSearch: () => void;
};

export function SchoolHomeHeader({
  status,
  years,
  year,
  onYearChange,
  canReadStudents,
  onOpenSearch,
  user,
  brandName = "Hisraa",
  brandLogoUrl,
}: SchoolHomeContextProps & {
  user: AppSidebarProps["user"];
  brandName?: string;
  brandLogoUrl?: string | null;
}) {
  const { imageRef, ...schoolLogo } = useInstitutionLogo(brandLogoUrl, "full");
  const useSchoolLogo = Boolean(schoolLogo.url) && schoolLogo.status !== "failed";

  return (
    <header className={styles.topbar}>
      <Link href="/" className={styles.mobileLogo} aria-label={`${brandName} · Inicio`}>
        {useSchoolLogo && schoolLogo.url ? (
          <img
            key={schoolLogo.url}
            ref={imageRef}
            src={schoolLogo.url}
            alt={`Logo de ${brandName}`}
            className={cn(
              styles.mobileSchoolLogo,
              schoolLogo.status === "pending" && styles.logoPending,
            )}
            onLoad={schoolLogo.onLoad}
            onError={schoolLogo.onError}
          />
        ) : (
          <img
            src={HISRAA_LOGOS.horizontal}
            alt="Hisraa"
            width={94}
            height={23}
            className={styles.mobileBrandLogo}
          />
        )}
      </Link>
      {canReadStudents && <StudentSearchTrigger onClick={onOpenSearch} showShortcut />}
      <div className={styles.context}>
        <SchoolStatus status={status} />
        <div className={styles.sep} aria-hidden="true" />
        <div className={styles.desktopYear}>
          <SchoolYearSelect years={years} value={year} onChange={onYearChange} />
        </div>
        <div className={styles.sep} aria-hidden="true" />
        <AccountMenu user={user} compact placement="topbar" />
      </div>
    </header>
  );
}

export function SchoolHomeIntro({
  name,
  status,
  years,
  year,
  onYearChange,
  canReadStudents,
  onOpenSearch,
}: SchoolHomeContextProps & { name: string }) {
  return (
    <div className={styles.intro}>
      <div className={styles.introRow}>
        <div>
          <h1>Hola, {name.trim().split(/\s+/)[0]}</h1>
          <p>Resumen de tu colegio</p>
          <SchoolStatus status={status} />
        </div>
        <div className={styles.mobileYear}>
          <SchoolYearSelect years={years} value={year} onChange={onYearChange} />
        </div>
      </div>
      {canReadStudents && <StudentSearchTrigger onClick={onOpenSearch} />}
    </div>
  );
}
