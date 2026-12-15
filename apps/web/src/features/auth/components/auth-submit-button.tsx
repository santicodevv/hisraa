import type { ComponentProps } from "react";
import styles from "./auth-form.module.css";

export interface AuthSubmitButtonProps extends Omit<
  ComponentProps<"button">,
  "type" | "className" | "children"
> {
  label: string;
  loading?: boolean;
  loadingLabel: string;
}

export function AuthSubmitButton({
  label,
  loading = false,
  loadingLabel,
  disabled,
  ...props
}: AuthSubmitButtonProps) {
  return (
    <button {...props} type="submit" className={styles.submit} disabled={disabled || loading}>
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : null}
      <span>{loading ? loadingLabel : label}</span>
    </button>
  );
}
