"use client";

import Link from "next/link";
import {
  ArrowLeft,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useMfaSettings } from "../hooks/use-mfa-settings";
import { MfaRecoveryCodesView } from "./mfa-recovery-codes-view";
import { MfaSetupFlow } from "./mfa-setup-flow";
import { OtpCodeInput } from "./otp-code-input";

const MONO_PRIMARY_BUTTON =
  "border-transparent bg-neutral-950 text-white shadow-none hover:bg-neutral-800 active:bg-neutral-900 focus-visible:outline-neutral-950";
const MONO_OUTLINE_BUTTON =
  "border-neutral-200 bg-white text-neutral-700 shadow-none hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-neutral-950";

function formatEnrolledDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("es-DO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function MfaSettingsPanel({ csrfToken }: { csrfToken: string }) {
  const s = useMfaSettings(csrfToken);
  const enrolledDate = formatEnrolledDate(s.status?.enrolledAtUtc ?? null);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-950"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Volver al panel
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">
            Autenticación en dos pasos
          </h1>
          {s.status ? (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                s.status.isEnabled
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                  : "border-neutral-200 bg-white text-neutral-600",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full",
                  s.status.isEnabled ? "bg-emerald-500" : "bg-neutral-400",
                )}
              />
              {s.status.isEnabled ? "Activa" : "Inactiva"}
            </span>
          ) : null}
        </div>

        <p className="text-sm leading-6 text-neutral-600">
          Protege tu cuenta con un código temporal de 6 dígitos generado por Google Authenticator,
          Authy o 1Password.
        </p>
      </div>

      {s.problem && !s.setupData ? <ProblemAlert problem={s.problem} /> : null}

      {s.loading ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
          <LoaderCircle className="size-4 animate-spin text-neutral-400" />
          Consultando configuración…
        </div>
      ) : s.setupData ? (
        <section className="rounded-2xl border border-neutral-200 bg-white p-6">
          <MfaSetupFlow
            setupData={s.setupData}
            recoveryCodes={null}
            code={s.enableCode}
            onCodeChange={s.setEnableCode}
            busy={s.busy}
            problem={s.problem}
            onSubmit={s.handleEnable}
            onCancel={s.cancelSetup}
            onDoneRecovery={s.dismissRecoveryCodes}
          />
        </section>
      ) : s.recoveryCodes ? (
        <section className="rounded-2xl border border-neutral-200 bg-white p-6">
          <MfaRecoveryCodesView codes={s.recoveryCodes} onDone={s.dismissRecoveryCodes} />
        </section>
      ) : s.status?.isEnabled ? (
        <div className="space-y-4">
          <section className="divide-y divide-neutral-200/80 rounded-2xl border border-neutral-200 bg-white">
            <div className="flex items-start gap-3.5 p-6">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                <ShieldCheck className="size-4.5" />
              </span>
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-semibold text-neutral-950">
                  Verificación en dos pasos habilitada
                </h2>
                <p className="text-xs leading-5 text-neutral-600">
                  {enrolledDate
                    ? `Activa desde el ${enrolledDate}. Se solicitará un código en cada inicio de sesión.`
                    : "Se solicitará un código de verificación en cada inicio de sesión."}
                </p>
              </div>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-medium text-neutral-950">Códigos de recuperación</h3>
                  <p className="text-xs text-neutral-600">
                    Tienes{" "}
                    <strong className="font-semibold text-neutral-900">
                      {s.status.remainingRecoveryCodesCount} de 8
                    </strong>{" "}
                    códigos disponibles.
                  </p>
                </div>
                {s.activeAction !== "regenerate" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => s.openAction("regenerate")}
                    disabled={s.busy}
                    className={MONO_OUTLINE_BUTTON}
                  >
                    <RefreshCw className="size-3.5" />
                    Regenerar códigos
                  </Button>
                ) : null}
              </div>

              {s.activeAction === "regenerate" ? (
                <form
                  onSubmit={s.handleSensitiveSubmit}
                  className="space-y-4 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4"
                  noValidate
                >
                  <p className="text-xs leading-5 text-neutral-600">
                    Los códigos anteriores dejarán de funcionar inmediatamente. Confirma tu
                    identidad para generar un nuevo juego de 8 códigos.
                  </p>

                  <div className="space-y-1.5">
                    <Label htmlFor="mfa-regenerate-password">Contraseña actual</Label>
                    <Input
                      id="mfa-regenerate-password"
                      type="password"
                      autoComplete="current-password"
                      value={s.currentPassword}
                      onChange={(event) => s.setCurrentPassword(event.target.value)}
                      disabled={s.busy}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mfa-regenerate-code">Código de 6 dígitos</Label>
                    <OtpCodeInput
                      id="mfa-regenerate-code"
                      value={s.actionCode}
                      onChange={s.setActionCode}
                      disabled={s.busy}
                      hasError={Boolean(s.problem)}
                      className="mx-0 justify-start"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => s.openAction("none")}
                      disabled={s.busy}
                      className={MONO_OUTLINE_BUTTON}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={s.busy}
                      className={MONO_PRIMARY_BUTTON}
                    >
                      {s.busy ? <LoaderCircle className="size-4 animate-spin" /> : null}
                      Regenerar códigos
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-neutral-950">
                  Desactivar autenticación en dos pasos
                </h2>
                <p className="text-xs leading-5 text-neutral-600">
                  Reduce la seguridad de tu cuenta y cierra todas tus sesiones activas.
                </p>
              </div>
              {s.activeAction !== "disable" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => s.openAction("disable")}
                  disabled={s.busy}
                  className="border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800"
                >
                  <ShieldAlert className="size-3.5" />
                  Desactivar MFA
                </Button>
              ) : null}
            </div>

            {s.activeAction === "disable" ? (
              <form
                onSubmit={s.handleSensitiveSubmit}
                className="space-y-4 rounded-xl border border-red-200/80 bg-red-50/40 p-4"
                noValidate
              >
                <p className="text-xs leading-5 text-neutral-700">
                  Al desactivar MFA se cerrarán tus sesiones activas y deberás iniciar sesión
                  nuevamente.
                </p>

                <div className="space-y-1.5">
                  <Label htmlFor="mfa-disable-password">Contraseña actual</Label>
                  <Input
                    id="mfa-disable-password"
                    type="password"
                    autoComplete="current-password"
                    value={s.currentPassword}
                    onChange={(event) => s.setCurrentPassword(event.target.value)}
                    disabled={s.busy}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mfa-disable-code">Código TOTP o código de recuperación</Label>
                  <Input
                    id="mfa-disable-code"
                    type="text"
                    autoComplete="one-time-code"
                    placeholder="000000 o XXXX-XXXX"
                    value={s.actionCode}
                    onChange={(event) => s.setActionCode(event.target.value)}
                    disabled={s.busy}
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => s.openAction("none")}
                    disabled={s.busy}
                    className={MONO_OUTLINE_BUTTON}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" variant="destructive" size="sm" disabled={s.busy}>
                    {s.busy ? <LoaderCircle className="size-4 animate-spin" /> : null}
                    Confirmar desactivación
                  </Button>
                </div>
              </form>
            ) : null}
          </section>
        </div>
      ) : (
        <section className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-800"
            >
              <KeyRound className="size-4.5" />
            </span>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-neutral-950">
                Añade una capa adicional de seguridad
              </h2>
              <p className="text-xs leading-5 text-neutral-600">
                Recomendado para todos los usuarios y obligatorio en producción para cuentas de
                administración y dirección.
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => void s.handleStartSetup()}
            disabled={s.busy}
            className={MONO_PRIMARY_BUTTON}
          >
            {s.busy ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            {s.busy ? "Preparando…" : "Configurar autenticación en dos pasos"}
          </Button>
        </section>
      )}
    </div>
  );
}
