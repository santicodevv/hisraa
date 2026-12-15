"use client";

import Link from "next/link";
import { HisraaLogo } from "@/components/shared/hisraa-logo";
import { useCursorGlow } from "@/features/auth/hooks/use-cursor-glow";
import { AuthIllustration } from "./auth-illustration";
import styles from "./auth-layout.module.css";

export function AuthBrandPanel() {
  const trackCursor = useCursorGlow<HTMLElement>();

  return (
    <section
      className={styles.brandPanel}
      aria-label="Información institucional de Hisraa"
      onPointerMove={trackCursor}
    >
      <Link href="/" className={styles.brandLogo} aria-label="Hisraa Inicio">
        <HisraaLogo tone="light" />
      </Link>
      <AuthIllustration />
      <div className={styles.brandCopy}>
        <h2>Más claridad para gestionar la educación.</h2>
        <p>
          Conecta instituciones, personas y herramientas en un espacio pensado para tu comunidad
          educativa.
        </p>
        <div className={styles.brandFooter}>Gestión educativa · República Dominicana</div>
      </div>
    </section>
  );
}
