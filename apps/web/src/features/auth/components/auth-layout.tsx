import type { ReactNode } from "react";
import { HisraaLogo } from "@/components/shared/hisraa-logo";
import { authFont } from "@/lib/fonts/auth-font";
import { AuthBrandPanel } from "./auth-brand-panel";
import styles from "./auth-layout.module.css";

export interface AuthLayoutProps {
  /** Id del título que nombra la región del formulario. */
  labelledBy: string;
  legal: string;
  children: ReactNode;
}

export function AuthLayout({ labelledBy, legal, children }: AuthLayoutProps) {
  return (
    <main className={`${authFont.variable} ${styles.layout}`}>
      <AuthBrandPanel />
      <section className={styles.formPanel} aria-labelledby={labelledBy}>
        <div className={styles.mobileHeader}>
          <HisraaLogo />
          <span>República Dominicana</span>
        </div>
        <div className={styles.formContainer} data-login-region>
          {children}
          <div className={styles.divider} />
          <p className={styles.legal}>{legal}</p>
        </div>
      </section>
    </main>
  );
}
