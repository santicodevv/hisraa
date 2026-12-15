import { ArrowLeft, LoaderCircle, MailCheck } from "lucide-react";
import type { FormEventHandler } from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormFieldError } from "@/components/shared/form-field-error";
import { ProblemAlert } from "@/components/api/problem-alert";
import type { ProblemDetails } from "@/lib/api/types";
import { getLoginProblemMessage } from "../utils/login-problem-message";
import { AuthFormHeader } from "./auth-form-header";
import { MailIcon } from "./auth-icons";
import { AuthSubmitButton } from "./auth-submit-button";
import { AuthTextField } from "./auth-text-field";
import { FormFeedback } from "./form-feedback";
import authForm from "./auth-form.module.css";
import styles from "./login-recovery.module.css";

export interface LoginRecoveryPanelProps {
  variant: "school" | "platform";
  sent: boolean;
  busy: boolean;
  register: UseFormRegister<{ email: string }>;
  errors: FieldErrors<{ email: string }>;
  problem: ProblemDetails | null;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onBack: () => void;
}

export function LoginRecoveryPanel({
  variant,
  sent,
  busy,
  register,
  errors,
  problem,
  onSubmit,
  onBack,
}: LoginRecoveryPanelProps) {
  const isSchool = variant === "school";
  const title = sent ? "Revisa tu correo" : "Recupera tu acceso";
  const description = sent
    ? "Si existe una cuenta con ese correo, recibirás un enlace para crear una nueva contraseña."
    : "Escribe el correo de tu cuenta y te enviaremos un enlace para restablecer tu contraseña.";
  const emailField = {
    ...register("email"),
    id: "login-recovery-email",
    type: "email",
    inputMode: "email",
    autoComplete: "email",
    autoCapitalize: "none",
    spellCheck: false,
    placeholder: "usuario@colegio.edu.do",
    disabled: busy,
  } as const;
  return (
    <div className={styles.panel} data-variant={variant}>
      {sent && (
        <span className={styles.confirmationIcon} aria-hidden="true">
          <MailCheck size={25} strokeWidth={1.6} />
        </span>
      )}
      {isSchool ? (
        <AuthFormHeader id="school-login-title" title={title} description={description} />
      ) : (
        <>
          <h2
            className="text-3xl font-bold tracking-tight text-slate-950"
            tabIndex={-1}
            data-login-focus
          >
            {title}
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
        </>
      )}
      {sent ? (
        <p className={styles.sentNote} role="status">
          Revisa también el correo no deseado. El enlace estará disponible durante 30 minutos.
        </p>
      ) : isSchool ? (
        <form onSubmit={onSubmit} noValidate aria-busy={busy}>
          <AuthTextField
            {...emailField}
            label="Correo electrónico"
            icon={<MailIcon />}
            error={errors.email?.message}
          />
          <AuthSubmitButton
            label="Enviar enlace de recuperación"
            loadingLabel="Enviando enlace…"
            loading={busy}
          />
          <FormFeedback
            message={
              errors.email?.message ??
              (problem
                ? `No pudimos enviar el enlace. ${getLoginProblemMessage(problem)}`
                : undefined)
            }
          />
        </form>
      ) : (
        <form className="mt-8 space-y-5" onSubmit={onSubmit} noValidate aria-busy={busy}>
          {problem && <ProblemAlert problem={problem} />}
          <div className="space-y-2">
            <Label htmlFor={emailField.id}>Correo electrónico</Label>
            <Input
              {...emailField}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-recovery-email-error" : undefined}
            />
            {errors.email && (
              <div id="login-recovery-email-error" className="mt-2">
                <FormFieldError message={errors.email.message} />
              </div>
            )}
          </div>
          <Button type="submit" size="lg" className="mt-2 w-full" disabled={busy}>
            {busy && <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />}
            {busy ? "Enviando enlace…" : "Enviar enlace de recuperación"}
          </Button>
        </form>
      )}
      <button
        className={isSchool ? `${authForm.link} ${authForm.back}` : `ui-button ${styles.back}`}
        type="button"
        onClick={onBack}
        disabled={busy}
        data-login-recovery-back
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Volver al inicio de sesión
      </button>
    </div>
  );
}
