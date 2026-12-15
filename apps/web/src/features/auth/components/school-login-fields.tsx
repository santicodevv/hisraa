import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { LoginFormValues } from "@/features/auth/schemas/auth-schemas";
import { MailIcon } from "./auth-icons";
import { AuthPasswordField } from "./auth-password-field";
import { AuthTextField } from "./auth-text-field";
import styles from "./auth-form.module.css";

export interface SchoolLoginFieldsProps {
  register: UseFormRegister<LoginFormValues>;
  errors: FieldErrors<LoginFormValues>;
  busy: boolean;
  passwordVisible: boolean;
  onTogglePassword: () => void;
  onRecover?: () => void;
}

export function SchoolLoginFields({
  register,
  errors,
  busy,
  passwordVisible,
  onTogglePassword,
  onRecover,
}: SchoolLoginFieldsProps) {
  return (
    <>
      <AuthTextField
        {...register("email")}
        id="school-login-email"
        label="Correo electrónico"
        icon={<MailIcon />}
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="usuario@colegio.edu.do"
        disabled={busy}
        error={errors.email?.message}
      />
      <AuthPasswordField
        {...register("password")}
        id="school-login-password"
        label="Contraseña"
        autoComplete="current-password"
        placeholder="Escribe tu contraseña"
        disabled={busy}
        error={errors.password?.message}
        visible={passwordVisible}
        onToggleVisible={onTogglePassword}
        footer={
          <div className={styles.forgotRow}>
            <button
              type="button"
              className={styles.link}
              data-login-recovery-trigger
              onClick={onRecover}
              disabled={busy}
            >
              Olvidé mi contraseña
            </button>
          </div>
        }
      />
    </>
  );
}
