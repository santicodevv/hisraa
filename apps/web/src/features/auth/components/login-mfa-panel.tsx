"use client";

import { useState, type FormEventHandler } from "react";
import { ArrowLeft, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProblemDetails } from "@/lib/api/types";
import { MFA_OTP_LENGTH } from "../utils/mfa-utils";
import { getLoginProblemMessage } from "../utils/login-problem-message";
import { AuthFormHeader } from "./auth-form-header";
import { KeyIcon } from "./auth-icons";
import { AuthSubmitButton } from "./auth-submit-button";
import { AuthTextField } from "./auth-text-field";
import { FormFeedback } from "./form-feedback";
import { OtpCodeInput } from "./otp-code-input";
import authForm from "./auth-form.module.css";

interface LoginMfaPanelProps {
  variant: "school" | "platform";
  code: string;
  onCodeChange: (value: string) => void;
  busy: boolean;
  problem: ProblemDetails | null;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onBack: () => void;
}

export function LoginMfaPanel({
  variant,
  code,
  onCodeChange,
  busy,
  problem,
  onSubmit,
  onBack,
}: LoginMfaPanelProps) {
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  function handleToggleMode() {
    onCodeChange("");
    setUseRecoveryCode((prev) => !prev);
  }

  const submitDisabled =
    busy || (useRecoveryCode ? code.trim().length < 6 : code.trim().length < MFA_OTP_LENGTH);

  const description = useRecoveryCode
    ? "Ingresa uno de tus códigos de recuperación de un solo uso."
    : "Ingresa el código de 6 dígitos de tu aplicación autenticadora.";
  const toggleLabel = useRecoveryCode
    ? "Usar código de 6 dígitos"
    : "Usar un código de recuperación";

  if (variant === "school") {
    return (
      <div>
        <AuthFormHeader
          id="school-login-title"
          title="Verificación en dos pasos"
          description={description}
        />
        <form onSubmit={onSubmit} noValidate aria-busy={busy}>
          {useRecoveryCode ? (
            <AuthTextField
              id="login-mfa-recovery"
              label="Código de recuperación"
              icon={<KeyIcon />}
              type="text"
              autoComplete="off"
              placeholder="XXXX-XXXX"
              value={code}
              onChange={(event) => onCodeChange(event.target.value)}
              disabled={busy}
              autoFocus
              maxLength={16}
            />
          ) : (
            <div className={authForm.otpField}>
              <label htmlFor="login-mfa-code" className={authForm.fieldLabel}>
                Código de 6 dígitos
              </label>
              <OtpCodeInput
                id="login-mfa-code"
                value={code}
                onChange={onCodeChange}
                disabled={busy}
                hasError={Boolean(problem)}
                autoFocus
              />
            </div>
          )}
          <AuthSubmitButton
            label="Verificar y entrar"
            loadingLabel="Verificando..."
            loading={busy}
            disabled={submitDisabled}
          />
          <FormFeedback message={problem ? getLoginProblemMessage(problem) : undefined} />
          <div className={authForm.secondaryActions}>
            <button
              type="button"
              className={authForm.link}
              onClick={handleToggleMode}
              disabled={busy}
            >
              {toggleLabel}
            </button>
            <button type="button" className={authForm.link} onClick={onBack} disabled={busy}>
              <ArrowLeft size={16} aria-hidden="true" />
              Volver al inicio de sesión
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2
          className="text-3xl font-bold tracking-tight text-slate-950"
          tabIndex={-1}
          data-login-focus
        >
          Verificación en dos pasos
        </h2>
        <p className="mt-2 text-sm leading-6 text-neutral-600">{description}</p>
      </div>

      {problem ? <ProblemAlert problem={problem} /> : null}

      <form onSubmit={onSubmit} className="space-y-4" noValidate aria-busy={busy}>
        {useRecoveryCode ? (
          <div className="space-y-2">
            <Label htmlFor="login-mfa-recovery">Código de recuperación</Label>
            <Input
              id="login-mfa-recovery"
              type="text"
              inputMode="text"
              autoComplete="off"
              placeholder="XXXX-XXXX"
              value={code}
              onChange={(event) => onCodeChange(event.target.value)}
              disabled={busy}
              autoFocus
              maxLength={16}
              className="font-mono tracking-wider uppercase"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <Label htmlFor="login-mfa-code" className="block text-center">
              Código de 6 dígitos
            </Label>
            <OtpCodeInput
              id="login-mfa-code"
              value={code}
              onChange={onCodeChange}
              disabled={busy}
              hasError={Boolean(problem)}
              autoFocus
            />
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitDisabled}>
          {busy ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <ShieldCheck className="size-4" />
          )}
          {busy ? "Verificando…" : "Verificar y entrar"}
        </Button>

        <div className="flex flex-col items-center gap-1 pt-1">
          <button
            type="button"
            onClick={handleToggleMode}
            disabled={busy}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-950 disabled:opacity-50"
          >
            <KeyRound className="size-3.5" aria-hidden="true" />
            {toggleLabel}
          </button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={onBack}
            disabled={busy}
          >
            <ArrowLeft className="size-4" />
            Volver al inicio de sesión
          </Button>
        </div>
      </form>
    </div>
  );
}
