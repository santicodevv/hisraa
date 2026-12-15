import type { ComponentProps, ReactNode } from "react";
import styles from "./auth-form.module.css";

export interface AuthTextFieldProps extends Omit<ComponentProps<"input">, "id" | "className"> {
  id: string;
  label: string;
  icon: ReactNode;
  /** Se anuncia junto al campo; el texto visible lo muestra `FormFeedback`. */
  error?: string;
  /** Control dentro del campo, alineado a la derecha. */
  trailing?: ReactNode;
  /** Contenido debajo del campo. */
  footer?: ReactNode;
}

export function AuthTextField({
  id,
  label,
  icon,
  error,
  trailing,
  footer,
  ...input
}: AuthTextFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div className={styles.fieldGroup}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <div className={styles.inputWrapper}>
        <span className={styles.inputIcon} aria-hidden="true">
          {icon}
        </span>
        <input
          {...input}
          id={id}
          className={styles.input}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
        />
        {trailing}
      </div>
      {error ? (
        <span id={errorId} className="sr-only">
          {error}
        </span>
      ) : null}
      {footer}
    </div>
  );
}
