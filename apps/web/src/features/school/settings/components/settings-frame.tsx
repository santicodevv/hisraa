import Link from "next/link";
import type { ReactNode } from "react";
import type { SettingsTab, SettingsTabLink } from "../schemas/settings-tabs";
import styles from "./settings.module.css";

/** Encabezado y pestañas comunes a todas las pantallas de Configuración. */
export function SettingsFrame({
  active,
  tabs,
  children,
}: {
  active: SettingsTab;
  tabs: readonly SettingsTabLink[];
  children: ReactNode;
}) {
  return (
    <div className={styles.workspace}>
      <header>
        <h1 className={styles.title}>Configuración</h1>
        <p className={styles.subtitle}>Los datos de tu colegio y cómo trabaja en Hisraa.</p>
      </header>
      <nav aria-label="Secciones de configuración" className={styles.tabs}>
        {tabs.map((item) => (
          <Link
            key={item.tab}
            href={item.href}
            className={styles.tab}
            aria-current={active === item.tab ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div key={active} className={styles.content}>
        {children}
      </div>
    </div>
  );
}
