import type { FormEventHandler, ReactNode, Ref } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { getLoginProblemMessage } from "../utils/login-problem-message";
import { AuthFormHeader } from "./auth-form-header";
import { AuthLayout } from "./auth-layout";
import { AuthSubmitButton } from "./auth-submit-button";
import { FormFeedback } from "./form-feedback";
import { SchoolLoginFields, type SchoolLoginFieldsProps } from "./school-login-fields";
import { SecurityBadge } from "./security-badge";
import recoveryStyles from "./login-recovery.module.css";

export type SchoolLoginViewProps = SchoolLoginFieldsProps & {
  /** Credenciales en verificación; `busy` también cubre los cambios de panel. */
  submitting?: boolean;
  authenticated?: boolean;
  problem: ProblemDetails | null;
  onSubmit: FormEventHandler<HTMLFormElement>;
  recoveryPanel?: ReactNode;
  frameRef?: Ref<HTMLDivElement>;
  contentRef?: Ref<HTMLDivElement>;
};

export function SchoolLoginView({
  submitting = false,
  authenticated = false,
  problem,
  onSubmit,
  recoveryPanel,
  frameRef,
  contentRef,
  ...fields
}: SchoolLoginViewProps) {
  const errorMessage =
    fields.errors.email?.message ??
    fields.errors.password?.message ??
    (problem ? getLoginProblemMessage(problem) : undefined);

  return (
    <AuthLayout
      labelledBy="school-login-title"
      legal="Tu acceso está vinculado a la institución y los permisos de tu cuenta."
    >
      <SecurityBadge />
      <div className={recoveryStyles.frame} ref={frameRef}>
        <div ref={contentRef}>
          {recoveryPanel ?? (
            <>
              <AuthFormHeader
                id="school-login-title"
                title="Bienvenido de nuevo"
                description="Ingresa con el correo y la contraseña de tu cuenta institucional."
              />
              <form onSubmit={onSubmit} noValidate aria-busy={submitting}>
                <SchoolLoginFields {...fields} />
                <AuthSubmitButton
                  label="Iniciar sesión"
                  loadingLabel="Verificando..."
                  loading={submitting}
                  disabled={fields.busy}
                />
                <FormFeedback
                  tone={authenticated ? "success" : "error"}
                  message={
                    authenticated
                      ? "Credenciales verificadas. Redirigiendo al panel escolar..."
                      : errorMessage
                  }
                />
              </form>
              <span className="sr-only" role="status" aria-live="polite">
                {submitting ? "Verificando..." : ""}
              </span>
            </>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}
