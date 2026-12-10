"use client";

import type { FormEventHandler } from "react";
import { Check, Copy, LoaderCircle } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import type { ProblemDetails } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useCopyFeedback } from "../hooks/use-copy-feedback";
import { useQrCodeDataUrl } from "../hooks/use-qr-code-data-url";
import type { MfaSetupData } from "../schemas/mfa-schemas";
import { MFA_OTP_LENGTH } from "../utils/mfa-utils";
import { MfaRecoveryCodesView } from "./mfa-recovery-codes-view";
import { OtpCodeInput } from "./otp-code-input";

const MONO_PRIMARY_BUTTON =
  "border-transparent bg-neutral-950 text-white shadow-none hover:bg-neutral-800 active:bg-neutral-900 focus-visible:outline-neutral-950 disabled:border-neutral-200 disabled:bg-neutral-100 disabled:text-neutral-400 disabled:opacity-100";
const MONO_OUTLINE_BUTTON =
  "border-neutral-200 bg-white text-neutral-900 shadow-none hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-neutral-950";

export interface MfaSetupFlowProps {
  titleId?: string;
  setupData: MfaSetupData | null;
  recoveryCodes: string[] | null;
  code: string;
  onCodeChange: (value: string) => void;
  busy: boolean;
  problem: ProblemDetails | null;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancel?: () => void;
  onDoneRecovery: () => void;
  cancelLabel?: string;
  confirmLabel?: string;
  doneLabel?: string;
  compact?: boolean;
  bleedFooter?: boolean;
}

export function MfaSetupFlow({
  titleId,
  setupData,
  recoveryCodes,
  code,
  onCodeChange,
  busy,
  problem,
  onSubmit,
  onCancel,
  onDoneRecovery,
  cancelLabel = "Cancelar",
  confirmLabel = "Confirmar",
  doneLabel = "Ya los guardé",
  compact = false,
  bleedFooter = false,
}: MfaSetupFlowProps) {
  const {
    dataUrl,
    loading: qrLoading,
    error: qrError,
  } = useQrCodeDataUrl(setupData?.otpauthUri ?? null, 196);
  const { copiedKey, copy } = useCopyFeedback();

  if (recoveryCodes) {
    return (
      <div className={bleedFooter ? "p-6" : undefined}>
        <MfaRecoveryCodesView
          codes={recoveryCodes}
          onDone={onDoneRecovery}
          doneLabel={doneLabel}
          compact={compact}
        />
      </div>
    );
  }

  if (!setupData) {
    return null;
  }

  const copiedSecret = copiedKey === "manual-secret";

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={busy}>
      <div className={cn("space-y-5", bleedFooter && "p-6")}>
        <div className="space-y-2">
          <h2
            id={titleId}
            className="text-[22px] leading-7 font-semibold tracking-tight text-neutral-950"
          >
            Activar aplicación autenticadora
          </h2>
          <p className="text-sm leading-6 text-neutral-600">
            Escanea el código QR con tu aplicación autenticadora preferida. Luego ingresa el código
            de 6 dígitos para continuar. También puedes copiar la clave secreta y pegarla en tu app.
          </p>
        </div>

        {problem ? <ProblemAlert problem={problem} /> : null}

        <div className="flex flex-col items-center gap-5 rounded-xl border border-neutral-200 bg-white px-5 py-6">
          <div className="flex max-w-full items-center justify-center gap-2">
            <span className="font-mono text-xs tracking-wide break-all text-neutral-900 select-all sm:text-[13px]">
              {setupData.manualEntryKey}
            </span>
            <button
              type="button"
              onClick={() => void copy(setupData.manualEntryKey, "Clave secreta", "manual-secret")}
              aria-label={copiedSecret ? "Clave secreta copiada" : "Copiar clave secreta"}
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-neutral-950"
            >
              {copiedSecret ? (
                <Check className="size-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex size-[224px] items-center justify-center rounded-xl border border-neutral-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {qrLoading ? (
              <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                <LoaderCircle className="size-5 animate-spin text-neutral-400" />
                <span>Generando código QR…</span>
              </div>
            ) : dataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dataUrl}
                alt="Código QR para configurar la aplicación autenticadora"
                width={196}
                height={196}
                className="size-[196px] rounded-sm [image-rendering:pixelated]"
              />
            ) : (
              <p className="px-3 text-center text-xs text-neutral-500">
                {qrError
                  ? "No se pudo generar el código QR. Copia la clave secreta de arriba."
                  : "Código QR no disponible."}
              </p>
            )}
          </div>
        </div>

        <div className="pt-1">
          <OtpCodeInput
            id="mfa-setup-otp"
            value={code}
            onChange={onCodeChange}
            disabled={busy}
            hasError={Boolean(problem)}
          />
        </div>
      </div>

      <div
        className={cn(
          "flex items-center justify-between gap-3 border-t border-neutral-200",
          bleedFooter ? "bg-neutral-50/70 px-6 py-4" : "mt-5 pt-4",
        )}
      >
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={busy}
            className={MONO_OUTLINE_BUTTON}
          >
            {cancelLabel}
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="submit"
          size="sm"
          disabled={busy || code.length < MFA_OTP_LENGTH}
          className={MONO_PRIMARY_BUTTON}
        >
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : null}
          {busy ? "Verificando…" : confirmLabel}
        </Button>
      </div>
    </form>
  );
}
