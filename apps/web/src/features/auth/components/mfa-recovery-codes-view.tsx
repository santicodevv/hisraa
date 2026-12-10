"use client";

import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopyFeedback } from "../hooks/use-copy-feedback";
import { downloadRecoveryCodesFile } from "../utils/mfa-utils";

const MONO_PRIMARY_BUTTON =
  "border-transparent bg-neutral-950 text-white shadow-none hover:bg-neutral-800 active:bg-neutral-900 focus-visible:outline-neutral-950";
const MONO_OUTLINE_BUTTON =
  "border-neutral-200 bg-white text-neutral-700 shadow-none hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-neutral-950";

export interface MfaRecoveryCodesViewProps {
  codes: string[];
  onDone: () => void;
  doneLabel?: string;
  compact?: boolean;
}

export function MfaRecoveryCodesView({
  codes,
  onDone,
  doneLabel = "Ya los guardé",
  compact = false,
}: MfaRecoveryCodesViewProps) {
  const { copiedKey, copy } = useCopyFeedback();
  const copiedAll = copiedKey === "recovery-all";

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700"
        >
          <ShieldCheck className="size-4.5" />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-semibold tracking-tight text-neutral-950">
            Guarda tus códigos de recuperación
          </h2>
          <p className="text-xs leading-5 text-neutral-600">
            Se muestran una sola vez. Cada código permite recuperar el acceso si pierdes tu
            aplicación autenticadora.
          </p>
        </div>
      </div>

      <div
        className={
          compact
            ? "grid grid-cols-2 gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50/70 p-2.5"
            : "grid grid-cols-2 gap-2 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3"
        }
      >
        {codes.map((code) => (
          <div
            key={code}
            className="rounded-lg border border-neutral-200/80 bg-white px-2.5 py-2 text-center font-mono text-xs font-medium tracking-wider text-neutral-900 tabular-nums sm:text-[13px]"
          >
            {code}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={`flex-1 sm:flex-none ${MONO_OUTLINE_BUTTON}`}
          onClick={() => void copy(codes.join("\n"), "Códigos de recuperación", "recovery-all")}
        >
          {copiedAll ? (
            <Check className="size-3.5 text-emerald-600" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {copiedAll ? "Copiados" : "Copiar todos"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={`flex-1 sm:flex-none ${MONO_OUTLINE_BUTTON}`}
          onClick={() => downloadRecoveryCodesFile(codes)}
        >
          <Download className="size-3.5" />
          Descargar .txt
        </Button>
        <Button
          type="button"
          size="sm"
          className={`w-full sm:ml-auto sm:w-auto ${MONO_PRIMARY_BUTTON}`}
          onClick={onDone}
        >
          {doneLabel}
        </Button>
      </div>
    </div>
  );
}
