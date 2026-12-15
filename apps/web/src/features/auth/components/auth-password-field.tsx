import { EyeIcon, EyeOffIcon, KeyIcon } from "./auth-icons";
import { AuthTextField, type AuthTextFieldProps } from "./auth-text-field";
import styles from "./auth-form.module.css";

export interface AuthPasswordFieldProps extends Omit<
  AuthTextFieldProps,
  "type" | "icon" | "trailing"
> {
  visible: boolean;
  onToggleVisible: () => void;
}

export function AuthPasswordField({ visible, onToggleVisible, ...field }: AuthPasswordFieldProps) {
  return (
    <AuthTextField
      {...field}
      type={visible ? "text" : "password"}
      icon={<KeyIcon />}
      trailing={
        <button
          type="button"
          className={styles.togglePassword}
          onClick={onToggleVisible}
          disabled={field.disabled}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          aria-controls={field.id}
        >
          <EyeIcon className={styles.eyeIcon} />
          <EyeOffIcon className={styles.eyeOffIcon} />
        </button>
      }
    />
  );
}
