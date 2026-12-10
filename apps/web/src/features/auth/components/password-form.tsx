"use client";
import Link from "next/link";
import { ProblemAlert } from "@/components/api/problem-alert";
import { FormFieldError } from "@/components/shared/form-field-error";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePasswordForm } from "../hooks/use-password-form";
import type { PasswordAction } from "../schemas/password-schemas";

const TITLES = {
  forgot: "Recuperar contraseña",
  reset: "Restablecer contraseña",
  change: "Cambiar contraseña",
};
export function PasswordForm({
  action,
  csrfToken,
}: {
  action: PasswordAction;
  csrfToken?: string;
}) {
  const { form, done, validLink, problem, submit } = usePasswordForm(action, csrfToken);
  const busy = form.formState.isSubmitting;
  const fields =
    action === "forgot"
      ? [
          {
            name: "email" as const,
            label: "Correo electrónico",
            type: "email",
            autoComplete: "email",
          },
        ]
      : [
          ...(action === "change"
            ? [
                {
                  name: "currentPassword" as const,
                  label: "Contraseña actual",
                  type: "password",
                  autoComplete: "current-password",
                },
              ]
            : []),
          {
            name: "newPassword" as const,
            label: "Nueva contraseña",
            type: "password",
            autoComplete: "new-password",
          },
          {
            name: "confirmPassword" as const,
            label: "Confirmar nueva contraseña",
            type: "password",
            autoComplete: "new-password",
          },
        ];
  return (
    <SectionCard
      title={done && action !== "forgot" ? "Contraseña actualizada" : TITLES[action]}
      description={
        action === "forgot"
          ? "Le enviaremos un enlace para recuperar el acceso a su cuenta."
          : "Use al menos 12 caracteres con mayúsculas, minúsculas y números."
      }
    >
      {done ? (
        <div className="space-y-5">
          <p role="status" className="text-sm leading-6">
            {action === "forgot"
              ? "Si existe una cuenta con ese correo, recibirá un enlace para restablecer su contraseña. Revise también la carpeta de correo no deseado."
              : "Sus sesiones anteriores se cerraron. Inicie sesión con su nueva contraseña en el portal de su colegio o de administración."}
          </p>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
          >
            Volver al inicio
          </Link>
        </div>
      ) : action === "reset" && !validLink ? (
        <div className="space-y-5">
          <p className="text-sm leading-6">
            Abra el enlace completo recibido por correo. Si actualizó esta página, vuelva a abrir el
            enlace. Si venció, solicite uno nuevo.
          </p>
          <Link
            href="/forgot-password"
            className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
          >
            Solicitar otro enlace
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate aria-busy={busy} className="space-y-5">
          {problem && <ProblemAlert problem={problem} />}
          {fields.map((field) => (
            <div key={field.name} className="space-y-2">
              <Label htmlFor={`password-${field.name}`}>{field.label}</Label>
              <Input
                id={`password-${field.name}`}
                type={field.type}
                autoComplete={field.autoComplete}
                disabled={busy}
                aria-invalid={Boolean(form.formState.errors[field.name])}
                aria-describedby={
                  form.formState.errors[field.name] ? `password-${field.name}-error` : undefined
                }
                {...form.register(field.name)}
              />
              <div id={`password-${field.name}-error`}>
                <FormFieldError message={form.formState.errors[field.name]?.message} />
              </div>
            </div>
          ))}
          {action === "change" && (
            <p className="text-muted text-sm">
              Al guardar, se cerrarán sus sesiones y deberá volver a iniciar sesión.
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {busy
              ? "Enviando…"
              : action === "forgot"
                ? "Enviar enlace de recuperación"
                : "Guardar nueva contraseña"}
          </Button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
          >
            Volver al inicio
          </Link>
        </form>
      )}
    </SectionCard>
  );
}
