"use client";

import { usePortalEntry } from "../hooks/use-portal-entry";
import styles from "./landing-page.module.css";

export function PortalEntryForm() {
  const { host, value, error, change, submit } = usePortalEntry();
  return (
    <form className={styles.entryForm} onSubmit={submit} noValidate>
      <label htmlFor="portal-slug">Nombre corto de tu colegio</label>
      <div className={styles.entryRow}>
        <div className={styles.address} data-invalid={error !== null}>
          <input
            id="portal-slug"
            value={value}
            onChange={(event) => change(event.target.value)}
            placeholder="colegio-san-jose"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={error !== null}
            aria-describedby="portal-slug-help"
          />
          <span>.{host}</span>
        </div>
        <button type="submit" className={styles.primary}>
          Ir al portal
        </button>
      </div>
      <p id="portal-slug-help" className={styles.entryHelp} role={error ? "alert" : undefined}>
        <span key={error ?? "help"} data-error={error !== null}>
          {error ?? "Es la primera parte de la dirección que te dio tu colegio."}
        </span>
      </p>
    </form>
  );
}
